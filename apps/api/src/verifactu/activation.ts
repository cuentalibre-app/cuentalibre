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
import { authorize, AuthorityError, denied, type Authority, type Activation } from "./authority";
import { senderCredential } from "./census";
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
function deployment(a: Authority) {
  return a.deployment === "cloud"
    ? { proxy: a.proxy, environment: a.env.VERIFACTU_ENV }
    : { proxy: null, environment: a.environment };
}
export function mode(row: Row | undefined) {
  return issuanceMode(verifactuToday(new Date()), !!row?.activeFrom, !!row?.sii, row?.exit ?? null, !!row?.notified);
}

export async function verifiedGrant(tx: Tx, id: string) {
  const r = await enrollment(tx, id);
  if (
    !r?.proxy ||
    !r.validFrom ||
    !r.validUntil ||
    !r.evidence ||
    !r.reviewedAt ||
    !r.verificationId ||
    !(await currentIdentity(tx, r))
  )
    return null;
  return {
    organizationId: id,
    issuer: r.issuer,
    proxy: r.proxy,
    power: "IZ860",
    verified: true,
    revoked: false,
    validFrom: r.validFrom,
    validUntil: r.validUntil,
  };
}

/** The current declaration is supplied by the trusted installation, never the request. */
export function storedActivation(a: Authority): Authority["activation"] {
  return async (tx, id): Promise<Activation | null> => {
    const row = await enrollment(tx, id);
    if (!row?.activeFrom || row.sii) return null;
    const d = await a.declaration?.(tx, id);
    const config = deployment(a);
    if (
      !row.verificationId ||
      !d ||
      d.id !== row.declarationId ||
      config.proxy !== row.proxy ||
      config.environment !== row.environment ||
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
  const current = await identity(tx, id);
  const { issuer, region } = current;
  const row = await enrollment(tx, id);
  const config = deployment(a);
  const proxy = a.deployment === "cloud" ? { taxId: a.proxy, name: a.env.VERIFACTU_PRODUCER_NAME ?? "" } : null;
  const declaration = await a.declaration?.(tx, id);
  const declared = !!declaration && declaration.version === system.version;
  const same = row && matches(row, current) && row.proxy === config.proxy && row.environment === config.environment;
  const [flow] = await tx.select().from(verifactuFlow).where(eq(verifactuFlow.organizationId, id));
  const grant = proxy && same ? await verifiedGrant(tx, id) : null;
  const now = new Date();
  const reviewed =
    !proxy ||
    !!(grant && grant.validFrom <= now && now < grant.validUntil && flow?.deniedVerification !== row?.verificationId);
  let ready = false,
    active = false;
  try {
    if (
      checkSpanishTaxId(issuer.taxId).valid &&
      validVerifactuName(issuer.name) &&
      region === "peninsula" &&
      !row?.sii
    ) {
      await senderCredential(tx, id, a, issuer.taxId);
      ready = declared && reviewed;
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
  else if (row?.proxy && same && row.requestedBy && !row.declarationId && (reviewed || !row.reviewedAt))
    state = "pending";
  else if (row?.activeFrom) {
    if (mode(row) !== "blocked") state = !active ? "suspended" : row.exit ? "scheduled" : "active";
  }
  return {
    organizationId: id,
    revision: row?.revision ?? null,
    issuer,
    region,
    proxy,
    state,
    ready,
    reviewed,
    declared,
    exit: row?.exit ?? null,
    notified: !!row?.notified,
    test: config.environment === "test",
  };
}

export async function changeActivation(tx: Tx, a: Authority, input: ActivationAction, userId: string) {
  const { organizationId: id, issuer, region, action } = input;
  const current = await status(tx, id, a);
  if (
    input.revision !== current.revision ||
    issuer.taxId !== current.issuer.taxId ||
    issuer.name !== current.issuer.name ||
    region !== current.region ||
    current.state === "outside"
  )
    denied();
  const row = await enrollment(tx, id);
  if (row?.sii) denied();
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
        ...(!exit && { activeFrom: null, verificationId: null, evidence: null, reviewedAt: null, requestedBy: "" }),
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
  const config = deployment(a);
  if (
    row?.activeFrom &&
    (row.issuer !== issuer.taxId || row.proxy !== config.proxy || row.environment !== config.environment)
  )
    denied();
  const base = { revision, issuer: issuer.taxId, name: issuer.name, region, ...config, requestedBy: userId };
  if (action === "request") {
    if (!current.proxy || current.reviewed || current.state === "pending") denied();
    const values = {
      ...base,
      evidence: null,
      reviewedAt: null,
      validFrom: null,
      validUntil: null,
      verificationId: null,
      declarationId: null,
    };
    await tx
      .insert(table)
      .values({ ...values, organizationId: id })
      .onConflictDoUpdate({ target: table.organizationId, set: values });
    return;
  }
  if (!current.ready) denied();
  if (!current.proxy && row?.verificationId) {
    const [flow] = await tx.select().from(verifactuFlow).where(eq(verifactuFlow.organizationId, id));
    const local = a.deployment === "selfHosted" ? await a.local(tx, id) : null;
    if (flow?.deniedVerification === [row.verificationId, local?.fingerprint].filter(Boolean).join("/")) denied();
  }
  const declaration = await a.declaration?.(tx, id);
  if (!declaration) denied();
  const values = {
    ...base,
    activeFrom: new Date(),
    verificationId: current.proxy ? row?.verificationId : newId(),
    declarationId: declaration.id,
    ...(current.state === "inactive" && { exit: null, notified: false }),
  };
  await tx
    .insert(table)
    .values({ ...values, organizationId: id })
    .onConflictDoUpdate({ target: table.organizationId, set: values });
  const result = await status(tx, id, a);
  if (result.state !== "active" && result.state !== "scheduled") denied();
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
        reviewedAt: null,
        evidence: null,
        requestedBy: "",
        declarationId: null,
      })
      .where(tenant(id));
  }
}

export async function canIssue(tx: Tx, id: string, a: Authority | null) {
  return (await issuance(tx, id, a)).allowed;
}

/** Whether the business can issue a new invoice, and whether its record would go to the AEAT. */
export async function issuance(tx: Tx, id: string, a: Authority | null) {
  const row = await enrollment(tx, id);
  const policy = mode(row);
  const allowed = await (async () => {
    if (policy === "blocked") return false;
    if (policy === "outside") return !!row && currentIdentity(tx, row);
    if (policy === "legacy") return true;
    if (!a) return false;
    const result = await status(tx, id, a);
    return result.state === "active" || result.state === "scheduled";
  })();
  return { allowed, verifactu: allowed && policy === "adapted" };
}
