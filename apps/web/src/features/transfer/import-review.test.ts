import { beforeEach, describe, expect, it } from "vitest";
import type { FileDocument, ImportKind } from "@cuentalibre/core";
import type { PurchaseInvoice, SalesDocument } from "@cuentalibre/contracts";
import { contactsStore } from "@/features/contacts/contacts-store";
import { purchasesStore } from "@/features/purchases/purchases-store";
import { salesStore } from "@/features/sales/sales-store";
import { commitItems } from "./import-model";
import {
  checkQuarters,
  doubtField,
  lineDoubts,
  nextPending,
  quartersToFile,
  reviewDocuments,
  sharedAnswer,
  type Answers,
} from "./import-review";

const invoice = (key: string, cells: Record<string, string> = {}): FileDocument => ({
  key,
  sheet: 0,
  rows: [
    {
      line: 2,
      cells: {
        Número: `IMP-${key}`,
        "Fecha factura": "15/02/2019",
        "Concepto - Descripción": "Servicio",
        "Concepto - Base imponible unitaria": "100",
        "Concepto - % IVA": "21",
        "Proveedor - NIF": "B22222228",
        "Proveedor - Nombre o Razón Social": "Bien S.L.",
        ...cells,
      },
    },
  ],
});
const files = (kind: ImportKind, ...documents: FileDocument[]) => ({
  sales: [],
  purchases: [],
  expenses: [],
  [kind]: documents,
});

let imported: Map<string, string>;
const review = (given: ReturnType<typeof files>, answers: Answers = new Map()) =>
  reviewDocuments(given, answers, { isLocked: () => null, imported, saving: new Set() });
const statuses = (r: ReturnType<typeof review>) => r.documents.map((d) => d.status);

beforeEach(() => {
  imported = new Map();
});

describe("lineDoubts", () => {
  const cellsOf = (...rows: Record<string, string>[]) => {
    const document = invoice("1", rows[0]);
    const others = rows.slice(1).map((cells, i) => ({ line: i + 3, cells }));
    return lineDoubts(review(files("purchases", { ...document, rows: [...document.rows, ...others] })).documents[0]!);
  };

  it("names the cell that couldn't be read, by concept and not by row", () => {
    const payment = { "Pago - Fecha": "15/02/2019", "Pago - Importe": "10" };
    const second = {
      "Concepto - Descripción": "Otro",
      "Concepto - Base imponible unitaria": "5",
      "Concepto - % IVA": "x",
    };
    expect(cellsOf({}, payment, second)).toEqual([[], ["vatRate"]]);
  });

  it("names the amounts when the total doesn't match", () => {
    expect(cellsOf({ "Total del documento": "130" })).toEqual([["unitPrice", "vatRate"]]);
  });
});

