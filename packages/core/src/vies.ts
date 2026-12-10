import { EU_VAT_PREFIXES, SPAIN, countryOf, normalizeTaxId } from "./contacts";

/*
 * Checks of EU VAT numbers against VIES, the European Commission's register of
 * operators that may trade within the EU without VAT. An intra-EU invoice
 * needs a client registered there.
 */

/** A VAT number as VIES asks for it: the member state's code and the number without it. */
export interface ViesNumber {
  countryCode: string;
  number: string;
}

/**
 * "FR 40 303 265 045" in Francia → { countryCode: "FR", number: "40303265045" }:
 * the VAT number of a contact in another member state, with or without its
 * prefix. Null for Spain, countries outside the EU and an empty number.
 */
export function viesNumber(taxId: string, country: string): ViesNumber | null {
  const countryCode = EU_VAT_PREFIXES[country];
  if (!countryCode || country === SPAIN) return null;
  const id = normalizeTaxId(taxId);
  const number = id.startsWith(countryCode) ? id.slice(countryCode.length) : id;
  return /^[0-9A-Z+*]{2,12}$/.test(number) ? { countryCode, number } : null;
}

/** "FR40303265045": how a check names the number it checked. */
export const viesVatNumber = ({ countryCode, number }: ViesNumber) => countryCode + number;

interface Checked {
  /** As `viesVatNumber` gives it. */
  vatNumber: string;
  /** ISO date and time. */
  checkedAt: string;
}

/** Whether a check is of the contact's current VAT number, so it still describes the contact. */
export function viesCheckApplies(check: Checked, contact: { taxId: string; country?: string }): boolean {
  const number = viesNumber(contact.taxId, countryOf(contact));
  return number !== null && viesVatNumber(number) === check.vatNumber;
}

/** "2026-10-01": the first day of the quarter of an ISO date. */
export function quarterStart(date: string): string {
  const month = Number(date.slice(5, 7));
  const first = month - ((month - 1) % 3);
  return `${date.slice(0, 4)}-${String(first).padStart(2, "0")}-01`;
}

/**
 * Whether a check is recent enough for an invoice dated `issuedOn`: of the
 * contact's current number, and made since the invoice's quarter began. Older
 * ones are repeated before issuing, since a number can be deregistered.
 */
export function viesCheckIsCurrent(
  check: Checked | undefined,
  contact: { taxId: string; country?: string },
  issuedOn: string,
): boolean {
  return !!check && viesCheckApplies(check, contact) && check.checkedAt.slice(0, 10) >= quarterStart(issuedOn);
}
