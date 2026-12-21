import { addDays, isOverdue, isSupportedDate, toIsoDate } from "./invoices";
import { cents, type Cents } from "./money";
import { amountOutstanding } from "./purchases";

export const lateInterestRateTable =
  "https://clientebancario.bde.es/pcb/es/menu-horizontal/podemosayudarte/tiposinteres/guia_textual/tiposinteresreferenciaotrostiposfrecuentes/tabla_tipos_interes_demora_operaciones_comerciales.html";
// Ley 3/2004, art. 4: 30 days from delivery when no payment term was agreed.
export const latePaymentDeadlineLaw = "https://www.boe.es/buscar/act.php?id=BOE-A-2004-21830#a4";
// BOE resolutions by semester; older ones are in the Banco de España table above.
const rateNotices: Partial<Record<string, string>> = {
  "2026-2": "https://www.boe.es/buscar/doc.php?id=BOE-A-2026-14327",
};

// Annual basis points, January and July. Check the BOE each semester.
// Banco de España through June 2026, BOE-A-2026-14327 for July 2026.
const rates: Partial<Record<number, readonly [number, number?]>> = {
  2020: [800, 800],
  2021: [800, 800],
  2022: [800, 800],
  2023: [1050, 1200],
  2024: [1250, 1225],
  2025: [1115, 1015],
  2026: [1015, 1040],
};

/** Legal late payment rate in annual basis points for an ISO date, if known. */
export function legalLateInterestRate(date: string) {
  return rates[Number(date.slice(0, 4))]?.[date.slice(5, 7) < "07" ? 0 : 1];
}

/** The BOE notice that published the legal rate for an ISO date, if known. */
export function legalLateInterestNotice(date: string) {
  return rateNotices[`${date.slice(0, 4)}-${date.slice(5, 7) < "07" ? 1 : 2}`];
}

function agreedRateBps(input: string) {
  if (!input.trim()) return undefined;
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(input.trim())) return null;
  return Math.round(Number(input.replace(",", ".")) * 100) || null;
}

// Use a common denominator for both calendar year lengths. Round half up
// only after summing all accruals, even across a leap year.
const denominator = 10000n * 365n * 366n;
const rounded = (value: bigint) => cents(Number((value + denominator / 2n) / denominator));
function dailyUnits(balance: Cents, bps: number, yearDays: number) {
  return BigInt(balance) * BigInt(bps) * BigInt((365 * 366) / yearDays);
}

function inclusiveDays(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
}

export function lateInterest({
  dueOn,
  issuedOn,
  total,
  payments = [],
  today,
  clientType,
  confirmedBusiness,
  singleDeadline,
  agreedRate,
  includeRecovery,
}: {
  dueOn: string | null;
  issuedOn: string;
  total: Cents;
  payments?: readonly { date: string; amount: Cents }[];
  today: Date;
  clientType?: string;
  confirmedBusiness?: boolean;
  singleDeadline: boolean;
  agreedRate: string;
  includeRecovery: boolean;
}) {
  const business = clientType === "business" || ((!clientType || clientType === "unspecified") && confirmedBusiness);
  if (!business || !singleDeadline) return { error: "eligibility" } as const;
  if (
    !dueOn ||
    !isSupportedDate(dueOn) ||
    !isSupportedDate(issuedOn) ||
    dueOn < issuedOn ||
    !isOverdue(dueOn, false, total, today)
  )
    return { error: "deadline" } as const;
  const asOf = toIsoDate(today);
  const fixed = agreedRateBps(agreedRate);
  if (fixed === null) return { error: "invalidRate" } as const;
  if (total <= 0 || payments.some((p) => !isSupportedDate(p.date) || p.date > asOf || p.amount <= 0))
    return { error: "payments" } as const;

  const collections = [...payments].sort((a, b) => a.date.localeCompare(b.date));
  const balance = amountOutstanding(
    total,
    collections.map((p) => p.amount),
  );
  const segments = [];
  let accrued = 0n;
  let days = 0;
  let principal = total;
  let start = addDays(dueOn, 1);
  // A collection reduces principal from the next day. Group same-day
  // collections implicitly by skipping empty intervals.
  for (const payment of [...collections, { date: asOf, amount: cents(0) }]) {
    while (start <= payment.date && principal > 0) {
      const year = start.slice(0, 4);
      const boundary = year + (fixed === undefined && start.slice(5, 7) < "07" ? "-06-30" : "-12-31");
      const end = boundary < payment.date ? boundary : payment.date;
      const bps = fixed ?? legalLateInterestRate(start);
      if (bps === undefined) return { error: "missingRate", date: start } as const;
      const yearDays = new Date(Date.UTC(Number(year), 1, 29)).getUTCMonth() === 1 ? 366 : 365;
      const count = inclusiveDays(start, end);
      const before = rounded(accrued);
      accrued += dailyUnits(principal, bps, yearDays) * BigInt(count);
      days += count;
      segments.push({ start, end, days: count, yearDays, principal, bps, interest: cents(rounded(accrued) - before) });
      start = addDays(end, 1);
    }
    principal = amountOutstanding(principal, [payment.amount]);
  }
  const interest = rounded(accrued);
  const recovery = cents(days && includeRecovery ? 4000 : 0);
  const last = segments.at(-1);
  const daily = last ? rounded(dailyUnits(balance, last.bps, last.yearDays)) : cents(0);
  return { asOf, days, balance, interest, recovery, daily, estimated: cents(balance + interest + recovery), segments };
}

