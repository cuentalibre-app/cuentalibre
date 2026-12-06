import type { Attachment, Contact, ExtractedPurchase, PurchaseExtraction } from "@cuentalibre/contracts";
import { cents } from "@cuentalibre/core";
import { describe, expect, it } from "vitest";
import { planBatch, problemField, type BulkContext, type BulkItem } from "./bulk-reading-model";

const draft = (fields: Partial<ExtractedPurchase> = {}): ExtractedPurchase => ({
  kind: "invoice",
  supplier: { name: "Brisa Telecom SL", taxId: "B12345674", address: "", postalCode: "", city: "", country: "España" },
  number: "F-118",
  issuedOn: "2026-10-07",
  dueOn: null,
  concept: "Fibra y móvil",
  currency: "EUR",
  vatBreakdown: [{ rate: 0.21, base: cents(10000), vat: cents(2100), surchargeRate: 0, surcharge: cents(0) }],
  withholding: null,
  total: cents(12100),
  expenseType: "628",
  ...fields,
});

const ticket = (fields: Partial<ExtractedPurchase> = {}) =>
  draft({
    kind: "ticket",
    supplier: { name: "Café Central", taxId: "", address: "", postalCode: "", city: "", country: "" },
    number: "",
    concept: "Comida con cliente",
    vatBreakdown: [],
    total: cents(2350),
    expenseType: null,
    ...fields,
  });

let file = 0;
const item = (d: ExtractedPurchase, extra: Partial<PurchaseExtraction> = {}): BulkItem => ({
  attachment: { id: `file-${++file}`, name: `doc-${file}.pdf`, size: 1000, type: "application/pdf" } as Attachment,
  extraction: { draft: d, supplierId: null, issues: [], source: "pdf", ...extra },
});

const brisa = { id: "sup-1", taxId: "B12345674", name: "Brisa Telecom SL", country: "España" } as Contact;

const ctx = (fields: Partial<BulkContext> = {}): BulkContext => {
  let n = 0;
  return {
    purchases: [],
    expenses: [],
    suppliers: [brisa],
    lockedQuarterOf: () => null,
    paymentMethodId: "pm-1",
    makeId: () => `id-${++n}`,
    ...fields,
  };
};

describe("received invoices in bulk", () => {
  it("makes the invoice the form would save for a known supplier", () => {
    const [plan] = planBatch("invoice", [item(draft(), { supplierId: "sup-1" })], ctx());
    expect(plan!.ready).toBe(true);
    expect(plan!.invoice).toMatchObject({
      supplierId: "sup-1",
      number: "F-118",
      issuedOn: "2026-10-07",
      bookedOn: "2026-10-07",
      expenseType: "628",
      withholding: "none",
      operationType: "national",
      payments: [],
    });
    expect(plan!.invoice!.lines).toHaveLength(1);
    expect(plan!.newSupplier).toBeUndefined();
  });

  it("creates a new supplier once for its invoices in the batch", () => {
    const other = { ...draft().supplier, name: "Nube SL", taxId: "B87654321" };
    const plans = planBatch(
      "invoice",
      [item(draft({ supplier: other })), item(draft({ supplier: other, number: "F-119" }))],
      ctx(),
    );
    expect(plans.map((p) => p.ready)).toEqual([true, true]);
    expect(plans[0]!.newSupplier?.name).toBe("Nube SL");
    expect(plans[1]!.newSupplier).toBeUndefined();
    expect(plans[1]!.invoice!.supplierId).toBe(plans[0]!.newSupplier!.id);
  });

  it("flags a repeated invoice, already registered or earlier in the batch", () => {
    const plans = planBatch("invoice", [item(draft()), item(draft())], ctx());
    expect(plans[0]!.ready).toBe(true);
    expect(plans[1]).toEqual({ ready: false, problem: { code: "duplicate" } });
  });

  it("sends what the checks flag to the form, with their reason", () => {
    const [plan] = planBatch(
      "invoice",
      [item(draft(), { issues: [{ field: "vatBreakdown.0.vat", code: "mismatch" }] })],
      ctx(),
    );
    expect(plan).toEqual({ ready: false, problem: { code: "flag", message: "El IVA leído no cuadra con la base." } });
  });

  it("leaves receipts, other currencies, closed quarters and foreign suppliers to the form", () => {
    const plan = (d: ExtractedPurchase, c = ctx()) => planBatch("invoice", [item(d)], c)[0];
    expect(plan(ticket())).toMatchObject({ problem: { code: "otherKind" } });
    expect(plan(draft({ currency: "USD" }))).toMatchObject({ problem: { code: "currency", currency: "USD" } });
    const closed = ctx({ lockedQuarterOf: () => ({ year: 2026, quarter: 4 }) });
    expect(plan(draft(), closed)).toMatchObject({ problem: { code: "locked" } });
    const french = { ...draft().supplier, name: "Nuage SARL", taxId: "FR40303265045", country: "Francia" };
    expect(plan(draft({ supplier: french }))).toMatchObject({ problem: { code: "foreign" } });
    // Its country left blank, the VAT number's prefix still gives it away
    expect(plan(draft({ supplier: { ...french, country: "" } }))).toMatchObject({ problem: { code: "foreign" } });
  });

  it("asks for what the form requires: a number and a described concept", () => {
    const plan = (d: ExtractedPurchase) => planBatch("invoice", [item(d)], ctx())[0];
    expect(plan(draft({ number: "" }))).toEqual({ ready: false, problem: { code: "number" } });
    expect(plan(draft({ concept: " " }))).toEqual({ ready: false, problem: { code: "concept" } });
  });

  it("leaves a total that doesn't match its breakdown to the form, past a cent per concept", () => {
    const plan = (total: number) => planBatch("invoice", [item(draft({ total: cents(total) }))], ctx())[0];
    expect(plan(12000)).toEqual({ ready: false, problem: { code: "total" } });
    expect(plan(12101)!.ready).toBe(true);
  });
});

