import type { SyncCommand, ViesCheck } from "@cuentalibre/contracts";
import {
  checkSpanishTaxId,
  countryOf,
  normalizeTaxId,
  viesCheckIsCurrent,
  viesNumber,
  viesVatNumber,
  type ViesNumber,
} from "@cuentalibre/core";
import type { Context } from "hono";
import type { AppEnv } from "./context";
import type { Tx } from "./db/client";
import { ApiError } from "./errors";
import { scopeOf } from "./middleware";
import { findContact, toContact } from "./sync/contacts";
import { readSettings } from "./sync/settings";
import { applyCommands } from "./sync/write";

/*
 * Checks of EU VAT numbers against VIES, the European Commission's register of
 * intra-EU operators. Only the server asks VIES: it names the organization as
 * the requester, so VIES gives a consultation number that proves the check.
 */

/** VIES's answer, or `unavailable` when it or the member state's register didn't answer. */
export type ViesAnswer = { status: "checked"; check: ViesCheck } | { status: "unavailable" };

export interface Vies {
  check(number: ViesNumber, requester: ViesNumber | null): Promise<ViesAnswer>;
}

const VIES_URL = "https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number";
/** VIES usually answers in under a second; a member state's register may hang. */
const TIMEOUT_MS = 10_000;

interface ViesResponse {
  valid?: boolean;
  requestDate?: string;
  requestIdentifier?: string;
  name?: string;
  address?: string;
  errorWrappers?: { error?: string }[];
}

/** VIES's REST service. */
export function viesService(fetchImpl: typeof fetch = fetch): Vies {
  return {
    async check(number, requester) {
      let body: ViesResponse;
      try {
        const response = await fetchImpl(VIES_URL, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            countryCode: number.countryCode,
            vatNumber: number.number,
            ...(requester && { requesterMemberStateCode: requester.countryCode, requesterNumber: requester.number }),
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`VIES answered ${response.status}`);
        body = (await response.json()) as ViesResponse;
      } catch (error) {
        console.warn("Could not reach VIES:", error);
        return { status: "unavailable" };
      }
      return toAnswer(number, body);
    },
  };
}

/** Errors come as `errorWrappers`; a malformed number (`INVALID_INPUT`) is as good as one that isn't registered. */
export function toAnswer(number: ViesNumber, body: ViesResponse): ViesAnswer {
  const error = body.errorWrappers?.[0]?.error;
  if (error && error !== "INVALID_INPUT") {
    console.warn(`VIES couldn't check ${number.countryCode}: ${error}`);
    return { status: "unavailable" };
  }
  if (!error && typeof body.valid !== "boolean") return { status: "unavailable" };
  // Member states that keep them private answer "---"
  const given = (value: string | undefined) => {
    const text = value?.replace(/\s*\n\s*/g, ", ").trim();
    return text && text !== "---" ? text : undefined;
  };
  const check: ViesCheck = {
    vatNumber: viesVatNumber(number),
    checkedAt: body.requestDate && !error ? new Date(body.requestDate).toISOString() : new Date().toISOString(),
    valid: !error && body.valid === true,
  };
  const name = given(body.name);
  const address = given(body.address);
  if (name) check.name = name;
  if (address) check.address = address;
  if (body.requestIdentifier) check.consultationNumber = body.requestIdentifier;
  return { status: "checked", check };
}

/** The organization's own VAT number, which VIES needs to give a consultation number. */
async function requesterOf(tx: Tx, organizationId: string): Promise<ViesNumber | null> {
  const { businessProfile } = await readSettings(tx, organizationId);
  if (!checkSpanishTaxId(businessProfile.taxId).valid) return null;
  return { countryCode: "ES", number: normalizeTaxId(businessProfile.taxId).replace(/^ES/, "") };
}

/** Checks a VAT number of another member state. Rejects one that isn't, and answers 503 when VIES doesn't. */
export async function checkVatNumber(c: Context<AppEnv>, taxId: string, country: string): Promise<ViesCheck> {
  const number = viesNumber(taxId, country);
  if (!number)
    throw new ApiError(400, "not_eu_vat_number", "VIES checks VAT numbers of EU member states other than Spain.");
  const answer = await c.get("vies").check(number, await requesterOf(c.get("db"), c.get("organizationId")));
  if (answer.status === "unavailable")
    throw new ApiError(
      503,
      "vies_unavailable",
      "VIES, or the member state's register, isn't answering; try again later.",
    );
  return answer.check;
}

/**
 * Before issuing intra-EU invoices, checks again each client whose last check
 * is older than the invoice's quarter, and stores what VIES answers, so
 * `issueInvoice` refuses a number it says isn't valid. When VIES doesn't
 * answer, the last known result stands. Imported invoices were issued elsewhere
 * and aren't checked.
 */
export async function refreshViesChecks(c: Context<AppEnv>, commands: SyncCommand[]) {
  const issues = commands.flatMap((command) =>
    command.type === "issue" && command.number === undefined && command.data.operationType === "intraEu"
      ? [command.data]
      : [],
  );
  if (issues.length === 0) return;
  const db = c.get("db");
  const organizationId = c.get("organizationId");
  const settings = await readSettings(db, organizationId);
  if (!settings.invoiceSettings.validateVies) return;

  let requester: ViesNumber | null | undefined;
  const checked = new Set<string>();
  for (const invoice of issues) {
    if (!invoice.clientId || checked.has(invoice.clientId)) continue;
    checked.add(invoice.clientId);
    const row = await findContact(db, organizationId, invoice.clientId);
    if (!row || row.role !== "client") continue;
    const client = toContact(row);
    if (viesCheckIsCurrent(client.viesCheck, client, invoice.issuedOn)) continue;
    const number = viesNumber(client.taxId, countryOf(client));
    if (!number) continue;
    requester ??= await requesterOf(db, organizationId);
    const answer = await c.get("vies").check(number, requester);
    if (answer.status === "unavailable") continue;
    await applyCommands(db, scopeOf(c), [
      {
        type: "update",
        entity: "clients",
        id: client.id,
        changes: { vies: answer.check.valid || null, viesCheck: answer.check },
      },
    ]);
  }
}
