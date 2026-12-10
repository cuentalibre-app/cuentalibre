import type { SyncCommand, ViesCheck } from "@cuentalibre/contracts";
import {
  checkSpanishTaxId,
  countryOf,
  normalizeTaxId,
  viesCheckApplies,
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
/** All the checks before one batch, which waits for them. */
const BATCH_TIMEOUT_MS = 20_000;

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
        // A number VIES finds malformed comes back as 400 with its error code
        if (!response.ok && response.status !== 400) throw new Error(`VIES answered ${response.status}`);
        body = (await response.json()) as ViesResponse;
      } catch (error) {
        console.warn("Could not reach VIES:", error);
        return { status: "unavailable" };
      }
      return toAnswer(number, body);
    },
  };
}

/** Errors VIES gives for a malformed number, which is as good as one that isn't registered. */
const MALFORMED = new Set(["INVALID_INPUT", "VOW-ERR-2600"]);

/** Errors come as `errorWrappers`. */
export function toAnswer(number: ViesNumber, body: ViesResponse): ViesAnswer {
  const error = body.errorWrappers?.[0]?.error;
  if (error && !MALFORMED.has(error)) {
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
 * Answers VIES gave before a batch, by the VAT number checked
 * (`viesVatNumber`), and the clients VIES answered about every number the
 * batch gives them: one of these without an answer for its number at issue
 * had it changed meanwhile.
 */
export interface ViesChecks {
  answers: ReadonlyMap<string, ViesCheck>;
  clients: ReadonlySet<string>;
}

/** A client's tax ID and country as the batch leaves them just before its command at `index`. */
function clientBefore(
  commands: SyncCommand[],
  index: number,
  clientId: string,
  row: { taxId: string; country: string | null } | undefined,
) {
  let client = row && { taxId: row.taxId, country: row.country ?? undefined };
  for (const command of commands.slice(0, index)) {
    if (command.type === "create" && command.entity === "clients" && command.data.id === clientId)
      client = { taxId: command.data.taxId, country: command.data.country };
    else if (command.type === "update" && command.entity === "clients" && command.id === clientId && client) {
      // Changes of the wrong type are the transaction's to refuse
      const { taxId, country } = command.changes;
      if (typeof taxId === "string") client.taxId = taxId;
      if (typeof country === "string" || country === null) client.country = country ?? undefined;
    } else if (command.type === "delete" && command.entity === "clients" && command.id === clientId) client = undefined;
  }
  return client;
}

/** Whether `invoiceSettings.validateVies` is on as the batch leaves it just before its command at `index`. */
function validatesBefore(commands: SyncCommand[], index: number, stored: boolean) {
  let on = stored;
  for (const command of commands.slice(0, index))
    if (command.type === "saveSettings" && command.section === "invoiceSettings")
      on = (command.data as { validateVies?: unknown } | null)?.validateVies !== false;
  return on;
}

/**
 * Before issuing intra-EU invoices, asks VIES about each client's VAT number
 * as the batch leaves it, outside the transaction so a slow member state
 * doesn't hold the organization's lock. `issueInvoice` decides on these
 * answers, never on a `viesCheck` the caller stored. Each answer is also
 * stored on the contact right away, so it stays even if the batch is
 * refused. When VIES doesn't answer, or the batch's time for VIES runs
 * out, there is no entry. Imported invoices
 * were issued elsewhere and aren't checked.
 */
export async function checkClientsInVies(c: Context<AppEnv>, commands: SyncCommand[]): Promise<ViesChecks> {
  const answers = new Map<string, ViesCheck>();
  const clients = new Set<string>();
  const issues = commands.flatMap((command, index) =>
    command.type === "issue" &&
    command.number === undefined &&
    command.data.operationType === "intraEu" &&
    command.data.clientId
      ? [{ index, clientId: command.data.clientId }]
      : [],
  );
  if (issues.length === 0) return { answers, clients };
  const db = c.get("db");
  const organizationId = c.get("organizationId");
  const { validateVies } = (await readSettings(db, organizationId)).invoiceSettings;

  let requester: ViesNumber | null | undefined;
  const asked = new Set<string>();
  const unanswered = new Set<string>();
  const deadline = Date.now() + BATCH_TIMEOUT_MS;
  for (const { index, clientId } of issues) {
    if (!validatesBefore(commands, index, validateVies)) continue;
    const row = await findContact(db, organizationId, clientId);
    if (row && row.role !== "client") continue;
    const client = clientBefore(commands, index, clientId, row);
    const number = client && viesNumber(client.taxId, countryOf(client));
    if (!number) continue;
    if (answers.has(viesVatNumber(number))) {
      clients.add(clientId);
      continue;
    }
    // Asked without an answer, or past the deadline: VIES didn't answer
    if (asked.has(viesVatNumber(number)) || Date.now() >= deadline) {
      unanswered.add(clientId);
      continue;
    }
    asked.add(viesVatNumber(number));
    requester ??= await requesterOf(db, organizationId);
    const answer = await c.get("vies").check(number, requester);
    if (answer.status === "unavailable") {
      unanswered.add(clientId);
      continue;
    }
    answers.set(answer.check.vatNumber, answer.check);
    clients.add(clientId);
    // Stored only on a saved client that still has the number checked
    if (row && viesCheckApplies(answer.check, toContact(row)))
      await applyCommands(db, scopeOf(c), [
        {
          type: "update",
          entity: "clients",
          id: clientId,
          changes: { vies: answer.check.valid || null, viesCheck: answer.check },
        },
      ]);
  }
  for (const clientId of unanswered) clients.delete(clientId);
  return { answers, clients };
}
