import { stockOf } from "@cuentalibre/core";
import { expect, it, vi } from "vitest";
import { localBackend, setBackend } from "@/data/backend";
import { applyChanges } from "@/data/sync";
import { initialCatalogSettings, initialProducts } from "@/mocks/catalog";
import { initialSalesDocuments } from "@/mocks/sales";
import { groupLinesByTax } from "@/features/sales/sales-model";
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
  expect(stockShortageMessage(doc, salesStore.all())).toBeUndefined();
  salesStore.update(doc.id, { lines: [{ ...line, quantity: 1 }] });
  expect(changes()).toEqual([-2, 1]);
  const send = vi.fn(() => Promise.reject(new Error("rejected")));
  setBackend({ send });
  try {
    salesStore.update(doc.id, { lines: [{ ...line, quantity: 5 }] });
    expect(changes()).toEqual([-2, 1, -4]);
    await vi.waitFor(() => expect(changes()).toEqual([-2, 1]));
    expect(salesStore.get(doc.id)!.lines[0]!.quantity).toBe(1);
    // The units and their movement go together, so the server takes both or neither
    expect(send.mock.calls).toMatchObject([
      [
        [
          { type: "update", entity: "salesDocuments" },
          { type: "create", entity: "stockMovements", data: { quantity: -4 } },
        ],
      ],
    ]);
    await salesStore.remove(doc.id);
    expect(changes()).toEqual([-2, 1]);
  } finally {
    setBackend(localBackend);
  }
  await salesStore.remove(doc.id);
  expect(changes()).toEqual([-2, 1, 1]);
});

