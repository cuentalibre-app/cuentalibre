import type { CalendarEntry } from "./deadlines";
import { isSupportedDate } from "./invoices";
import { cents, sumCents, type Cents } from "./money";

// BOE-A-2026-24701 art. 3.Dos, LIVA arts. 163 novovicies and 163 tricies.
export const FIRST_ANNUAL_VAT_YEAR = 2027;
export const ANNUAL_VAT_LIMIT = cents(8_500_000);

export interface AnnualVatApplicant {
  taxpayer: "individual" | "attributionIndividuals" | "other";
  /** All activities, including operations outside the scope of the regime. */
  turnover: Cents;
  startedOn: string;
  regime: "general" | "simplified" | "group" | "cash";
  monthly: "no" | "refundRegisterOnly" | "other";
  taxCurrentAccount: boolean;
  /** First year the waiver takes effect, including admission to the monthly refund register. */
  waivedFrom?: number;
  /** Cash accounting already elected on entry into force, relinquished with the March option. */
  cashTransition?: boolean;
}

export function annualVatEligibility(year: number, applicant: AnnualVatApplicant) {
  const { startedOn, waivedFrom, turnover, regime, monthly } = applicant;
  const startYear = Number(startedOn.slice(0, 4));
  const newActivity = startYear === year;
  // Compare before rounding the annualised amount (LIVA art. 163 novovicies.Two).
  const start = Date.parse(startedOn);
  const end = Date.UTC(year, 0, 1);
  const fullYear = (end - Date.UTC(year - 1, 0, 1)) / 86_400_000;
  const active = startYear === year - 1 && Number.isFinite(start) ? (end - start) / 86_400_000 : fullYear;
  const overLimit = !newActivity && turnover * fullYear > ANNUAL_VAT_LIMIT * active;
  // BOE-A-2026-24701 art. 3.Cinco (RIVA art. 33.1) and art. 3.Ocho (RIVA transitional provision 7).
  const blocked = waivedFrom !== undefined && year >= waivedFrom && year < waivedFrom + 3;
  const transition = year === FIRST_ANNUAL_VAT_YEAR && regime === "cash" && applicant.cashTransition === true;
  const eligible =
    year >= FIRST_ANNUAL_VAT_YEAR &&
    isSupportedDate(startedOn) &&
    startYear <= year &&
    applicant.taxpayer !== "other" &&
    !overLimit &&
    !blocked &&
    (regime === "general" || transition) &&
    monthly !== "other" &&
    !applicant.taxCurrentAccount;
  return {
    eligible,
    newActivity,
    overLimit,
    annualised: newActivity ? cents(0) : cents((turnover * fullYear) / active),
    leavesMonthlyRegister: eligible && monthly === "refundRegisterOnly",
    rectifyCashInvoices: eligible && transition,
  };
}

// BOE-A-2026-24701 art. 3.Dos, LIVA art. 163 untricies.
export function annualVatOperation(
  domestic: boolean,
  regime: "general" | "usedGoods" | "investmentGold" | "travel" | "other",
  imported: boolean,
) {
  return domestic && !imported && regime !== "other";
}

// BOE-A-2026-24701 art. 3.Cinco and Ocho, RIVA art. 33.1 and transitional provision 7.
export function annualVatOption(year: number, date: string, commencement: boolean) {
  if (year < FIRST_ANNUAL_VAT_YEAR || !isSupportedDate(date)) return false;
  if (year === FIRST_ANNUAL_VAT_YEAR) {
    return date.startsWith("2027-03-") || (commencement && date.startsWith("2027-") && date >= "2027-04-01");
  }
  return date.startsWith(`${year - 1}-12-`) || (commencement && date.startsWith(`${year}-`));
}

/** Invoices to review when exercising the transitional option. Use the operation date, not the issue date. */
export function annualVatCashCorrection(invoice: { operationOn: string | null; issuedOn: string; cashBasis: boolean }) {
  // BOE-A-2026-24701 art. 3.Ocho, RIVA transitional provision 7.2.
  return invoice.cashBasis && (invoice.operationOn ?? invoice.issuedOn) >= "2027-01-01";
}

/** BOE-A-2026-24701 art. 3.Dos, LIVA art. 163 duotricies.Two. Last date for the declared amounts. */
export function annualVatReferenceCutoff(year: number) {
  return new Date(year, 2, 31);
}

/** Prior-year liabilities as declared by the end of Q1. Use every return on entry and the annual one on renewal. */
export function annualVatAdvance(newActivity: boolean, priorLiabilities: Cents[]): Cents {
  // BOE-A-2026-24701 art. 3.Dos, LIVA art. 163 duotricies.Two.
  return newActivity ? cents(0) : cents(Math.max(0, sumCents(priorLiabilities)) / 4);
}

export function annualVatBalance(liability: Cents, paidThisYear: Cents[]): Cents {
  // BOE-A-2026-24701 art. 3.Siete, RIVA art. 61 octodecies.4. Only actual payments reduce the balance.
  return cents(liability - sumCents(paidThisYear));
}

/** BOE-A-2026-24701 art. 3.Seis, RIVA art. 71.3. January still contains Q4 of the preceding year. */
export function annualVatCalendar(year: number, entries: CalendarEntry[]) {
  if (year < FIRST_ANNUAL_VAT_YEAR) return entries;
  return entries.filter((entry) => entry.form !== "303" || entry.year !== year);
}

export function annualVatSchedule(year: number) {
  if (year < FIRST_ANNUAL_VAT_YEAR) return null;
  // BOE-A-2026-24701 art. 3.Siete, RIVA art. 61 octodecies.1–2. Statutory debit dates.
  const advances = [4, 7, 10].map((month) => new Date(year, month - 1, 20));
  // BOE-A-2026-24701 art. 3.Seis, RIVA art. 71.3–4. First 30 calendar days of January.
  return { advances, opensOn: new Date(year + 1, 0, 1), dueOn: new Date(year + 1, 0, 30) };
}
