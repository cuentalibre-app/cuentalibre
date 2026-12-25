import { and, eq, isNull } from "drizzle-orm";
import type { ActivationAction, ActivationBlocker, ActivationStatus, Issuance } from "@cuentalibre/contracts";
import {
  checkSpanishTaxId,
  issuanceMode,
  newId,
  validVerifactuName,
  verifactuExit,
  verifactuIdentity,
  verifactuToday,
} from "@cuentalibre/core";
import type { Tx } from "../db/client";
import { activation as table, verifactuFlow, verifactuRecord } from "../db/schema";
import { readSettings } from "../sync/settings";
import { ApiError } from "../errors";
import { AuthorityError, denied, issuerCredential, type Authority } from "./authority";
import { resume } from "./flow";
import type { Installation } from "./record";

export const tenant = (id: string) => eq(table.organizationId, id);
export async function enrollment(tx: Tx, id: string) {
  const [row] = await tx.select().from(table).where(tenant(id));
  return row;
}
type Row = typeof table.$inferSelect;
async function identity(tx: Tx, id: string) {
  const settings = await readSettings(tx, id);
  return { issuer: verifactuIdentity(settings.businessProfile), region: settings.taxSetup.region };
}
function matches(row: Row, current: Awaited<ReturnType<typeof identity>>) {
  return row.issuer === current.issuer.taxId && row.name === current.issuer.name && row.region === current.region;
}
async function currentIdentity(tx: Tx, row: Row) {
  return matches(row, await identity(tx, row.organizationId));
}
export function mode(row: Row | undefined) {
  return issuanceMode(verifactuToday(new Date()), !!row?.activeFrom, row?.exit ?? null, !!row?.notified);
}

/** Everything a record or a delivery needs, read on every use: nothing sends once any of it changes. */
export async function authorize(tx: Tx, a: Authority, id: string, issuer: string, at: Date) {
  const row = await enrollment(tx, id);
  const declaration = await a.declaration(tx);
  if (
    !row?.activeFrom ||
    !(row.activeFrom <= at) ||
    !row.verificationId ||
    !declaration ||
    declaration.id !== row.declarationId ||
    row.environment !== a.environment ||
    row.issuer !== issuer ||
    !(await currentIdentity(tx, row))
  )
    denied();
  const { credential, fingerprint } = await issuerCredential(tx, a, id, issuer);
  const installation: Installation = {
    deployment: a.deployment,
    installation: id,
    multiple: true,
    declarationId: declaration.id,
    producer: declaration.producer,
    environment: a.environment,
  };
  // Replacing the certificate counts as a new verification, so it clears an AEAT denial
  return { installation, credential, verificationId: `${row.verificationId}/${fingerprint}`, exit: row.exit };
}

export async function status(tx: Tx, id: string, a: Authority): Promise<ActivationStatus> {
  return (await evaluate(tx, id, a)).status;
}

/** Reads the business, its enrollment and the installation once, for the status and for changes. */
async function evaluate(tx: Tx, id: string, a: Authority) {
  const current = await identity(tx, id);
  const { issuer, region } = current;
  const row = await enrollment(tx, id);
  const declaration = await a.declaration(tx);
  const same = !!row && matches(row, current) && row.environment === a.environment;
  const [flow] = await tx.select().from(verifactuFlow).where(eq(verifactuFlow.organizationId, id));
  const now = new Date();
  // The first thing left to fix, from the business's data to confirming the activation
  let blocker: ActivationBlocker = "issuer",
    active = false;
  const sameIssuer = !row?.activeFrom || row.issuer === issuer.taxId;
  try {
    if (
      checkSpanishTaxId(issuer.taxId).valid &&
      validVerifactuName(issuer.name) &&
      region === "peninsula" &&
      sameIssuer
    ) {
      blocker = declaration ? "certificate" : "declaration";
      await issuerCredential(tx, a, id, issuer.taxId);
      if (declaration) blocker = "activation";
      if (row?.activeFrom && same) {
        const auth = await authorize(tx, a, id, issuer.taxId, now);
        active = auth.verificationId !== flow?.deniedVerification;
        if (!active) blocker = "rejected";
      }
    }
  } catch (error) {
    if (!(error instanceof AuthorityError)) throw error;
  }
  let state: ActivationStatus["state"] = "inactive";
  if (row?.activeFrom) {
    if (mode(row) !== "blocked") state = !active ? "suspended" : row.exit ? "scheduled" : "active";
  }
  const result: ActivationStatus = {
    organizationId: id,
    revision: row?.revision ?? null,
    issuer,
    region,
    state,
    reason: sending(state) ? null : blocker,
    exit: row?.exit ?? null,
    notified: !!row?.notified,
    test: a.environment === "test",
  };
  return { status: result, row, flow, declaration };
}

