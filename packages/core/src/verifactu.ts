import { aeatFiler, filerTaxId, type FilerProfile } from "./aeat-files";
import { COUNTRY_CODES, EU_VAT_PREFIXES, checkSpanishTaxId, countryOf, SPAIN } from "./contacts";
import {
  addDays,
  invoiceTotals,
  isSupportedDate,
  missingIssuerFields,
  VAT_RATES,
  type InvoiceLine,
  type InvoiceSeriesKey,
  type InvoiceTotals,
  type IssuerProfile,
  type OperationType,
} from "./invoices";
import type { RentalLocation } from "./informative-returns";
import { DEFAULT_RECTIFICATION, type Rectification } from "./rectifying";
import { viesNumber, viesVatNumber } from "./vies";
import { cents, type Cents } from "./money";

/** Only the fields needed before assigning a number. A draft can still have its own number. */
interface InvoiceInput {
  series: InvoiceSeriesKey;
  rectification?: Rectification;
  incomeType?: string;
  clientId: string;
  issuedOn: string;
  operationOn: string | null;
  operationType: OperationType;
  cashBasis: boolean;
  rental: boolean;
  rentalLocation?: RentalLocation | null;
  lines: readonly (InvoiceLine & { concept: string })[];
}

interface IssuerSettings {
  businessProfile: IssuerProfile & FilerProfile & { country: string };
  taxSetup: { region: string; vatRegime: string; variousClientsId: string | null };
}

/** The AEAT compares dates with its own calendar, independently of the server's time zone. */
export function verifactuToday(at: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(at);
}

function validText(value: string, limit: number) {
  return (
    value.length > 0 &&
    value.length <= limit * 2 &&
    [...value].length <= limit &&
    !/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(value)
  );
}

interface OriginalInvoice {
  number: string;
  issuedOn: string;
  base: Cents;
  vat: Cents;
  surcharge: Cents;
  lineCount: number;
}

export const saleOfGoods = (incomeType: string) => incomeType === "700";

/** Usual causes only. Additional exemptions and special regimes require explicit invoice data (#268). */
function operation(invoice: InvoiceInput) {
  switch (invoice.operationType) {
    case "national":
      return "S1";
    case "exempt":
      return "E1";
    case "notSubject":
      return "N2";
    case "reverseCharge":
      return "S2";
    case "intraEu":
      return invoice.incomeType && saleOfGoods(invoice.incomeType) ? "E5" : "N2";
    case "export":
      return "E2";
  }
}

/**
 * Whether a rental's operation type and VAT agree with its property. Property abroad is not subject to
 * Spanish VAT (article 70.1.1 of the VAT Act). In Spain it is taxed at 21 %, the only rate the AEAT takes
 * for business premises (error 1206), exempt (dwellings), or not subject where VAT doesn't apply (Canarias).
 */
function rentalFits(invoice: InvoiceInput, lines: InvoiceInput["lines"]) {
  if (invoice.operationType === "notSubject") return true;
  if (invoice.rentalLocation === "abroad") return false;
  return (
    invoice.operationType === "exempt" ||
    (invoice.operationType === "national" && lines.every((line) => line.vatRate === 0.21))
  );
}

/** Cash basis goes first: a record's line takes a single key, and 07 decides when its VAT is due. */
function regimeKey(invoice: InvoiceInput) {
  if (invoice.cashBasis) return "07";
  if (invoice.operationType === "export") return "02";
  return invoice.rental && invoice.operationType === "national" ? "11" : "01";
}

function recipientId(client: { taxId: string; country?: string | null }, type: OperationType) {
  const country = countryOf({ country: client.country ?? undefined });
  if (type === "intraEu") {
    const vat = viesNumber(client.taxId, country);
    if (!vat) return null;
    return { taxId: viesVatNumber(vat), other: { country: COUNTRY_CODES[country]!, type: "02" } } as const;
  }
  if (country === SPAIN) return checkSpanishTaxId(client.taxId).valid ? { taxId: filerTaxId(client.taxId) } : null;
  const code = COUNTRY_CODES[country];
  if (!code || !(type === "export" || type === "notSubject") || !validText(client.taxId.trim(), 20)) return null;
  return { taxId: client.taxId.trim(), other: { country: code, type: "04" } } as const;
}

/** A corrected recipient ID as the record writes it, or null if it isn't valid. A foreign
 * recipient keeps its country and kind of ID (02, EU VAT number; 04, issued by its country). */
