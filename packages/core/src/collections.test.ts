import { it, expect } from "vitest";
import { collectionSummary } from "./collections";
import { cents } from "./money";

const invoice = {
  paid: false,
  supported: true,
  issuedOn: "2026-07-01",
  dueOn: "2026-07-31",
  total: cents(250000),
  clientType: "business",
};
const today = new Date(2026, 8, 14);
it("separates overdue balances from eligible estimates and counts each fee once", () => {
  const result = collectionSummary(
    [
      invoice,
      { ...invoice, dueOn: null },
      { ...invoice, dueOn: "2026-09-14" },
      ...["consumer", "unspecified", "publicAdministration"].map((clientType) => ({ ...invoice, clientType })),
      { ...invoice, supported: false, payments: [{ date: "2026-08-01", amount: cents(50000) }] },
    ],
    today,
  );
  expect(result).toMatchObject({
    pending: 7,
    principal: 1200000,
    estimatedCount: 1,
    interest: 3205,
    recovery: 4000,
    average: null,
  });
  expect(result.overdue).toHaveLength(5);
});
it("averages final delays including on-time settlements and keeps each dated collection", () => {
  const paid = { ...invoice, paid: true };
  const result = collectionSummary(
    [
      {
        ...paid,
        payments: [
          { date: "2026-08-10", amount: cents(200000) },
          { date: "2026-08-02", amount: cents(50000) },
        ],
      },
      { ...paid, payments: [{ date: "2026-07-10", amount: invoice.total }] },
      paid,
    ],
    today,
  );
  expect(result.average).toBe(5);
  expect(result.history.map((row) => row.date)).toEqual(["2026-08-10", "2026-08-02", "2026-07-10"]);
  expect(result.pending).toBe(0);
});
