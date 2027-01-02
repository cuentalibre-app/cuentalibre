import { expect, it } from "vitest";
import { localBackend, setBackend } from "@/data/backend";
import { applyChanges } from "@/data/sync";
import { initialCatalogSettings, initialProducts } from "@/mocks/catalog";
import { initialSalesDocuments } from "@/mocks/sales";
import { salesStore } from "@/features/sales/sales-store";
import { catalogStore, stockShortageMessage } from "./catalog-store";

it("counts stock already taken by a synced document when editing and deleting it", async () => {
  const product = { ...initialProducts[0]!, id: "product", stock: { allowWithoutStock: false, alarm: null } };
  const line = { ...initialSalesDocuments[0]!.lines[0]!, productId: product.id, quantity: 2 };
  const doc = { ...initialSalesDocuments[0]!, id: "sale", kind: "invoice" as const, lines: [line] };
  const settings = {
    ...initialCatalogSettings,
    rules: { ...initialCatalogSettings.rules, invoices: "createEdit" as const },
  };
  const movement = { productId: product.id, at: "2026-01-01T10:00:00" };
  applyChanges([
    { entity: "settings", op: "upsert", data: { section: "catalogSettings", data: settings } },
    { entity: "products", op: "upsert", data: product },
    { entity: "salesDocuments", op: "upsert", data: doc },
    { entity: "stockMovements", op: "upsert", data: { ...movement, id: "start", kind: "initial", quantity: 2 } },
    {
      entity: "stockMovements",
      op: "upsert",
      data: { ...movement, id: "sold", kind: "invoice", documentId: doc.id, quantity: -2 },
    },
  ]);
  const changes = () =>
    catalogStore
      .get()
      .movements.filter((m) => m.documentId === doc.id)
      .map((m) => m.quantity);

  salesStore.update(doc.id, { tags: ["paid"] });
  expect(changes()).toEqual([-2]);
  expect(stockShortageMessage(doc)).toBeUndefined();
  salesStore.update(doc.id, { lines: [{ ...line, quantity: 1 }] });
  expect(changes()).toEqual([-2, 1]);
  setBackend({ send: () => Promise.reject(new Error("rejected")) });
  try {
    await salesStore.remove(doc.id);
    expect(changes()).toEqual([-2, 1]);
  } finally {
    setBackend(localBackend);
  }
  await salesStore.remove(doc.id);
  expect(changes()).toEqual([-2, 1, 1]);
});

it.each([
  ["the delivery note it invoices took them", "createEdit", "note", true, {}],
  ["the rule was turned off", "never", "sale", undefined, {}],
  ["the product no longer has stock control", "createEdit", "sale", undefined, { stock: null }],
] as const)("moves no units when %s", (_, invoices, takenBy, fromDeliveryNote, override) => {
  const id = `product-${invoices}-${takenBy}-${"stock" in override}`;
  const product = { ...initialProducts[0]!, id, stock: { allowWithoutStock: false, alarm: null }, ...override };
  const line = { ...initialSalesDocuments[0]!.lines[0]!, productId: id, quantity: 2 };
  const doc = {
    ...initialSalesDocuments[0]!,
    id: `${id}-sale`,
    kind: "invoice" as const,
    fromDeliveryNote,
    lines: [line],
  };
  const rules = { invoices, deliveryNotes: "createEdit" as const };
  applyChanges([
    {
      entity: "settings",
      op: "upsert",
      data: { section: "catalogSettings", data: { ...initialCatalogSettings, rules } },
    },
    { entity: "products", op: "upsert", data: product },
    { entity: "salesDocuments", op: "upsert", data: doc },
    {
      entity: "stockMovements",
      op: "upsert",
      data: {
        id: `${id}-sold`,
        productId: id,
        at: "2026-01-01T10:00:00",
        kind: "invoice",
        documentId: `${id}-${takenBy}`,
        quantity: -2,
      },
    },
  ]);
  const quantities = () =>
    catalogStore
      .get()
      .movements.filter((m) => m.productId === id)
      .map((m) => m.quantity);

  expect(stockShortageMessage(doc)).toBeUndefined();
  salesStore.update(doc.id, { ...doc, lines: [{ ...line }], privateNotes: "note" });
  expect(quantities()).toEqual([-2]);
  salesStore.update(doc.id, { lines: [{ ...line, quantity: 1 }] });
  expect(quantities()).toEqual([-2]);
});

it("keeps the delivery note through the draft until the invoice is issued", async () => {
  const product = { ...initialProducts[0]!, id: "noted", stock: { allowWithoutStock: true, alarm: null } };
  const line = { ...initialSalesDocuments[0]!.lines[0]!, productId: product.id, quantity: 2 };
  const draft = {
    ...initialSalesDocuments[0]!,
    id: "noted-sale",
    kind: "draft" as const,
    fromDeliveryNote: true,
    lines: [line],
  };
  const rules = { invoices: "createEdit" as const, deliveryNotes: "createEdit" as const };
  applyChanges([
    {
      entity: "settings",
      op: "upsert",
      data: { section: "catalogSettings", data: { ...initialCatalogSettings, rules } },
    },
    { entity: "products", op: "upsert", data: product },
  ]);
  salesStore.add(draft);
  await salesStore.issue({ ...draft, kind: "invoice" });
  expect(catalogStore.get().movements.filter((m) => m.productId === product.id)).toEqual([]);
});
