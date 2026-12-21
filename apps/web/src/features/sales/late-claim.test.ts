import { it, expect, vi } from "vitest";
import { cents, claimRevision, lateInterest, model100, profitAndLoss } from "@cuentalibre/core";
import type { SalesDocument } from "@cuentalibre/contracts";
import { initialSalesDocuments } from "@/mocks/sales";
import { claimIncome, toTaxBooks } from "@/features/taxes/tax-books";
import { incomeTaxBooks, unifiedBooks, vatBooks } from "@/features/transfer/export-data";
import { currentClaim, documentTotals } from "./sales-model";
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

it("freezes an existing assessment after rectification and keeps the agreement separate from cash", () => {
  const invoice = {
    ...initialSalesDocuments.find((d) => d.kind === "invoice")!,
    issuedOn: "2025-12-01",
    dueOn: "2025-12-15",
    payments: [],
    clientType: "business" as const,
  };
  const revision = claimRevision(
    lateInterest({
      ...invoice,
      total: documentTotals(invoice).total,
      singleDeadline: true,
      agreedRate: "10",
      includeRecovery: true,
      today: new Date(2026, 0, 5),
    }),
  )!;
  const claim = {
    agreedRate: "10",
    revisions: [revision],
    entries: [
      {
        id: "1",
        date: "2026-01-05",
        agreedOn: "2025-12-31",
        kind: "collection" as const,
        paymentMethodId: "transfer",
        interest: cents(1),
        recovery: cents(0),
      },
    ],
  };
  const doc = { ...invoice, lateClaim: claim };
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 1, 5));
    expect(currentClaim(doc, claim, false).revisions).toHaveLength(2);
    expect(currentClaim(doc, claim, true)).toBe(claim);
  } finally {
    vi.useRealTimers();
  }
  expect(claimIncome([doc])[0]?.date).toBe("2025-12-31");
  expect(collectPayments({ sales: [doc], purchases: [], expenses: [], manual: [] })[0]?.date).toBe("2026-01-05");
});
