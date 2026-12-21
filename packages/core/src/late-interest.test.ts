import { describe, expect, it } from "vitest";
import { cents } from "./money";
import {
  assessmentAt,
  supportsAssessment,
  lateIncome,
  claimBalance,
  claimRevision,
  lateInterest,
  legalLateInterestRate,
  legalLateInterestNotice,
} from "./late-interest";

const invoice = {
  issuedOn: "2026-07-01",
  dueOn: "2026-07-15",
  total: cents(250000),
  today: new Date(2026, 7, 29),
  clientType: "business",
  singleDeadline: true,
  agreedRate: "",
  includeRecovery: true,
};
const payment = (date: string, amount: number) => ({ date, amount: cents(amount) });

describe("lateInterest", () => {
  it("caps a frozen claim without requiring later rates and still respects earlier dates", () => {
    const frozen = assessmentAt(invoice)!;
    const later = { ...invoice, today: new Date(2099, 0, 1) };
    expect(assessmentAt(later)).toBeNull();
    expect(assessmentAt(later, frozen)).toBe(frozen);
    expect(assessmentAt({ ...invoice, today: new Date(2026, 6, 16) }, frozen)?.interest).toBe(71);
  });

  it("checks cumulative settlements across rate boundaries without rounding each segment independently", () => {
    const input = { ...invoice, issuedOn: "2026-06-01", dueOn: "2026-06-28" };
    const revision = assessmentAt(input)!;
    const first = assessmentAt({ ...input, today: new Date(2026, 5, 30) })!;
    const second = assessmentAt({ ...input, today: new Date(2026, 6, 3) })!;
    const valid = (extra: number) =>
      supportsAssessment(input, {
        agreedRate: "",
        revisions: [revision],
        entries: [
          { date: first.asOf, interest: first.interest },
          { date: second.asOf, interest: cents(second.interest - first.interest + extra) },
        ],
      });
    expect(valid(0)).toBe(true);
    expect(valid(1)).toBe(false);
  });

  it("ignores later principal receipts when settling on a past date", () => {
    expect(assessmentAt({ ...invoice, payments: [payment("2026-08-30", 250000)] })).toEqual(
      claimRevision(lateInterest(invoice)),
    );
  });
  it("starts after the deadline and matches the 45-day example", () => {
    expect(lateInterest({ ...invoice, today: new Date(2026, 6, 15) })).toMatchObject({ error: "deadline" });
    expect(lateInterest({ ...invoice, today: new Date(2026, 6, 16) })).toMatchObject({ days: 1, interest: 71 });
    expect(lateInterest(invoice)).toMatchObject({
      days: 45,
      interest: 3205,
      recovery: 4000,
      estimated: 257205,
      daily: 71,
    });
  });
  it("splits by semester and dated receipts, stopping at settlement", () => {
    const result = lateInterest({
      ...invoice,
      issuedOn: "2026-06-01",
      dueOn: "2026-06-28",
      payments: [
        payment("2026-07-03", 100000),
        payment("2026-06-29", 45000),
        payment("2026-06-28", 5000),
        payment("2026-06-29", 100000),
      ],
    });
    expect(result).toMatchObject({
      days: 5,
      balance: 0,
      daily: 0,
      recovery: 4000,
      interest: 181,
      segments: [
        { start: "2026-06-29", days: 1, bps: 1015, principal: 245000 },
        { start: "2026-06-30", days: 1, bps: 1015, principal: 100000 },
        { start: "2026-07-01", end: "2026-07-03", days: 3, bps: 1040, principal: 100000 },
      ],
    });
  });
  it("uses calendar years and rounds only the sum", () => {
    expect(
      lateInterest({
        ...invoice,
        issuedOn: "2023-12-01",
        dueOn: "2023-12-30",
        today: new Date(2024, 1, 29),
        agreedRate: "3,66",
        total: cents(10000),
        includeRecovery: false,
      }),
    ).toMatchObject({ interest: 61, recovery: 0, segments: [{ yearDays: 365 }, { yearDays: 366, days: 60 }] });
    expect(
      lateInterest({
        ...invoice,
        total: cents(1000),
        today: new Date(2026, 6, 17),
        payments: [payment("2026-07-16", 1)],
      }),
    ).toMatchObject({ interest: 1 });
  });
  it("never extrapolates or silently replaces a malformed agreed rate", () => {
    const later = { ...invoice, today: new Date(2027, 0, 1) };
    expect(lateInterest(later)).toMatchObject({ error: "missingRate", date: "2027-01-01" });
    expect(lateInterest({ ...later, agreedRate: "5.25" })).toMatchObject({ segments: [{ bps: 525 }, { bps: 525 }] });
    expect(lateInterest({ ...invoice, agreedRate: "0,123" })).toMatchObject({ error: "invalidRate" });
  });
  it("rejects uncertain dates and instalments", () => {
    for (const dueOn of [null, "2026-02-30", "2026-06-30"])
      expect(lateInterest({ ...invoice, dueOn })).toMatchObject({ error: "deadline" });
    expect(lateInterest({ ...invoice, singleDeadline: false })).toMatchObject({ error: "eligibility" });
    expect(lateInterest({ ...invoice, payments: [payment("2026-09-01", 1)] })).toMatchObject({ error: "payments" });
  });
  it("uses the frozen transaction, allowing confirmation only for unknowns", () => {
    for (const clientType of ["consumer", "publicAdministration"])
      expect(lateInterest({ ...invoice, clientType, confirmedBusiness: true })).toMatchObject({ error: "eligibility" });
    const legacy = { ...invoice, clientType: undefined };
    expect(lateInterest(legacy)).toMatchObject({ error: "eligibility" });
    expect(lateInterest({ ...legacy, confirmedBusiness: true })).toMatchObject({ interest: 3205 });
    expect(lateInterest(legacy)).toMatchObject({ error: "eligibility" });
  });

  it("gives the legal rate of each semester", () => {
    expect(legalLateInterestRate("2026-06-30")).toBe(1015);
    expect(legalLateInterestRate("2026-07-01")).toBe(1040);
    expect(legalLateInterestRate("2027-01-01")).toBeUndefined();
    expect(legalLateInterestNotice("2026-07-01")).toContain("BOE-A-2026-14327");
    expect(legalLateInterestNotice("2026-06-30")).toBeUndefined();
  });
});