describe("expenses in bulk", () => {
  it("makes a paid expense with a one-off payee", () => {
    const [plan] = planBatch("expense", [item(ticket())], ctx());
    expect(plan!.ready).toBe(true);
    expect(plan!.expense).toMatchObject({
      date: "2026-10-07",
      concept: "Comida con cliente",
      amount: 2350,
      expenseType: "629",
      supplierId: null,
      otherPayee: { name: "Café Central", taxId: "" },
      payment: { date: "2026-10-07", paymentMethodId: "pm-1" },
    });
  });

  it("takes the supplier's payment method before the business's", () => {
    const cafe = { id: "sup-2", taxId: "B11111111", name: "Café Central", paymentMethodId: "pm-2" } as Contact;
    const [plan] = planBatch("expense", [item(ticket(), { supplierId: "sup-2" })], ctx({ suppliers: [cafe] }));
    expect(plan!.expense!.payment).toEqual({ date: "2026-10-07", paymentMethodId: "pm-2" });
  });

  it("flags a missing amount and a repeated receipt", () => {
    expect(planBatch("expense", [item(ticket({ total: null }))], ctx())[0]).toMatchObject({
      problem: { code: "flag", message: "No se ha podido leer el importe." },
    });
    const plans = planBatch("expense", [item(ticket()), item(ticket())], ctx());
    expect(plans[1]).toEqual({ ready: false, problem: { code: "duplicate" } });
  });

  it("sends a full invoice to received invoices", () => {
    expect(planBatch("expense", [item(draft())], ctx())[0]).toMatchObject({ problem: { code: "otherKind" } });
  });
});

describe("problemField", () => {
  it("leads each problem to the field that fixes it, in the form it opens", () => {
    expect(problemField({ code: "foreign" }, "invoice")).toBe("operationType");
    expect(problemField({ code: "duplicate" }, "expense")).toBe("number");
    expect(problemField({ code: "locked", period: { year: 2026, quarter: 3 } }, "invoice")).toBe("bookedOn");
    expect(problemField({ code: "date" }, "expense")).toBe("date");
  });

  it("points nowhere when the reading's own marks already say", () => {
    expect(problemField({ code: "flag", message: "NIF no válido" }, "invoice")).toBeNull();
    expect(problemField({ code: "currency", currency: "USD" }, "invoice")).toBeNull();
    expect(problemField({ code: "total" }, "invoice")).toBeNull();
  });
});
