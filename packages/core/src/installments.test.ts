import { describe, expect, it } from "vitest";
import { fiscalCalendar, calendarStatus, upcomingDeadlines } from "./deadlines";
import { installmentRate, installmentReferenceYear } from "./installments";
import { eurosToCents as eur } from "./money";
import { asksHighTurnover, hasHighTurnover, incomeTaxYear, type TaxBooks } from "./tax-returns";

const sale = (date: string, base: number): TaxBooks["sales"][number] => ({
  id: date,
  date,
  operation: "national",
  rectifying: false,
  vatBreakdown: [{ rate: 0.21, base: eur(base), vat: eur(base * 0.21) }],
  withholding: eur(0),
  rental: false,
  account: "705",
});
const books = (...sales: TaxBooks["sales"]): TaxBooks => ({ sales, purchases: [], expenses: [] });

describe("installments from 2027", () => {
  it("lowers the rate to 19 % from 2027, below the turnover limit", () => {
    expect(installmentRate(2026, false)).toBe(0.2);
    expect(installmentRate(2027, false)).toBe(0.19);
    expect(installmentRate(2027, true)).toBe(0.2);
    expect(installmentReferenceYear(2027)).toBe(2025);
  });

  it("takes the turnover from the books of two years before, unless it is set", () => {
    expect(hasHighTurnover(books(sale("2025-05-01", 249_999.99)), 2027)).toBe(false);
    expect(hasHighTurnover(books(sale("2025-05-01", 250_000)), 2027)).toBe(true);
    expect(hasHighTurnover(books(sale("2026-05-01", 300_000)), 2027)).toBe(false);
    const setup = { method: "filed", amount: eur(0), highTurnover: false } as const;
    expect(hasHighTurnover(books(sale("2025-05-01", 250_000)), 2027, setup)).toBe(false);
  });

  it("asks for the turnover only when the books can't settle it", () => {
    expect(asksHighTurnover(books(), 2027)).toBe(true);
    expect(asksHighTurnover(books(sale("2025-03-31", 10_000)), 2027)).toBe(false);
    expect(asksHighTurnover(books(sale("2024-11-01", 10_000)), 2027)).toBe(false);
    // Started late that year, or started using the app then
    expect(asksHighTurnover(books(sale("2025-04-01", 10_000)), 2027)).toBe(true);
    expect(asksHighTurnover(books(sale("2025-02-01", 250_000)), 2027)).toBe(true);
    const setup = { method: "filed", amount: eur(0), highTurnover: false } as const;
    expect(asksHighTurnover(books(sale("2025-02-01", 10_000)), 2027, setup)).toBe(true);
  });

  it("carries the rate through the boxes and the yearly return", () => {
    const b = books(sale("2027-02-01", 10_000), sale("2027-05-01", 10_000));
    const { quarters, annual } = incomeTaxYear(b, 2027, { simplified: false });
    expect(quarters[1]!.boxes).toMatchObject({ "04": eur(3_800), "05": eur(1_900), "19": eur(1_900) });
    expect(annual.boxes["0604"]).toBe(eur(3_800));
  });

  it("files nothing when exempt and counts the debits when automatic", () => {
    const b = books(sale("2027-02-01", 10_000));
    const year = (method: "exempt" | "automatic", y = 2027) =>
      incomeTaxYear(b, y, { simplified: false, installments: { [y]: { method, amount: eur(420) } } });
    expect(year("exempt").quarters.map((q) => q.result)).toEqual([0, 0, 0, 0]);
    expect(year("exempt").annual.boxes["0604"]).toBe(0);
    expect(year("automatic").quarters[0]).toMatchObject({ method: "automatic", result: eur(420), boxes: {} });
    expect(year("automatic").annual.boxes["0604"]).toBe(eur(1_680));
    // Years before the reform always file it
    expect(year("exempt", 2026).quarters[0]!.method).toBe("filed");
  });

  it("offers the automatic payment in March 2027 and every December", () => {
    const windows = (year: number) =>
      fiscalCalendar(year)
        .filter((e) => e.form === "036")
        .map((e) => [e.year, e.opensOn.getMonth(), e.dueOn.getMonth(), e.dueOn.getDate()]);
    expect(windows(2026)).toEqual([]);
    expect(windows(2027)).toEqual([
      [2027, 2, 2, 31],
      [2028, 11, 11, 31],
    ]);
    expect(windows(2028)).toEqual([[2029, 11, 11, 31]]);
    const december = fiscalCalendar(2027).filter((e) => e.form === "036")[1]!;
    expect(calendarStatus(december, new Date(2027, 10, 30))).toBe("upcoming");
    expect(calendarStatus(december, new Date(2027, 11, 31))).toBe("open");
    expect(calendarStatus(december, new Date(2028, 0, 1))).toBe("closed");
  });

  it("drops the deadlines of an exempt year only", () => {
    const list = upcomingDeadlines(new Date(2027, 0, 10), 100, { installments: (year) => year !== 2027 });
    expect([...new Set(list.filter((d) => d.kind === "irpf-130").map((d) => d.year))]).toEqual([2026, 2028]);
  });
});