it("keeps settlements across revisions", () => {
  const revisions = [
    claimRevision(lateInterest(invoice))!,
    claimRevision(lateInterest({ ...invoice, today: new Date(2026, 7, 30) }))!,
  ];
  const entries = [
    { kind: "collection", interest: cents(3205), recovery: cents(0) },
    { kind: "waiver", interest: cents(0), recovery: cents(4000) },
  ] as const;
  expect(claimBalance({ revisions, entries })).toMatchObject({
    total: 72,
    interest: 72,
    recovery: 0,
    status: "partial",
  });
  expect(claimBalance({ revisions: revisions.slice(0, 1), entries })).toMatchObject({ total: 0, status: "waived" });
});

it("books the recovery once at default and interest at agreement or settlement", () => {
  const revisions = [{ recovery: cents(4000), segments: [{ start: "2025-12-31" }] }];
  const entry = { id: "a", date: "2026-02-01", kind: "collection", interest: cents(200) } as const;
  const waiver = { ...entry, id: "w", kind: "waiver" } as const;
  const recovery = { id: "recovery", date: "2025-12-31", interest: 0, recovery: 4000 };
  expect(lateIncome({ revisions, entries: [] })).toEqual([]);
  expect(lateIncome({ revisions, entries: [waiver] })).toEqual([recovery]);
  expect(lateIncome({ revisions, entries: [entry, { ...entry, id: "b", agreedOn: "2025-12-31" }, waiver] })).toEqual([
    { id: "a", date: entry.date, interest: 200, recovery: 0 },
    { id: "b", date: "2025-12-31", interest: 200, recovery: 0 },
    recovery,
  ]);
  expect(lateIncome({ revisions: [{ ...revisions[0]!, recovery: cents(0) }], entries: [waiver] })).toEqual([]);
});
