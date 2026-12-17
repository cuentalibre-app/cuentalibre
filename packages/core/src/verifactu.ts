import { aeatFiler, filerTaxId, type FilerProfile } from "./aeat-files";
import { checkSpanishTaxId, countryOf, SPAIN } from "./contacts";
import {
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
import { cents } from "./money";

/** Only the fields needed before assigning a number. A draft can still have its own number. */
interface InvoiceInput {
  series: InvoiceSeriesKey;
  clientId: string;
  issuedOn: string;
  operationOn: string | null;
  operationType: OperationType;
  cashBasis: boolean;
  rental: boolean;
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

/**
 * Fiscal fields of a domestic F1 under the general VAT regime. Run before numbering
 * a new invoice, with the issuer and client read by the server. Unsupported cases
 * must never silently become ordinary domestic sales. NIF checks are local only.
 *
 * AEAT, Validaciones y errores v1.2.2, section 3.1.3.1 (RegistroAlta).
 */
export function prepareVerifactuInvoice(
  invoice: InvoiceInput,
  { businessProfile: profile, taxSetup }: IssuerSettings,
  client: { name: string; taxId: string; country?: string | null; variousClients?: boolean | null },
  today: string,
) {
  if (
    invoice.series !== "normal" ||
    client.variousClients ||
    !invoice.clientId ||
    invoice.clientId === taxSetup.variousClientsId
  )
    return { problem: "invoiceType" } as const;
  if (
    invoice.operationType !== "national" ||
    profile.country !== SPAIN ||
    countryOf({ country: client.country ?? undefined }) !== SPAIN
  )
    return { problem: "operationType" } as const;
  if (
    taxSetup.region !== "peninsula" ||
    taxSetup.vatRegime !== "general" ||
    invoice.cashBasis ||
    invoice.rental ||
    invoice.lines.some((line) => line.surchargeRate)
  )
    return { problem: "regime" } as const;

  const filer = aeatFiler(profile);
  if (!filer || missingIssuerFields(profile).length || !checkSpanishTaxId(profile.taxId).valid)
    return { problem: "issuer" } as const;
  const issuerName = [filer.surnames, filer.name].filter(Boolean).join(" ");
  if (!validText(issuerName, 120)) return { problem: "issuer" } as const;
  const recipientName = client.name.trim();
  if (!validText(recipientName, 120) || !checkSpanishTaxId(client.taxId).valid)
    return { problem: "recipient" } as const;

  const { issuedOn, operationOn } = invoice;
  if (!isSupportedDate(issuedOn) || issuedOn < "2024-10-28" || issuedOn > today)
    return { problem: "issuedOn" } as const;
  const earliest = String(Number(today.slice(0, 4)) - 20) + today.slice(4);
  if (operationOn !== null && (!isSupportedDate(operationOn) || operationOn > issuedOn || operationOn < earliest))
    return { problem: "operationOn" } as const;

  if (invoice.lines.some((line) => !VAT_RATES.some((rate) => rate === line.vatRate)))
    return { problem: "vatRate" } as const;
  if (!verifactuAmounts(invoiceTotals([...invoice.lines]))) return { problem: "amount" } as const;
  const description = invoice.lines
    .map((line) => line.concept.trim())
    .filter(Boolean)
    .join(", ");
  if (!validText(description, 500)) return { problem: "description" } as const;

  return {
    problem: null,
    data: {
      invoiceType: "F1",
      issuer: { name: issuerName, taxId: filerTaxId(profile.taxId) },
      recipient: { name: recipientName, taxId: filerTaxId(client.taxId) },
      issuedOn,
      ...(operationOn && operationOn !== issuedOn && { operationOn }),
      description,
      tax: "01",
      regimeKey: "01",
      qualification: "S1",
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
