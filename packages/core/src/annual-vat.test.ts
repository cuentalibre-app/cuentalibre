import { fiscalCalendar } from "./deadlines";
import { describe, expect, it } from "vitest";
import {
  annualVatCalendar,
  annualVatAdvance,
  annualVatBalance,
  annualVatCashCorrection,
  annualVatEligibility,
  annualVatOperation,
  annualVatOption,
  annualVatReferenceCutoff,
  annualVatSchedule,
  type AnnualVatApplicant,
} from "./annual-vat";
import { cents } from "./money";

const applicant: AnnualVatApplicant = {
  taxpayer: "individual",
  turnover: cents(8_500_000),
  startedOn: "2025-01-01",
  regime: "general",
  monthly: "no",
  taxCurrentAccount: false,
};
const check = (options: Partial<AnnualVatApplicant>, year = 2027) =>
  annualVatEligibility(year, { ...applicant, ...options });

describe("annual VAT, BOE-A-2026-24701 art. 3", () => {
  it("includes the exact limit and annualises the first calendar year before comparing", () => {
    expect(check({}, 2026).eligible).toBe(false);
    expect(check({ turnover: cents(8_499_999) }).eligible).toBe(true);
    expect(check({}).eligible).toBe(true);
    expect(check({ turnover: cents(8_500_001) }).eligible).toBe(false);
    // Leap year 2028: 1 July to 31 December = 184 days. 85,000 × 184 / 366 = 42,732.2404...
    expect(check({ startedOn: "2028-07-01", turnover: cents(4_273_224) }, 2029).eligible).toBe(true);
    expect(check({ startedOn: "2028-07-01", turnover: cents(4_273_225) }, 2029).eligible).toBe(false);
    expect(check({ startedOn: "2027-01-01" }).newActivity).toBe(true);
    expect(check({ startedOn: "2028-01-01" }).eligible).toBe(false);
  });

  it("checks incompatible elections, the sole monthly exception and three full waiver years", () => {
    expect(check({ taxpayer: "attributionIndividuals" }).eligible).toBe(true);
    expect(check({ taxpayer: "other" }).eligible).toBe(false);
    for (const regime of ["simplified", "group", "cash"] as const) expect(check({ regime }).eligible).toBe(false);
    expect(check({ monthly: "other" }).eligible).toBe(false);
    expect(check({ monthly: "refundRegisterOnly" }).leavesMonthlyRegister).toBe(true);
    expect(check({ taxCurrentAccount: true }).eligible).toBe(false);
    for (const year of [2028, 2029, 2030]) expect(check({ waivedFrom: 2028 }, year).eligible).toBe(false);
    expect(check({ waivedFrom: 2028 }, 2031).eligible).toBe(true);
  });

  it("covers domestic operations, with three exceptions to the special-regime exclusion", () => {
    for (const regime of ["general", "usedGoods", "investmentGold", "travel"] as const)
      expect(annualVatOperation(true, regime, false)).toBe(true);
    expect(annualVatOperation(true, "other", false)).toBe(false);
    expect(annualVatOperation(false, "general", false)).toBe(false);
    expect(annualVatOperation(true, "general", true)).toBe(false);
  });

  it("uses March in 2027 and December or the commencement declaration thereafter", () => {
    expect(annualVatOption(2027, "2026-12-31", false)).toBe(false);
    expect(annualVatOption(2027, "2027-02-28", true)).toBe(false);
    expect(annualVatOption(2027, "2027-03-01", false)).toBe(true);
    expect(annualVatOption(2027, "2027-03-31", false)).toBe(true);
    expect(annualVatOption(2027, "2027-04-01", false)).toBe(false);
    expect(annualVatOption(2027, "2027-04-01", true)).toBe(true);
    expect(annualVatOption(2028, "2027-11-30", false)).toBe(false);
    expect(annualVatOption(2028, "2027-12-01", false)).toBe(true);
    expect(annualVatOption(2028, "2027-12-31", false)).toBe(true);
    expect(annualVatOption(2028, "2028-01-01", false)).toBe(false);
    expect(annualVatOption(2028, "2028-01-01", true)).toBe(true);
  });

  it("reviews cash invoices by operation date when switching in March", () => {
    const cash = { regime: "cash", cashTransition: true } as const;
    expect(check(cash).rectifyCashInvoices).toBe(true);
    expect(check(cash, 2028).eligible).toBe(false);
    const invoice = { issuedOn: "2027-01-10", operationOn: null, cashBasis: true };
    expect(annualVatCashCorrection({ ...invoice, operationOn: "2026-12-31" })).toBe(false);
    expect(annualVatCashCorrection({ ...invoice, operationOn: "2027-01-01" })).toBe(true);
    expect(annualVatCashCorrection(invoice)).toBe(true);
    expect(annualVatCashCorrection({ ...invoice, cashBasis: false })).toBe(false);
  });

  it("uses declared liabilities at the Q1 cutoff and credits only payments actually made", () => {
    // 800 - 300 + 500 + 200 = 1200. Each advance is 300. Only two were paid.
    expect(annualVatAdvance(false, [80000, -30000, 50000, 20000].map(cents))).toBe(30000);
    expect(annualVatAdvance(false, [cents(80000)])).toBe(20000);
    expect(annualVatAdvance(true, [cents(80000)])).toBe(0);
    for (const base of [-1, 0, 1, 2, 4]) expect(annualVatAdvance(false, [cents(base)])).toBe(base >= 2 ? 1 : 0);
    expect(annualVatBalance(cents(50000), [cents(30000), cents(30000)])).toBe(-10000);
    expect(annualVatBalance(cents(80000), [])).toBe(80000);
  });

  it("shows statutory debit dates and the January window, including weekends", () => {
    expect(annualVatReferenceCutoff(2027)).toEqual(new Date(2027, 2, 31));
    const entries = annualVatCalendar(2027, fiscalCalendar(2027));
    expect(entries.filter((entry) => entry.form === "303").map((entry) => [entry.year, entry.quarter])).toEqual([
      [2026, 4],
    ]);
    expect(entries.filter((entry) => entry.form === "130")).toHaveLength(4);
    expect(annualVatSchedule(2026)).toBeNull();
    expect(annualVatSchedule(2027)).toEqual({
      advances: [new Date(2027, 3, 20), new Date(2027, 6, 20), new Date(2027, 9, 20)],
      opensOn: new Date(2028, 0, 1),
      dueOn: new Date(2028, 0, 30),
    });
  });
});
