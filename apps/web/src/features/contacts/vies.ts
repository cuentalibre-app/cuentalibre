import { countryOf, viesCheckApplies, viesCheckIsCurrent, viesNumber } from "@cuentalibre/core";
import type { Contact, ContactRole, ViesCheck } from "@cuentalibre/contracts";
import { currentBackend } from "@/data/backend";
import { contactsStore } from "./contacts-store";

/*
 * Checks of EU contacts' VAT numbers against VIES, which the server asks. The
 * answer sets `vies` and is kept as `viesCheck`: proof of the check, and what
 * tells whether it must be repeated before issuing an intra-EU invoice.
 */

/** What VIES answered, or why there is no answer: it didn't, or there is no server to ask it. */
export type ViesResult = { status: "checked"; check: ViesCheck } | { status: "unavailable" | "noServer" };

/** Whether the contact's tax ID is one VIES can check: of another member state, and shaped like one. */
export const canCheckVies = (taxId: string, country: string) => viesNumber(taxId, country) !== null;

export async function checkVies(taxId: string, country: string): Promise<ViesResult> {
  const ask = currentBackend().checkVies;
  if (!ask) return { status: "noServer" };
  try {
    return { status: "checked", check: await ask({ taxId, country }) };
  } catch (error) {
    console.warn("VIES check failed:", error);
    return { status: "unavailable" };
  }
}

/** The contact's fields as a check leaves them: `vies` from its answer, and its name and address where empty. */
export function viesChanges(contact: { name: string; address?: string }, check: ViesCheck) {
  return {
    vies: check.valid,
    viesCheck: check,
    ...(check.name && !contact.name.trim() && { name: check.name }),
    ...(check.address && !contact.address?.trim() && { address: check.address }),
  };
}

/** Checks a saved contact and stores the answer. */
export async function checkContactVies(role: ContactRole, contact: Contact) {
  const result = await checkVies(contact.taxId, countryOf(contact));
  if (result.status === "checked") {
    const { vies, ...changes } = viesChanges(contact, result.check);
    contactsStore.update(role, contact.id, { ...changes, vies: vies || undefined });
  }
  return result;
}

/**
 * Before issuing an intra-EU invoice dated `issuedOn`: checks the client again
 * unless it was checked since the invoice's quarter began. Answers whether VIES
 * says its number isn't valid; when VIES doesn't answer, the last result stands,
 * however old, as the server decides.
 */
export async function clientFailsVies(client: Contact, issuedOn: string): Promise<boolean> {
  const last = client.viesCheck && viesCheckApplies(client.viesCheck, client) ? client.viesCheck : undefined;
  if (last && viesCheckIsCurrent(last, client, issuedOn)) return !last.valid;
  if (!canCheckVies(client.taxId, countryOf(client))) return false;
  const result = await checkContactVies("client", client);
  return result.status === "checked" ? !result.check.valid : last?.valid === false;
}