export function verifactuRecipientTaxId(taxId: string, other?: { country: string; type: string }) {
  const id = taxId.trim();
  if (!other) return checkSpanishTaxId(id).valid ? filerTaxId(id) : null;
  if (other.type !== "02") return validText(id, 20) ? id : null;
  const country = Object.keys(EU_VAT_PREFIXES).find((name) => COUNTRY_CODES[name] === other.country);
  const vat = country && viesNumber(id, country);
  return vat ? viesVatNumber(vat) : null;
}

/** AEAT validations §3.1.3.1. Run before numbering with the server's issuer and client. */
export function prepareVerifactuInvoice(
  invoice: InvoiceInput,
  { businessProfile: profile, taxSetup }: IssuerSettings,
  client: { name: string; taxId: string; country?: string | null; variousClients?: boolean | null },
  today: string,
  original?: OriginalInvoice,
) {
  if (
    (invoice.series === "rectifying" && (!original || original.surcharge !== 0)) ||
    client.variousClients ||
    !invoice.clientId ||
    invoice.clientId === taxSetup.variousClientsId
  )
    return { problem: "invoiceType" } as const;
  const qualification = operation(invoice);
  if (
    profile.country !== SPAIN ||
    (qualification !== "S1" && invoice.lines.some((line) => line.vatRate !== 0)) ||
    (invoice.operationType === "national" && countryOf({ country: client.country ?? undefined }) !== SPAIN)
  )
    return { problem: "operationType" } as const;
  const cash = invoice.cashBasis;
  if (
    taxSetup.region !== "peninsula" ||
    (taxSetup.vatRegime !== "general" && !(taxSetup.vatRegime === "cashBasis" && cash)) ||
    (cash && qualification !== "S1" && qualification !== "E1") ||
    invoice.lines.some((line) => line.surchargeRate)
  )
    return { problem: "regime" } as const;
  const rectification = invoice.series === "rectifying" ? (invoice.rectification ?? DEFAULT_RECTIFICATION) : undefined;
  const replacement = rectification?.method === "substitution";
  // The record of a substitution carries only the corrected lines
  const recorded = invoice.lines.slice(replacement ? original!.lineCount : 0);
  if (invoice.rental && !rentalFits(invoice, recorded)) return { problem: "rental" } as const;

  const filer = aeatFiler(profile);
  if (!filer || missingIssuerFields(profile).length || !checkSpanishTaxId(profile.taxId).valid)
    return { problem: "issuer" } as const;
  const issuerName = [filer.surnames, filer.name].filter(Boolean).join(" ");
  if (!validText(issuerName, 120)) return { problem: "issuer" } as const;
  const recipientName = client.name.trim();
  const identity = recipientId(client, invoice.operationType);
  if (!validText(recipientName, 120) || !identity) return { problem: "recipient" } as const;

  const { issuedOn, operationOn } = invoice;
  if (!isSupportedDate(issuedOn) || issuedOn < "2024-10-28" || issuedOn > today)
    return { problem: "issuedOn" } as const;
  const earliest = String(Number(today.slice(0, 4)) - 20) + today.slice(4);
  if (operationOn !== null && (!isSupportedDate(operationOn) || operationOn > issuedOn || operationOn < earliest))
    return { problem: "operationOn" } as const;

  if (invoice.lines.some((line) => !VAT_RATES.some((rate) => rate === line.vatRate)))
    return { problem: "vatRate" } as const;
  if (!verifactuAmounts(invoiceTotals([...invoice.lines]))) return { problem: "amount" } as const;
  const description = recorded
    .map((line) => line.concept.trim())
    .filter(Boolean)
    .join(", ");
  if (!validText(description, 500)) return { problem: "description" } as const;

  return {
    problem: null,
    data: {
      invoiceType: rectification?.reason ?? "F1",
      ...(rectification && original && { rectified: { ...original, method: replacement ? "S" : "I" } }),
      issuer: { name: issuerName, taxId: filerTaxId(profile.taxId) },
      recipient: { name: recipientName, ...identity },
      issuedOn,
      ...(operationOn && operationOn !== issuedOn && { operationOn }),
      description,
      tax: "01",
      regimeKey: regimeKey(invoice),
      qualification,
    },
  } as const;
}

/**
 * Use the grouped VAT frozen from the stored lines, just as form 303 does.
 * ImporteTotal excludes both IRPF withheld and expenses paid on the client's behalf.
 */
export function verifactuAmounts(totals: InvoiceTotals) {
  const total = cents(totals.base + totals.vat);
  // ImporteSgn12.2Type allows up to twelve whole euro digits and two decimals.
  const fits = (value: number) => Number.isSafeInteger(value) && Math.abs(value) < 100_000_000_000_000;
  if (
    totals.surcharge !== 0 ||
    !fits(total) ||
    !fits(totals.vat) ||
    totals.vatBreakdown.some(({ base, vat }) => !fits(base) || !fits(vat))
  )
    return null;
  return {
    breakdown: totals.vatBreakdown,
    totalTax: totals.vat,
    total,
    macrodata: Math.abs(total) >= 10_000_000_000,
  };
}