it.each([
  ["the delivery note it invoices took them", "createEdit", "note", "note", {}],
  ["the rule was turned off", "never", "sale", undefined, {}],
  ["the product no longer has stock control", "createEdit", "sale", undefined, { stock: null }],
] as const)("moves no units when %s", (_, invoices, takenBy, note, override) => {
  const id = `product-${invoices}-${takenBy}-${"stock" in override}`;
  const product = { ...initialProducts[0]!, id, stock: { allowWithoutStock: false, alarm: null }, ...override };
  const line = { ...initialSalesDocuments[0]!.lines[0]!, productId: id, quantity: 2 };
  const doc = {
    ...initialSalesDocuments[0]!,
    id: `${id}-sale`,
    kind: "invoice" as const,
    deliveryNoteId: note && `${id}-${note}`,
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

  expect(stockShortageMessage(doc, salesStore.all())).toBeUndefined();
  salesStore.update(doc.id, { ...doc, lines: [{ ...line }], privateNotes: "note" });
  expect(quantities()).toEqual([-2]);
  salesStore.update(doc.id, { lines: [{ ...line, quantity: 1 }] });
  expect(quantities()).toEqual([-2]);
});

it.each([
  ["already took the units, whatever the rule says now", "createEdit", "invoice", [-2]],
  ["took none, even if notes take them now", "never", "createEdit", [-2]],
] as const)("takes the units once when the delivery note %s", async (_, noteRule, ruleNow, expected) => {
  const id = `noted-${noteRule}`;
  const product = { ...initialProducts[0]!, id, stock: { allowWithoutStock: true, alarm: null } };
  const line = { ...initialSalesDocuments[0]!.lines[0]!, productId: id, quantity: 2 };
  const note = { ...initialSalesDocuments[0]!, id: `${id}-note`, kind: "deliveryNote" as const, lines: [line] };
  const draft = { ...note, id: `${id}-sale`, kind: "draft" as const, deliveryNoteId: note.id };
  const setRule = (deliveryNotes: "never" | "createEdit" | "invoice") =>
    catalogStore.updateSettings({ ...initialCatalogSettings, rules: { invoices: "createEdit", deliveryNotes } });
  applyChanges([{ entity: "products", op: "upsert", data: product }]);
  await setRule(noteRule);
  salesStore.add(note);
  await setRule(ruleNow);
  salesStore.add(draft);
  await salesStore.issue({ ...draft, kind: "invoice" });
  const quantities = catalogStore
    .get()
    .movements.filter((m) => m.productId === id)
    .map((m) => m.quantity);
  expect(quantities).toEqual(expected);
});

it("takes what an invoice adds to its delivery note, and checks there is enough", async () => {
  const product = (id: string) => ({ ...initialProducts[0]!, id, stock: { allowWithoutStock: false, alarm: null } });
  const line = (productId: string, quantity: number) => ({
    ...initialSalesDocuments[0]!.lines[0]!,
    productId,
    quantity,
  });
  const note = {
    ...initialSalesDocuments[0]!,
    id: "extra-note",
    kind: "deliveryNote" as const,
    lines: [line("noted", 2)],
  };
  const invoice = {
    ...note,
    id: "extra-sale",
    kind: "invoice" as const,
    deliveryNoteId: note.id,
    lines: [line("noted", 2), line("added", 3)],
  };
  await catalogStore.updateSettings({
    ...initialCatalogSettings,
    rules: { invoices: "createEdit", deliveryNotes: "createEdit" },
  });
  await catalogStore.addProduct(product("noted"), 2);
  await catalogStore.addProduct(product("added"), 3);
  const taken = () =>
    catalogStore
      .get()
      .movements.filter((m) => m.documentId === invoice.id)
      .map((m) => [m.productId, m.quantity]);

  salesStore.add(note);
  expect(stockShortageMessage(invoice, salesStore.all())).toBeUndefined();
  expect(
    stockShortageMessage({ ...invoice, lines: [line("noted", 2), line("added", 4)] }, salesStore.all()),
  ).toBeDefined();
  expect(stockShortageMessage({ ...invoice, lines: [line("noted", 3)] }, salesStore.all())).toBeDefined();
  await salesStore.issue(invoice);
  expect(taken()).toEqual([["added", -3]]);
  salesStore.update(invoice.id, { lines: [line("noted", 1), line("added", 1)] });
  expect(taken()).toEqual([
    ["added", -3],
    ["added", 2],
  ]);
  await salesStore.remove(invoice.id);
  expect(taken()).toEqual([
    ["added", -3],
    ["added", 2],
    ["added", 1],
  ]);
});

it("keeps the units of a deleted delivery note out while an invoice sells them", async () => {
  const product = (id: string) => ({ ...initialProducts[0]!, id, stock: { allowWithoutStock: true, alarm: null } });
  const line = (productId: string, quantity: number) => ({
    ...initialSalesDocuments[0]!.lines[0]!,
    productId,
    quantity,
  });
  const note = {
    ...initialSalesDocuments[0]!,
    id: "gone-note",
    kind: "deliveryNote" as const,
    lines: [line("sold", 2), line("unsold", 1)],
  };
  const invoice = {
    ...note,
    id: "gone-sale",
    kind: "invoice" as const,
    deliveryNoteId: note.id,
    lines: [line("sold", 3)],
  };
  await catalogStore.updateSettings({
    ...initialCatalogSettings,
    rules: { invoices: "createEdit", deliveryNotes: "createEdit" },
  });
  await catalogStore.addProduct(product("sold"), 10);
  await catalogStore.addProduct(product("unsold"), 10);
  const stock = () => ["sold", "unsold"].map((id) => stockOf(catalogStore.get().movements, id));

  salesStore.add(note);
  await salesStore.issue(invoice);
  expect(stock()).toEqual([7, 9]);
  await salesStore.remove(note.id);
  expect(stock()).toEqual([7, 10]);
  salesStore.update(invoice.id, { lines: [line("sold", 4)] });
  expect(stock()).toEqual([6, 10]);
  await salesStore.remove(invoice.id);
  expect(stock()).toEqual([10, 10]);
});

it("leaves no movement when the document that made it is rejected", async () => {
  const product = { ...initialProducts[0]!, id: "refused", stock: { allowWithoutStock: true, alarm: null } };
  const line = { ...initialSalesDocuments[0]!.lines[0]!, productId: product.id, quantity: 2 };
  const note = { ...initialSalesDocuments[0]!, id: "refused-note", kind: "deliveryNote" as const, lines: [line] };
  applyChanges([{ entity: "products", op: "upsert", data: product }]);
  await catalogStore.updateSettings({
    ...initialCatalogSettings,
    rules: { invoices: "never", deliveryNotes: "createEdit" },
  });
  const quantities = () => catalogStore.get().movements.filter((m) => m.productId === product.id);
  setBackend({ send: () => Promise.reject(new Error("rejected")) });
  try {
    salesStore.add(note);
    expect(quantities()).toHaveLength(1);
    await vi.waitFor(() => expect(salesStore.get(note.id)).toBeUndefined());
    expect(quantities()).toEqual([]);
  } finally {
    setBackend(localBackend);
  }
});

it.each([
  ["copied lines", false],
  ["lines grouped by tax rate", true],
])("counts a delivery note's units once across its invoices, with %s", async (name, grouped) => {
  const base = initialSalesDocuments[0]!;
  const productId = `shared-${grouped}`;
  const line = (quantity: number) => ({ ...base.lines[0]!, productId, quantity });
  const note = { ...base, id: `${productId}-note`, kind: "deliveryNote" as const, lines: [line(5)] };
  const invoice = (id: string) => ({
    ...base,
    id: `${productId}-${id}`,
    kind: "invoice" as const,
    deliveryNoteId: note.id,
    ...(grouped ? { lines: groupLinesByTax(note) } : { lines: [line(5)] }),
  });
  await catalogStore.updateSettings({
    ...initialCatalogSettings,
    rules: { invoices: "createEdit", deliveryNotes: "createEdit" },
  });
  await catalogStore.addProduct(
    { ...initialProducts[0]!, id: productId, name, stock: { allowWithoutStock: false, alarm: null } },
    12,
  );
  const stock = () => stockOf(catalogStore.get().movements, productId);

  salesStore.add(note);
  await salesStore.issue(invoice("first"));
  expect(stock()).toBe(7);
  // The invoice still sells the 5
  salesStore.update(note.id, { lines: [line(2)] });
  expect(stock()).toBe(7);
  await salesStore.issue(invoice("second"));
  expect(stock()).toBe(2);
  expect(stockShortageMessage(invoice("third"), salesStore.all())).toBeDefined();
  await salesStore.remove(invoice("first").id);
  expect(stock()).toBe(7);
  await salesStore.remove(note.id);
  expect(stock()).toBe(7);
  await salesStore.remove(invoice("second").id);
  expect(stock()).toBe(12);
});

it("stops taking the products of a grouped line removed from the invoice", async () => {
  const base = initialSalesDocuments[0]!;
  const line = (productId: string, vatRate: number) => ({ ...base.lines[0]!, productId, vatRate, quantity: 3 });
  const note = {
    ...base,
    id: "rates-note",
    kind: "deliveryNote" as const,
    lines: [line("general", 0.21), line("reduced", 0.1)],
  };
  await catalogStore.updateSettings({
    ...initialCatalogSettings,
    rules: { invoices: "never", deliveryNotes: "invoice" },
  });
  for (const id of ["general", "reduced"])
    await catalogStore.addProduct({ ...initialProducts[0]!, id, stock: { allowWithoutStock: false, alarm: null } }, 5);
  salesStore.add(note);
  await salesStore.issue({
    ...note,
    id: "rates-sale",
    kind: "invoice",
    deliveryNoteId: note.id,
    lines: groupLinesByTax(note).slice(0, 1),
  });
  expect(["general", "reduced"].map((id) => stockOf(catalogStore.get().movements, id))).toEqual([2, 5]);
});

it("deletes a document and returns its stock in one request", async () => {
  const product = { ...initialProducts[0]!, id: "together", stock: { allowWithoutStock: true, alarm: null } };
  const line = { ...initialSalesDocuments[0]!.lines[0]!, productId: product.id, quantity: 2 };
  const note = { ...initialSalesDocuments[0]!, id: "together-note", kind: "deliveryNote" as const, lines: [line] };
  await catalogStore.updateSettings({
    ...initialCatalogSettings,
    rules: { invoices: "never", deliveryNotes: "createEdit" },
  });
  await catalogStore.addProduct(product, 5);
  salesStore.add(note);
  const send = vi.fn(() => Promise.reject(new Error("rejected")));
  setBackend({ send });
  try {
    await salesStore.remove(note.id);
  } finally {
    setBackend(localBackend);
  }
  expect(send.mock.calls).toMatchObject([
    [
      [
        { type: "delete", entity: "salesDocuments" },
        { type: "create", entity: "stockMovements", data: { quantity: 2 } },
      ],
    ],
  ]);
  expect(salesStore.get(note.id)).toBeDefined();
  expect(stockOf(catalogStore.get().movements, product.id)).toBe(3);
});