const sending = (state: ActivationStatus["state"]) => state === "active" || state === "scheduled";

/** A new certificate only lifts the suspension if nothing else keeps the business from sending. */
export async function resumeIfActive(tx: Tx, id: string, a: Authority) {
  if (sending((await status(tx, id, a)).state)) await resume(tx, id);
}

export async function changeActivation(tx: Tx, a: Authority, input: ActivationAction, userId: string) {
  const { organizationId: id, issuer, region, action } = input;
  const { status: current, row, flow, declaration } = await evaluate(tx, id, a);
  if (
    input.revision !== current.revision ||
    issuer.taxId !== current.issuer.taxId ||
    issuer.name !== current.issuer.name ||
    region !== current.region
  )
    denied();
  const revision = newId();
  if (action === "exit") {
    const missed =
      current.state === "scheduled" && !current.notified && current.exit && current.exit < verifactuToday(new Date());
    if (current.state !== "active" && !missed) denied();
    const exit = verifactuExit(verifactuToday(new Date()));
    if (!exit) {
      const pending = await tx
        .select({ position: verifactuRecord.position })
        .from(verifactuRecord)
        .where(and(eq(verifactuRecord.organizationId, id), isNull(verifactuRecord.answeredAt)))
        .limit(1);
      if (pending.length) throw new ApiError(409, "verifactu_pending", "Reconcile pending records first.");
    }
    await tx
      .update(table)
      .set({
        revision,
        exit,
        notified: false,
        ...(!exit && { activeFrom: null, verificationId: null, requestedBy: "" }),
      })
      .where(tenant(id));
    return;
  }

  if (
    current.state === "active" ||
    current.state === "scheduled" ||
    !checkSpanishTaxId(issuer.taxId).valid ||
    !validVerifactuName(issuer.name) ||
    region !== "peninsula"
  )
    denied();
  if (row?.activeFrom && (row.issuer !== issuer.taxId || row.environment !== a.environment)) denied();
  if (current.reason !== "activation") denied();
  if (row?.verificationId) {
    const { fingerprint } = await issuerCredential(tx, a, id, issuer.taxId);
    if (flow?.deniedVerification === `${row.verificationId}/${fingerprint}`) denied();
  }
  if (!declaration) denied();
  const values = {
    revision,
    issuer: issuer.taxId,
    name: issuer.name,
    region,
    environment: a.environment,
    requestedBy: userId,
    activeFrom: new Date(),
    verificationId: newId(),
    declarationId: declaration.id,
    ...(current.state === "inactive" && { exit: null, notified: false }),
  };
  await tx
    .insert(table)
    .values({ ...values, organizationId: id })
    .onConflictDoUpdate({ target: table.organizationId, set: values });
  const result = await status(tx, id, a);
  if (!sending(result.state)) denied();
  await resume(tx, id);
}

export async function invalidateIdentity(tx: Tx, id: string) {
  const r = await enrollment(tx, id);
  if (r && !(await currentIdentity(tx, r))) {
    await tx
      .update(table)
      .set({
        revision: newId(),
        verificationId: null,
        requestedBy: "",
        declarationId: null,
      })
      .where(tenant(id));
  }
}

/** Whether the business can issue a new invoice, and whether its record would go to the AEAT. */
export async function issuance(tx: Tx, id: string, a: Authority | null): Promise<Issuance> {
  const row = await enrollment(tx, id);
  const policy = mode(row);
  if (policy === "legacy") return { allowed: true, verifactu: false, reason: null };
  const reason = a ? (await status(tx, id, a)).reason : "activation";
  return { allowed: !reason, verifactu: !reason, reason };
}
