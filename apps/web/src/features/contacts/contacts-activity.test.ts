import { expect, it } from "vitest";
import { initialSalesDocuments } from "@/mocks/sales";
import { outstandingOf } from "@/features/sales/sales-model";
import { contactActivity, summarizeActivity } from "./contacts-activity";

it("deducts partial collections from the balance on the client sheet", () => {
  const partial = initialSalesDocuments.find(
    (d) => d.kind === "invoice" && d.status === "pending" && d.payments?.length,
  )!;
  const rows = contactActivity(
    "client",
    partial.clientId,
    { sales: [partial], purchases: [], expenses: [] },
    new Date(2026, 10, 15),
  );
  expect(rows[0]?.settled).toBe(partial.payments![0]!.amount);
  expect(summarizeActivity(rows).outstanding).toBe(outstandingOf(partial));
});