describe("reviewDocuments", () => {
  const foreign = {
    "Proveedor - NIF": "FR40303265045",
    "Proveedor - Nombre o Razón Social": "Paris SARL",
    "Proveedor - País": "Francia",
    "Concepto - % IVA": "0",
  };

  it("applies the operation of a foreign supplier's invoice to its others, also when it stays national", () => {
    const other = { ...foreign, "Proveedor - NIF": "FR83404833048", "Proveedor - Nombre o Razón Social": "Lyon SARL" };
    const given = files("purchases", invoice("1", foreign), invoice("2", foreign), invoice("3", other), invoice("4"));
    const before = review(given);
    expect(statuses(before)).toEqual(["pending", "pending", "pending", "ready"]);
    const [first] = before.documents;
    expect(first!.doubts.map((d) => [d.code, doubtField(d)])).toEqual([["foreign", "operationType"]]);

    for (const operationType of ["intraEu", "national"] as const) {
      const saved = {
        document: { ...(first!.item.document as PurchaseInvoice), operationType },
        contact: first!.item.contact,
      };
      const shared = sharedAnswer(first!, saved, before.documents, new Map());
      expect([...shared.answers.keys()]).toEqual(["2"]);
      expect(shared.codes).toEqual(["foreign"]);
      const after = review(given, new Map([["1", { saved }], ...shared.answers]));
      expect(statuses(after)).toEqual(["ready", "ready", "pending", "ready"]);
      const operations = after.documents.slice(0, 2).map((d) => (d.item.document as PurchaseInvoice).operationType);
      expect(operations).toEqual([operationType, operationType]);
      // Both are with the one supplier the import creates
      expect(after.documents[0]!.item.contact).toBe(after.documents[1]!.item.contact);
      expect(nextPending(before.documents, "1", new Set(["2"]))?.key).toBe("3");
    }
  });

  it("doesn't ask about a foreign supplier that charges Spanish VAT", () => {
    expect(statuses(review(files("purchases", invoice("1", { ...foreign, "Concepto - % IVA": "21" }))))).toEqual([
      "ready",
    ]);
  });

  it("keeps invoices without a tax ID out until it is given, for all of the supplier's at once", () => {
    const given = files("purchases", invoice("1", { "Proveedor - NIF": "" }), invoice("2", { "Proveedor - NIF": "" }));
    const before = review(given);
    const [first] = before.documents;
    expect(first!.doubts.map((d) => [d.code, doubtField(d)])).toEqual([["taxId", "supplierId"]]);
    const contact = { ...first!.item.contact!, taxId: "B22222228" };
    const saved = { document: first!.item.document, contact };
    const shared = sharedAnswer(first!, saved, before.documents, new Map());
    expect(statuses(review(given, new Map([["1", { saved }], ...shared.answers])))).toEqual(["ready", "ready"]);
  });

  it("gives a category to the invoices with the same unknown one", () => {
    const software = { "Tipo de gasto": "Software" };
    const given = files(
      "purchases",
      invoice("1", software),
      invoice("2", software),
      invoice("3", { "Tipo de gasto": "Ocio" }),
    );
    const before = review(given);
    const [first] = before.documents;
    const document = { ...(first!.item.document as PurchaseInvoice), expenseType: "629" as const };
    const saved = { document, contact: first!.item.contact };
    const shared = sharedAnswer(first!, saved, before.documents, new Map());
    const after = review(given, new Map([["1", { saved }], ...shared.answers]));
    expect(statuses(after)).toEqual(["ready", "ready", "pending"]);
    expect((after.documents[1]!.item.document as PurchaseInvoice).expenseType).toBe("629");
  });

  it("tells every doubt of a document, and keeps what could be read for its form", () => {
    const given = files(
      "purchases",
      invoice("1", { "Fecha factura": "ayer", "Concepto - Base imponible unitaria": "mucho" }),
      invoice("2", { "Total del documento": "130" }),
      invoice("3", { "Concepto - % IVA": "" }),
      invoice("4", { "Total del documento": "121,01" }),
      // One doubt doesn't hide another
      invoice("5", { "Total del documento": "130", Número: "" }),
    );
    const { documents } = review(given);
    expect(documents.map((d) => d.doubts.map(doubtField))).toEqual([
      ["issuedOn", "lines"],
      ["lines"],
      ["lines"],
      [],
      ["number", "lines"],
    ]);
    const read = documents[0]!.item.document as PurchaseInvoice;
    expect(read.issuedOn).toBe("");
    expect(read.lines.map((l) => [l.concept, l.unitPrice, l.vatRate])).toEqual([["Servicio", 0, 0.21]]);
  });

  it("imports a document as it was saved in its form, checking again its number and its quarter", async () => {
    const given = files("purchases", invoice("1"), invoice("2"));
    const [first] = review(given).documents;
    const contact = first!.item.contact;
    const document = { ...(first!.item.document as PurchaseInvoice), number: "FORM-1", issuedOn: "2019-03-01" };
    const after = review(given, new Map([["1", { saved: { document, contact } }]]));
    const { item } = after.documents[0]!;
    await Promise.all(commitItems(after.previews.purchases, [item]));
    const stored = purchasesStore.get(item.id)!;
    expect([stored.number, stored.issuedOn]).toEqual(["FORM-1", "2019-03-01"]);
    expect(contactsStore.get("supplier", stored.supplierId)?.taxId).toBe("B22222228");

    const repeated = { document: { ...document, id: "other", number: "IMP-1" }, contact };
    expect(statuses(review(given, new Map([["2", { saved: repeated }]])))).toEqual(["ready", "pending"]);
    const locked = reviewDocuments(
      given,
      new Map([["1", { saved: { document: { ...document, number: "FORM-2" }, contact } }]]),
      {
        isLocked: (date) => (date === document.bookedOn ? { year: 2019, quarter: 1 } : null),
        imported,
        saving: new Set(),
      },
    );
    expect(locked.documents[0]!.doubts.map((d) => d.code)).toEqual(["locked"]);
  });

  it("keeps the number an issued invoice was saved with", () => {
    const client = { "Cliente - NIF": "B22222228", "Cliente - Nombre o Razón Social": "Bien S.L." };
    const given = files("sales", invoice("1", { ...client, Número: "" }));
    const [first] = review(given).documents;
    expect(first!.doubts.map(doubtField)).toEqual(["number"]);
    const document = { ...(first!.item.document as SalesDocument), number: "OLD-7" };
    const after = review(given, new Map([["1", { saved: { document, contact: first!.item.contact } }]]));
    expect(after.documents[0]!.status).toBe("ready");
    expect(after.documents[0]!.item.number).toBe("OLD-7");
  });

  it("recognizes what was imported, skips it the next time, and still tells a repeated row", async () => {
    const given = files("purchases", invoice("dup"), invoice("dup2", { Número: "IMP-dup" }));
    const first = review(given);
    expect(statuses(first)).toEqual(["ready", "pending"]);
    const item = first.documents[0]!.item;
    await Promise.all(commitItems(first.previews.purchases, [item]));
    expect(purchasesStore.get(item.id)?.number).toBe("IMP-dup");
    expect(contactsStore.all("supplier").some((c) => c.taxId === "B22222228")).toBe(true);

    imported.set("dup", item.id);
    const after = review(given);
    expect(statuses(after)).toEqual(["imported", "pending"]);
    expect(after.documents[1]!.doubts[0]!.code).toBe("repeated");
    imported.clear();
    expect(statuses(review(given))).toEqual(["owned", "owned"]);
  });

  it("refuses a number already used in another year, as the server does", () => {
    const [saved] = salesStore.all().filter((d) => d.kind === "invoice");
    const cells = {
      Número: saved!.number!,
      "Cliente - NIF": "B22222228",
      "Cliente - Nombre o Razón Social": "Bien S.L.",
    };
    const { documents } = review(files("sales", invoice("1", cells)));
    expect(documents[0]!.item.issues.map((i) => i.code)).toEqual(["cell"]);
  });
});

describe("checkQuarters", () => {
  it("compares the file with what is registered, and counts what is missing", () => {
    const { documents } = review(files("purchases", invoice("q1", { "Fecha factura": "15/05/2018" })));
    const app = { sales: [], purchases: [], expenses: [] };
    expect(checkQuarters(documents, app)).toEqual([
      {
        period: { year: 2018, quarter: 2 },
        income: { file: 0, app: 0 },
        expenses: { file: 10000, app: 0 },
        missing: 1,
      },
    ]);
  });
});

describe("quartersToFile", () => {
  it("leaves out quarters closed or still running, and tells those still in time", () => {
    const dates = ["15/02/2026", "15/05/2026", "15/08/2026", "15/11/2026"];
    const { documents } = review(
      files("purchases", ...dates.map((date, i) => invoice(`f${i}`, { "Fecha factura": date }))),
    );
    expect(quartersToFile(documents, new Set(["2026-T1"]), new Date(2026, 9, 5))).toEqual([
      { period: { year: 2026, quarter: 2 }, due: true },
      { period: { year: 2026, quarter: 3 }, due: false },
    ]);
  });
});