/** One running claim per operation. Revisions replace the assessed total,
 * never the amounts already collected, waived. */
export function claimBalance(claim: {
  revisions: readonly { interest: Cents; recovery: Cents }[];
  entries: readonly { kind: "collection" | "waiver"; interest: Cents; recovery: Cents }[];
}) {
  const latest = claim.revisions.at(-1)!;
  let interest = latest.interest,
    recovery = latest.recovery;
  let waived = 0;
  for (const e of claim.entries) {
    interest = cents(interest - e.interest);
    recovery = cents(recovery - e.recovery);
    if (e.kind === "waiver") waived += e.interest + e.recovery;
  }
  const total = cents(interest + recovery);
  return {
    interest,
    recovery,
    total,
    status: total ? "partial" : waived ? "waived" : "paid",
  } as const;
}

// Ley 3/2004 art. 8: one fixed entitlement from the first overdue day.
// Accrual basis for confirmed, undisputed operations. A later waiver is
// not an automatic deductible expense. Interest is a separate general gain.
export function lateIncome(claim?: {
  revisions: readonly { recovery: Cents; segments: readonly { start: string }[] }[];
  entries: readonly { id: string; kind: "collection" | "waiver"; date: string; agreedOn?: string; interest: Cents }[];
}) {
  if (!claim?.entries.length) return [];
  const first = claim.revisions[0]!;
  const rows = claim.entries
    .filter((e) => e.kind === "collection" && e.interest > 0)
    .map((e) => ({
      id: e.id,
      date: e.agreedOn ?? e.date,
      interest: e.interest,
      recovery: cents(0),
    }));
  if (first.recovery)
    rows.push({ id: "recovery", date: first.segments[0]!.start, interest: cents(0), recovery: first.recovery });
  return rows;
}

/** Recalculate to the settlement date, ignoring principal payments after that day. */
export function assessmentAt(
  input: Parameters<typeof lateInterest>[0],
  frozen?: NonNullable<ReturnType<typeof claimRevision>>,
) {
  const asOf = toIsoDate(input.today);
  if (frozen && asOf >= frozen.asOf) return frozen;
  const revision = claimRevision(lateInterest({ ...input, payments: input.payments?.filter((p) => p.date <= asOf) }));
  return frozen && revision && revision.interest > frozen.interest ? frozen : revision;
}

export function claimRevision(result: ReturnType<typeof lateInterest>) {
  if (result.error || !result.days || !(result.interest || result.recovery)) return null;
  const { asOf, interest, recovery, segments, balance } = result;
  return { asOf, interest, recovery, segments, balance };
}

/** A correction must not leave more charges assessed than the principal accrued. */
export function supportsAssessment(
  invoice: Pick<Parameters<typeof lateInterest>[0], "payments" | "total" | "issuedOn" | "dueOn" | "clientType">,
  claim: {
    agreedRate: string;
    revisions: readonly { asOf: string; interest: Cents; recovery: Cents }[];
    entries: readonly { date: string; interest: Cents }[];
  },
) {
  const latest = claim.revisions.at(-1)!;
  const limit = assessmentAt({
    ...invoice,
    today: new Date(latest.asOf + "T12:00:00"),
    confirmedBusiness: true,
    singleDeadline: true,
    agreedRate: claim.agreedRate,
    includeRecovery: !!latest.recovery,
  });
  if (!limit || limit.interest < latest.interest || limit.recovery < latest.recovery) return false;

  // Entries are chronological. Walk the recalculated segments once, retaining
  // fractional cents across boundaries just as in lateInterest.
  let settled = 0;
  let accrued = 0n;
  let index = 0;
  for (const entry of claim.entries) {
    settled += entry.interest;
    while (index < limit.segments.length && limit.segments[index]!.end < entry.date) {
      const segment = limit.segments[index++]!;
      accrued += dailyUnits(segment.principal, segment.bps, segment.yearDays) * BigInt(segment.days);
    }
    const current = limit.segments[index];
    if (settled > latest.interest) return false;
    if (!current) continue;
    const days = inclusiveDays(current.start, entry.date);
    const partial = dailyUnits(current.principal, current.bps, current.yearDays) * BigInt(days);
    if (settled > rounded(accrued + partial)) return false;
  }
  return true;
}
