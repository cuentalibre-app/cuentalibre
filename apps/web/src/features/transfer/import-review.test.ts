import { beforeEach, describe, expect, it } from "vitest";
import type { FileDocument, ImportKind } from "@cuentalibre/core";
import { contactsStore } from "@/features/contacts/contacts-store";
import { purchasesStore } from "@/features/purchases/purchases-store";
import { salesStore } from "@/features/sales/sales-store";
import { commitItems } from "./import-model";
import {
  answerCorrections,
  checkQuarters,
  decisionQuestions,
  leaveDecision,
  quartersToFile,
  reviewDocuments,
  unsolvedIssues,
  type Settled,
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
const review = (given: ReturnType<typeof files>, settled: Settled[] = []) =>
  reviewDocuments(given, settled, { isLocked: () => null, imported, saving: new Set() });
const statuses = (r: ReturnType<typeof review>) => r.documents.map((d) => d.status);

beforeEach(() => {
  imported = new Map();
});

describe("reviewDocuments", () => {
  const foreign = {
    "Proveedor - NIF": "FR40303265045",
    "Proveedor - Nombre o Razón Social": "Paris SARL",
    "Proveedor - País": "Francia",
    "Concepto - % IVA": "0",
  };

  it("asks once about the invoices of a foreign supplier, and imports them as settled", () => {
    const given = files("purchases", invoice("1", foreign), invoice("2", foreign), invoice("3"));
    const before = review(given);
    expect(statuses(before)).toEqual(["pending", "pending", "ready"]);
    expect(before.decisions.map((d) => [d.code, d.documents.length])).toEqual([["foreign", 2]]);

    const [question, ...others] = decisionQuestions(before.decisions[0]!, "600");
    expect(others).toEqual([]);
    expect(question!.fields).toEqual([{ row: 0, column: "Tipo operación", value: "intraEu", proposed: true }]);
    const fixed: Settled = {
      id: "s",
      code: "foreign",
      kind: "purchases",
      how: "fixed",
      documents: ["1", "2"],
      corrections: answerCorrections(question!, ["intraEu"]),
    };
    expect(statuses(review(given, [fixed]))).toEqual(["ready", "ready", "ready"]);
    expect(statuses(review(given, [leaveDecision(before.decisions[0]!, "s")]))).toEqual(["ready", "ready", "ready"]);
  });

  it("doesn't ask about a foreign supplier that charges Spanish VAT", () => {
    expect(review(files("purchases", invoice("1", { ...foreign, "Concepto - % IVA": "21" }))).decisions).toEqual([]);
  });

  it("keeps invoices without a tax ID out until it is given", () => {
    const given = files("purchases", invoice("1", { "Proveedor - NIF": "" }));
    const { decisions } = review(given);
    expect(decisions[0]!.code).toBe("taxId");
    expect(statuses(review(given, [leaveDecision(decisions[0]!, "s")]))).toEqual(["noTaxId"]);
    const [question] = decisionQuestions(decisions[0]!, "600");
    const fixed: Settled = {
      ...leaveDecision(decisions[0]!, "s"),
      how: "fixed",
      corrections: answerCorrections(question!, ["B22222228", ""]),
    };
    expect(statuses(review(given, [fixed]))).toEqual(["ready"]);
  });

  it("asks for every wrong cell of a document at once, and tells which are still wrong", () => {
    const given = files(
      "purchases",
      invoice("1", { "Fecha factura": "ayer", "Concepto - Base imponible unitaria": "mucho" }),
    );
    const [decision] = review(given).decisions;
    const [question] = decisionQuestions(decision!, "600");
    const columns = question!.fields.map((f) => f.column);
    expect(columns).toEqual(["Fecha factura", "Concepto - Base imponible unitaria"]);
    const answered = (values: string[]) =>
      review(given, [
        { ...leaveDecision(decision!, "s"), how: "fixed", corrections: answerCorrections(question!, values) },
      ]).documents[0]!;
    const half = answered(["15/02/2019", "mucho"]);
    expect(unsolvedIssues(question!, "cell", half).every((i) => i.cells[0]!.column === columns[1])).toBe(true);
    expect(unsolvedIssues(question!, "cell", half)).not.toEqual([]);
    expect(answered(["15/02/2019", "100"]).status).toBe("ready");
  });

  it("takes an answer that uncovers a problem in another cell, which is asked next", () => {
    const given = files(
      "purchases",
      invoice("1", { "Concepto - Base imponible unitaria": "mucho", "Concepto - % IVA": "99" }),
    );
    const [decision] = review(given).decisions;
    const [question] = decisionQuestions(decision!, "600");
    const fixed: Settled = {
      ...leaveDecision(decision!, "s"),
      how: "fixed",
      corrections: answerCorrections(question!, ["100"]),
    };
    const after = review(given, [fixed]);
    expect(unsolvedIssues(question!, "cell", after.documents[0]!)).toEqual([]);
    expect(decisionQuestions(after.decisions[0]!, "600")[0]!.fields.map((f) => f.column)).toEqual(["Concepto - % IVA"]);
  });

  it("asks about a total that doesn't match, a VAT rate the file doesn't say, and unknown categories", () => {
    const given = files(
      "purchases",
      invoice("1", { "Total del documento": "130" }),
      invoice("2", { "Concepto - % IVA": "" }),
      invoice("3", { "Tipo de gasto": "Software" }),
      invoice("4", { "Total del documento": "121,01" }),
    );
    const { decisions } = review(given);
    expect(decisions.map((d) => d.code)).toEqual(["cell", "account", "total"]);
    const left = decisions.map((d) => leaveDecision(d, d.id));
    const after = review(given, left);
    expect(statuses(after)).toEqual(["ready", "blocked", "ready", "ready"]);
    expect(after.decisions).toEqual([]);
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
    expect(after.decisions[0]!.code).toBe("repeated");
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
