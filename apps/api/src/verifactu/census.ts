import { and, eq, inArray, sql } from "drizzle-orm";
import type { CensusPair, CensusResult } from "@cuentalibre/contracts";
import { checkSpanishTaxId, filerTaxId, validVerifactuName } from "@cuentalibre/core";
import type { Db, Tx } from "../db/client";
import { censusCheck as cache } from "../db/schema";
import { ApiError } from "../errors";
import { readSettings } from "../sync/settings";
import { AuthorityError, denied, type Authority } from "./authority";
import { required, soapBody, value } from "./response";
import { escapeXml, soap } from "./xml";

const base = "http://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/burt/jdit/ws/";
const output = base + "VNifV2Sal.xsd";
const results = new Map<string, CensusResult>([
  ["identificado", "identified"],
  ["no identificado", "unknown"],
  ["no identificado-similar", "similar"],
  ["identificado-baja", "inactive"],
  ["identificado-revocado", "revoked"],
  ["no procesado", "unprocessed"],
]);

export async function senderCredential(db: Tx, org: string, authority: Authority, issuer: string) {
  const local = authority.deployment === "selfHosted" ? await authority.local(db, org).catch(denied) : null;
  if (local && local.organizationId !== org) denied();
  const cloud = authority.deployment === "cloud";
  const credential = cloud ? await authority.operator().catch(denied) : local?.credential;
  const now = new Date();
  if (
    !credential ||
    credential.environment !== (cloud ? authority.env.VERIFACTU_ENV : authority.environment) ||
    credential.holder !== (cloud ? authority.proxy : issuer) ||
    !(credential.validFrom <= now && now < credential.validUntil)
  )
    denied();
  return credential;
}

async function censusSender(db: Db, org: string, authority: Authority | null) {
  if (!authority) denied();
  const issuer = filerTaxId((await readSettings(db, org)).businessProfile.taxId);
  if (!checkSpanishTaxId(issuer).valid) denied();
  const credential = await senderCredential(db, org, authority, issuer);
  if (!credential.census) denied();
  return credential.census;
}

export async function verifyIssuer(db: Db, org: string, authority: Authority, pair: CensusPair) {
  const credential = await senderCredential(db, org, authority, pair.taxId);
  // The transport exposes no census endpoint in PRE. Never route fixtures to production.
  if (credential.environment === "test") return;
  if (!credential.census || (await lookup(credential.census, [pair]))[0]?.result !== "identified")
    throw new ApiError(400, "issuer_unidentified", "Issuer not identified.");
}

export async function censusAvailable(db: Db, org: string, authority: Authority | null) {
  try {
    await censusSender(db, org, authority);
    return true;
  } catch (error) {
    if (error instanceof AuthorityError) return false;
    throw error;
  }
}

const key = (pair: CensusPair) => JSON.stringify([pair.taxId, pair.name]);

async function lookup(send: (xml: string) => Promise<string>, pairs: CensusPair[]) {
  const people = pairs
    .map((p) => `<Contribuyente><Nif>${escapeXml(p.taxId)}</Nif><Nombre>${escapeXml(p.name)}</Nombre></Contribuyente>`)
    .join("");
  const xml = `<s:Envelope xmlns:s="${soap}"><s:Body><VNifV2Ent xmlns="${base}VNifV2Ent.xsd">${people}</VNifV2Ent></s:Body></s:Envelope>`;
  try {
    const body = soapBody(await send(xml));
    const rows = required(body, "VNifV2Sal", output).children;
    if (rows.length !== pairs.length) throw new Error();
    return rows.map((row, i) => {
      const pair = pairs[i]!;
      const result = results.get(value(row, "Resultado", output).toLowerCase());
      if (row.uri !== output || row.name !== "Contribuyente" || value(row, "Nif", output) !== pair.taxId || !result)
        throw new Error();
      return { ...pair, result };
    });
  } catch (error) {
    if (error instanceof AuthorityError) throw error;
    throw new ApiError(503, "census_unavailable", "The census service did not return a complete answer.");
  }
}

export async function checkCensus(db: Db, org: string, authority: Authority | null, pairs: CensusPair[]) {
  if (pairs.some((p) => !checkSpanishTaxId(p.taxId).valid || !validVerifactuName(p.name)))
    throw new ApiError(400, "invalid_request", "Expected a Spanish tax ID and name.");
  const unique = new Map(pairs.map((p) => [key(p), p]));
  const cached = await db
    .select()
    .from(cache)
    .where(
      and(
        eq(cache.organizationId, org),
        inArray(
          cache.taxId,
          pairs.map((p) => p.taxId),
        ),
      ),
    );
  const found = new Map(
    cached
      .filter((r) => r.result === "identified" || Date.now() - r.checkedAt.getTime() < 86_400_000)
      .map((r) => [key(r), r.result]),
  );
  const missing = [...unique.values()].filter((p) => !found.has(key(p)));
  const send = await censusSender(db, org, authority);
  if (missing.length) {
    const fresh = await lookup(send, missing);
    await censusSender(db, org, authority);
    await db
      .insert(cache)
      .values(fresh.map((row) => ({ ...row, organizationId: org })))
      .onConflictDoUpdate({
        target: [cache.organizationId, cache.taxId, cache.name],
        set: { result: sql`excluded.result`, checkedAt: sql`now()` },
      });
    for (const row of fresh) found.set(key(row), row.result);
  }
  return pairs.map((p) => found.get(key(p))!);
}
