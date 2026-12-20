import { it, expect } from "vitest";
import { cents, claimRevision, lateInterest, model100, profitAndLoss } from "@cuentalibre/core";
import type { SalesDocument } from "@cuentalibre/contracts";
import { initialSalesDocuments } from "@/mocks/sales";
import { claimIncome, toTaxBooks } from "@/features/taxes/tax-books";
import { incomeTaxBooks, unifiedBooks, vatBooks } from "@/features/transfer/export-data";
import { collectPayments } from "@/features/treasury/treasury-model";

it("keeps a collection in cash flows and accrued costs in the activity books", () => {
  const date = "2026-01-21";
  const invoice = {
    ...initialSalesDocuments.find((d) => d.kind === "invoice")!,
    issuedOn: "2025-12-01",
    dueOn: "2026-01-01",
    payments: [],
    clientType: "business" as const,
  };
  const r = claimRevision(
    lateInterest({
      ...invoice,
      total: cents(12100),
      singleDeadline: true,
      agreedRate: "",
      includeRecovery: true,
      today: new Date(2026, 0, 20),
    }),
  )!;
  const amounts = { date, interest: r.interest, recovery: r.recovery };
  const doc: SalesDocument = {
    ...invoice,
    lateClaim: {
      agreedRate: "",
      revisions: [r],
      entries: [{ ...amounts, id: "1", kind: "collection", paymentMethodId: "transfer" }],
    },
  };
  const docs = [doc];
  expect(claimIncome(docs)).toMatchObject([
    { date, interest: r.interest },
    { date: "2026-01-02", recovery: 4000 },
  ]);
  const books = toTaxBooks(docs, [], []);
  expect(model100(books, 2026, { simplified: false }).boxes["0178"]).toBe(4000);
  expect(profitAndLoss(books, "2026-01-01", "2026-12-31").income).toBe(4000);
  expect(collectPayments({ sales: docs, purchases: [], expenses: [], manual: [] })).toMatchObject([
    { amount: r.interest + 4000 },
  ]);
  expect(vatBooks(docs, [], 2026)[0]!.rows).toHaveLength(0);
  for (const fn of [incomeTaxBooks, unifiedBooks]) {
    const sheet = fn(docs, [], [], 2026)[0]!;
    expect(sheet.rows).toHaveLength(1);
    expect(sheet.rows[0]).toHaveLength(sheet.header.length);
    expect(sheet.rows[0]).toContain(40);
  }
});