/** The fiscal data passed to the record writer once the invoice has been numbered. */
export type VerifactuInvoice = NonNullable<ReturnType<typeof prepareVerifactuInvoice>["data"]> &
  NonNullable<ReturnType<typeof verifactuAmounts>> & { id: string; number: string; issuedAt: Date };

/** Errors about when the record was sent, or a technical failure at the AEAT: the
 * same invoice in a new record, generated now, can pass. */
const resendable = ["1112", "1241", "1243", "1256", "1288", "2004"];

/** What the user can do about an AEAT answer (tikeV1.0/cont/ws/errores.properties):
 * fix an identity, send the record again, or void an invoice whose number and date the
 * AEAT already holds for another one. Anything else needs support, because the same data
 * would fail again. Changing the issuer NIF would change the invoice key and its chain. */
export function verifactuCorrection(result: { status: string; code?: string; description?: string }, foreign: boolean) {
  if (result.status === "Correcto" || !result.code) return;
  if (resendable.includes(result.code)) return "resend";
  if (result.status === "Incorrecto" && result.code === "3000") return "void";
  if (result.status === "Incorrecto" && result.code === "1282") return "issuer";
  if (["1109", "1110", "1123"].includes(result.code)) {
    if (/SistemaInformatico|Tercero|Generador|Representante/i.test(result.description ?? "")) return;
    if (/ObligadoEmision|NombreRazonEmisor|\bemisor\b/i.test(result.description ?? ""))
      return result.status === "Incorrecto" ? "issuer" : undefined;
  }
  if (foreign) return ["1103", "1121", "1222", "1239"].includes(result.code) ? "recipient" : undefined;
  if (["1109", "1110", "1123", "1149", "1193", "1239", "2001"].includes(result.code)) return "recipient";
}

/**
 * What came of voiding an invoice the AEAT never registered. The record says so
 * (SinRegistroPrevio), and the AEAT refuses it because another invoice holds that number
 * and date: the other one stays as it was and ours was never there, so it is settled.
 */
export function verifactuVoided(result: { status: string; code?: string }) {
  return result.status !== "Incorrecto" || result.code === "3000" || result.code === "3001";
}

export function validVerifactuName(name: string) {
  return name === name.trim() && validText(name, 120);
}

export function priorRejection(rejected: boolean, previous?: "X" | "N" | "S") {
  return !rejected ? "N" : !previous || previous === "X" ? "X" : "S";
}

export function verifactuPeriod(invoice: { issuedOn: string; operationOn?: string }) {
  const date = invoice.operationOn ?? invoice.issuedOn;
  return { year: date.slice(0, 4), month: date.slice(5, 7) };
}

export function verifactuNeedsAttention(record: { status: string; generatedAt: string; pause?: string }, now: number) {
  return (
    record.status !== "accepted" &&
    record.status !== "voided" &&
    (record.status !== "pending" ||
      (!!record.pause && record.pause !== "reconciling") ||
      now - Date.parse(record.generatedAt) >= 60 * 60 * 1000)
  );
}

/** Madrid calendar days for reminders, exact validity instant for authorization. */
export function certificateWarning(expires: Date, now: Date) {
  if (expires <= now) return "expired";
  const day = verifactuToday(expires);
  const today = verifactuToday(now);
  if (day <= addDays(today, 7)) return "week";
  if (day <= addDays(today, 30)) return "month";
  return null;
}

/** Madrid calendar days. See AEAT trial FAQ and article 17 of HAC/1177/2024. */
export const verifactuDeadline = "2028-10-06";

export function verifactuExit(today: string) {
  return today < verifactuDeadline ? null : today.slice(0, 4) + "-12-31";
}

export function issuanceMode(today: string, active: boolean, exit: string | null, notified: boolean) {
  if (active && !(exit && notified && today > exit)) return "adapted";
  return today < verifactuDeadline ? "legacy" : "blocked";
}

export function exitHeader(today: string, exit: string | null) {
  if (!exit || today > exit || exit !== verifactuExit(today)) return undefined;
  return exit.split("-").reverse().join("-");
}

export function verifactuIdentity(profile: FilerProfile) {
  const filer = aeatFiler(profile);
  return {
    taxId: filerTaxId(profile.taxId),
    name: filer ? [filer.surnames, filer.name].filter(Boolean).join(" ") : "",
  };
}
