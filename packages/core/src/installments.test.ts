import { describe, expect, it } from "vitest";
import { installmentRules, installmentElectionWindows, type InstallmentFacts } from "./installments";
import { cents, eurosToCents as eur } from "./money";

const reference = {
  turnover: eur(90_000),
  differential: eur(-500),
  paid: eur(600),
  net: eur(32_000),
  state: 11.25,
  regional: 9.75,
};
const rules = (facts: InstallmentFacts) => installmentRules(2027, 1, facts);

describe("direct-estimation installments", () => {
  it("uses the last closed return window and distinguishes unknown from no activity", () => {
    expect(installmentRules(2026, 4, { reference, elected: true, territorialDeduction: true })).toMatchObject({
      rate: 0.2,
      method: "ordinary",
      eligible: false,
    });
    expect(rules({})).toMatchObject({ rate: 0.2, referenceYear: 2025 });
    expect(rules({ noActivity: true })).toMatchObject({ rate: 0.19, eligible: false, covered: false });
    expect(installmentRules(2028, 4).referenceYear).toBe(2026);
  });

  it("applies both strict turnover ceilings to cents", () => {
    expect(rules({ reference: { ...reference, turnover: eur(249999.99) } })).toMatchObject({
      rate: 0.19,
      eligible: true,
    });
    expect(rules({ reference: { ...reference, turnover: eur(250000) } })).toMatchObject({ rate: 0.2, eligible: false });
    const refund = { ...reference, differential: eur(-600) };
    expect(rules({ reference: { ...refund, turnover: eur(84999.99) } }).covered).toBe(true);
    expect(rules({ reference: { ...refund, turnover: eur(85000) } }).covered).toBe(false);
  });

  it("annualizes both thresholds from the start day, including leap day", () => {
    // 183 of 366 days in 2028: double the turnover.
    const july = (turnover: number) =>
      installmentRules(2030, 1, {
        reference: { ...reference, startedOn: "2028-07-02", turnover: eur(turnover), differential: eur(-600) },
      });
    expect(july(42499.99).covered).toBe(true);
    expect(july(42500).covered).toBe(false);
    expect(july(124999.99)).toMatchObject({ rate: 0.19, eligible: true });
    expect(july(125000)).toMatchObject({ rate: 0.2, eligible: false });
  });

  it("compares the absolute negative differential with payments on these activities", () => {
    const refund = (amount: number, paid = 600) =>
      rules({ reference: { ...reference, turnover: eur(50000), differential: eur(amount), paid: eur(paid) } });
    expect(refund(-600)).toMatchObject({ covered: true, method: "exempt" });
    expect(refund(-599.99)).toMatchObject({ covered: false, eligible: true });
    expect(refund(0)).toMatchObject({ covered: false, eligible: false });
    expect(refund(600)).toMatchObject({ covered: false, eligible: false });
    expect(refund(-0.01, 0)).toMatchObject({ covered: true, eligible: false });
  });

  it("keeps the professional test independent and uses each opening period", () => {
    const professional = { income: eur(100), subject: eur(70) };
    expect(rules({ professional }).withheld).toBe(true);
    expect(rules({ professional: { ...professional, subject: eur(69.99) } }).withheld).toBe(false);
    expect(rules({ professional: { income: cents(0), subject: cents(0) } }).withheld).toBe(false);
    const opening = { 1: professional };
    expect(rules({ opening }).method).toBe("exempt");
    expect(installmentRules(2027, 2, { opening }).method).toBe("ordinary");
  });

  it("requires election and both general average rates, then reduces the quarterly amount where applicable", () => {
    // 32,000 × (11.25 + 9.75)% / 4 = 1,680. With the deduction, 1,680 × 40% = 672.
    expect(rules({ reference })).toMatchObject({ method: "ordinary", optional: eur(1680) });
    expect(rules({ reference: { ...reference, state: undefined } }).optional).toBeNull();
    expect(rules({ reference, elected: true, territorialDeduction: true })).toMatchObject({
      method: "automatic",
      optional: eur(672),
      rate: 0.076,
    });
    expect(rules({ reference: { turnover: eur(250000) }, territorialDeduction: true }).rate).toBe(0.08);
  });

  it("collects only positive amounts and stops the option when the requirements lapse", () => {
    const elected = { elected: true, reference };
    expect(rules(elected)).toMatchObject({ method: "automatic", payment: eur(1680) });
    expect(rules({ ...elected, reference: { ...reference, net: eur(-2400) } })).toMatchObject({
      method: "automatic",
      payment: eur(0),
    });
    expect(rules({ ...elected, reference: { ...reference, paid: eur(0) } })).toMatchObject({
      method: "ordinary",
      eligible: false,
    });
    expect(rules({ ...elected, reference: { ...reference, turnover: eur(250000) } })).toMatchObject({
      method: "ordinary",
      eligible: false,
    });
    expect(installmentElectionWindows(2026)).toEqual([{ month: 12, year: 2027, waiver: true }]);
  });

  it("includes the extraordinary March election and the December election or waiver", () => {
    expect(installmentElectionWindows(2025)).toEqual([]);
    expect(installmentElectionWindows(2027)).toEqual([
      { month: 3, year: 2027, waiver: false },
      { month: 12, year: 2028, waiver: true },
    ]);
    expect(installmentElectionWindows(2028)).toEqual([{ month: 12, year: 2029, waiver: true }]);
  });
});
