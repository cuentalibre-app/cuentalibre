import { obligation } from "./deadlines";
import { cents, type Cents } from "./money";
import type { Quarter } from "./period";
import { IRPF_INSTALLMENT_RATE } from "./taxes";

// BOE-A-2026-24701 arts. 2.1, 2.4 and 2.5, effective for installments from January 2027.
export const INSTALLMENT_REFORM_YEAR = 2027;

/** BOE-A-2026-24701 arts. 2.4 and 2.5: use the filing deadline, even for an early filer. */
export function installmentReferenceYear(year: number): number {
  const first = obligation("130", year, 1).opensOn;
  return obligation("100", year - 1, null).dueOn < first ? year - 1 : year - 2;
}

/** BOE-A-2026-24701 arts. 2.5 (RIRPF 110.5) and 2.6 (DT 22). Months are one-based. */
export function installmentElectionWindows(calendarYear: number) {
  const windows: { month: number; year: number; waiver: boolean }[] = [];
  if (calendarYear === INSTALLMENT_REFORM_YEAR) windows.push({ month: 3, year: calendarYear, waiver: false });
  if (calendarYear + 1 >= INSTALLMENT_REFORM_YEAR) windows.push({ month: 12, year: calendarYear + 1, waiver: true });
  return windows;
}

export interface InstallmentFacts {
  /** Only the qualifying direct-estimation activities in the reference period. */
  reference?: {
    turnover: Cents;
    startedOn?: string;
    differential?: Cents;
    paid?: Cents;
    net?: Cents;
    /** General average rates in percentage points, LIRPF arts. 63.2 and 74.2. */
    state?: number;
    regional?: number;
  };
  noActivity?: boolean;
  /** Professional income subject to withholding or payment on account, not the tax withheld. */
  professional?: { income: Cents; subject: Cents };
  /** In the opening year, use the payment period (BOE-A-2007-6820 art. 109.5). */
  opening?: Partial<Record<Quarter, { income: Cents; subject: Cents }>>;
  territorialDeduction?: boolean;
  /** Already elected by census declaration, including a valid renewal. */
  elected?: boolean;
}

export interface IncomeTaxOptions {
  simplified: boolean;
  installments?: Record<number, InstallmentFacts>;
}

/** Compare without rounding the annualized turnover. The start day counts as active. */
function below(turnover: Cents, year: number, start: string | undefined, limit: number) {
  if (turnover < 0) return false;
  if (!start) return turnover < limit;
  const first = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const day = Date.parse(start);
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== start) return false;
  return day >= first && day < end && turnover * (end - first) < limit * (end - day);
}

/** One direct-estimation activity outside agriculture, livestock, forestry and fishing.
 * For multiple qualifying activities the reference figures must cover their aggregate.
 */
export function installmentRules(year: number, quarter: Quarter, facts: InstallmentFacts = {}) {
  const active = year >= INSTALLMENT_REFORM_YEAR;
  const ref = active && !facts.noActivity ? facts.reference : undefined;
  const referenceYear = installmentReferenceYear(year);
  // BOE-A-2026-24701 art. 2.1 (LIRPF 101.11.a): below €250,000 or no activity.
  const reduced =
    active && (facts.noActivity || (!!ref && below(ref.turnover, referenceYear, ref.startedOn, 25_000_000)));
  const baseRate = reduced ? 0.19 : IRPF_INSTALLMENT_RATE;
  // BOE-A-2026-24701 arts. 2.1 and 2.5: art. 68.4 reduces both methods by 60%.
  const factor = active && facts.territorialDeduction ? 0.4 : 1;
  const rate = Number((baseRate * factor).toPrecision(12));
  const differential = ref?.differential ?? 0;
  // BOE-A-2026-24701 art. 2.4 (RIRPF 109.2): strictly below €85,000, inclusive coverage.
  const covered = !!(
    ref &&
    differential < 0 &&
    ref.paid !== undefined &&
    ref.paid >= 0 &&
    -differential >= ref.paid &&
    below(ref.turnover, referenceYear, ref.startedOn, 8_500_000)
  );
  // BOE-A-2007-6820 arts. 109.2 and 109.5: at least 70% of professional income.
  const professional = facts.opening ? facts.opening[quarter] : facts.professional;
  const withheld =
    !!professional &&
    professional.income > 0 &&
    professional.subject <= professional.income &&
    professional.subject * 10 >= professional.income * 7;

  // BOE-A-2026-24701 art. 2.5 (RIRPF 110.5): one quarter of prior net at both average rates.
  const eligible = reduced && differential < 0 && (ref?.paid ?? 0) > 0;
  const optional =
    eligible &&
    ref?.net !== undefined &&
    ref.state !== undefined &&
    ref.regional !== undefined &&
    ref.state >= 0 &&
    ref.regional >= 0
      ? cents(Math.max(0, Number(((ref.net * (ref.state + ref.regional) * factor) / 400).toPrecision(15))))
      : null;
  const exempt = covered || withheld;
  const automatic = !!facts.elected && optional !== null;
  const method = automatic ? "automatic" : exempt ? "exempt" : "ordinary";
  const payment = automatic ? optional : cents(0);
  return { rate, covered, withheld, eligible, optional, method, referenceYear, payment };
}
