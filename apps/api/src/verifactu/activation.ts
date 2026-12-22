import { and, eq, isNull } from "drizzle-orm";
import type { ActivationAction, ActivationStatus } from "@cuentalibre/contracts";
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
import { authorize, AuthorityError, denied, issuerCredential, type Authority, type Activation } from "./authority";
import { resume } from "./flow";
import { system } from "./record";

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
export async function currentIdentity(tx: Tx, row: Row) {
  return matches(row, await identity(tx, row.organizationId));
}
export function mode(row: Row | undefined) {
  return issuanceMode(verifactuToday(new Date()), !!row?.activeFrom, !!row?.sii, row?.exit ?? null, !!row?.notified);
}

/** The current declaration is supplied by the trusted installation, never the request. */
export function storedActivation(a: Authority): Authority["activation"] {
  return async (tx, id): Promise<Activation | null> => {
    const row = await enrollment(tx, id);
    if (!row?.activeFrom || row.sii) return null;
    const d = await a.declaration?.(tx, id);
    if (
      !row.verificationId ||
      !d ||
      d.id !== row.declarationId ||
      row.environment !== a.environment ||
      !(await currentIdentity(tx, row))
    )
      denied();
    return {
      organizationId: id,
      issuer: row.issuer,
      activeFrom: row.activeFrom,
      verificationId: row.verificationId,
      installation: id,
      multiple: true,
      suspended: false,
      declaration: d,
      exit: row.exit,
    };
  };
}

export async function status(tx: Tx, id: string, a: Authority): Promise<ActivationStatus> {
  return (await evaluate(tx, id, a)).status;
}

/** Reads the business, its enrollment and the installation once, for the status and for changes. */
async function evaluate(tx: Tx, id: string, a: Authority) {
  const current = await identity(tx, id);
  const { issuer, region } = current;
  const row = await enrollment(tx, id);
  const declaration = await a.declaration?.(tx, id);
  const declared = !!declaration && declaration.version === system.version;
  const same = !!row && matches(row, current) && row.environment === a.environment;
  const [flow] = await tx.select().from(verifactuFlow).where(eq(verifactuFlow.organizationId, id));
  const now = new Date();
  let ready = false,
    active = false;
  try {
    if (
      checkSpanishTaxId(issuer.taxId).valid &&
      validVerifactuName(issuer.name) &&
      region === "peninsula" &&
      !row?.sii
    ) {
      await issuerCredential(tx, a, id, issuer.taxId);
      ready = declared;
      if (row?.activeFrom && same) {
        const auth = await authorize(tx, a, id, issuer.taxId, now);
        active = auth.verificationId !== flow?.deniedVerification;
        if (!active) ready = false;
      }
    }
  } catch (error) {
    if (!(error instanceof AuthorityError)) throw error;
  }
  let state: ActivationStatus["state"] = "inactive";
  if (row?.sii) state = matches(row, current) ? "outside" : "suspended";
  else if (row?.activeFrom) {
    if (mode(row) !== "blocked") state = !active ? "suspended" : row.exit ? "scheduled" : "active";
  }
  const result: ActivationStatus = {
    organizationId: id,
    revision: row?.revision ?? null,
    issuer,
    region,
    state,
    ready,
    declared,
    exit: row?.exit ?? null,
    notified: !!row?.notified,
    test: a.environment === "test",
  };
  return { status: result, row, flow, declaration };
}

const sending = ({ state }: ActivationStatus) => state === "active" || state === "scheduled";

/** A new certificate only lifts the suspension if nothing else keeps the business from sending. */
export async function resumeIfActive(tx: Tx, id: string, a: Authority) {
  if (sending(await status(tx, id, a))) await resume(tx, id);
}

export async function changeActivation(tx: Tx, a: Authority, input: ActivationAction, userId: string) {
  const { organizationId: id, issuer, region, action } = input;
  const { status: current, row, flow, declaration } = await evaluate(tx, id, a);
  if (
    input.revision !== current.revision ||
    issuer.taxId !== current.issuer.taxId ||
    issuer.name !== current.issuer.name ||
    region !== current.region ||
    row?.sii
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
  if (!current.ready) denied();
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
  if (!sending(result)) denied();
  await resume(tx, id);
}

export async function invalidateIdentity(tx: Tx, id: string) {
  const r = await enrollment(tx, id);
  if (r && !(await currentIdentity(tx, r))) {
    if (r.sii) denied();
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
export async function issuance(tx: Tx, id: string, a: Authority | null) {
  const row = await enrollment(tx, id);
  const policy = mode(row);
  let allowed = policy === "legacy";
  if (policy === "outside") allowed = !!row && (await currentIdentity(tx, row));
  else if (policy === "adapted" && a) {
    allowed = sending(await status(tx, id, a));
  }
  return { allowed, verifactu: allowed && policy === "adapted" };
}
