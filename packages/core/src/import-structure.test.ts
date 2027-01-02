import { describe, expect, it } from "vitest";
import { SHEET_COLUMNS } from "./import-columns";
import { maskCell, sampleSheets } from "./import-sample";
import { countryFromText, isReadableSheet, readDocuments, statedTotal, type SheetStructure } from "./import-structure";

const UNIT = "Concepto - Base imponible unitaria";
const BASE = "Concepto - Total base imponible";

const structure = (changes: Partial<SheetStructure>): SheetStructure => ({
  sheet: 0,
  kind: "sales",
  headerRow: 0,
  columns: {},
  rowKinds: null,
  ...changes,
});

const SALES = structure({
  columns: {
    Número: 0,
    "Fecha factura": 1,
    "Cliente - Nombre o Razón Social": 2,
    [BASE]: 3,
    "Concepto - Cuota IVA": 4,
    "Total del documento": 5,
  },
});
const HEADER = ["Num", "Fecha", "Cliente", "Base", "IVA", "Total"];
const cellsOf = (rows: string[][], given = SALES) =>
  readDocuments([{ name: "Hoja", rows }], [given])[given.kind as "sales"].map((d) => d.rows.map((r) => r.cells));

describe("readDocuments", () => {
  it("works the rates out of the amounts, and leaves out the row of totals", () => {
    const documents = cellsOf([
      HEADER,
      ["F-1", "15/01/2026", "Acme", "1.000,00", "210,00", "1.210,00"],
      ["F-2", "16/01/2026", "Acme", "33,33", "3,33", "36,66"],
      ["F-3", "17/01/2026", "Acme", "50", "", "50"],
      ["", "", "", "1.083,33", "213,33", "1.296,66"],
    ]);
    expect(documents.map(([row]) => [row![UNIT], row!["Concepto - % IVA"]])).toEqual([
      ["1000", "21"],
      ["33,33", "10"],
      ["50", "0"],
    ]);
  });

  it("leaves out the row of totals when its label is in the column of numbers or dates", () => {
    const columns = { "Número recibo": 0, Fecha: 1, Concepto: 2, Importe: 3 };
    const given: SheetStructure = { sheet: 0, kind: "expenses", headerRow: 0, columns, rowKinds: null };
    const concepts = (total: string[]) => {
      const rows = [["Núm. reg.", "Fecha", "Concepto", "Importe"], ["1", "30/01/2026", "Total", "88,56"], total];
      return readDocuments([{ name: "Gastos", rows }], [given]).expenses.map((d) => d.rows[0]!.cells["Concepto"]);
    };
    expect(concepts(["TOTAL", "", "", "974,16"])).toEqual(["Total"]);
    expect(concepts(["", "Total:", "", "974,16"])).toEqual(["Total"]);
  });

  it("joins the rows of an invoice, and tells apart invoices of other contacts with its number", () => {
    const purchases = structure({
      kind: "purchases",
      columns: { Número: 0, "Fecha factura": 1, "Proveedor - Nombre o Razón Social": 2, [BASE]: 3 },
    });
    const documents = readDocuments(
      [
        {
          name: "Compras",
          rows: [
            ["Num", "Fecha", "Proveedor", "Base"],
            ["1", "15/01/2026", "Uno", "100"],
            ["1", "15/01/2026", "Uno", "50"],
            ["", "", "", "25"],
            ["1", "15/01/2026", "Dos", "10"],
          ],
        },
      ],
      [purchases],
    ).purchases;
    expect(documents.map((d) => d.rows.map((r) => r.line))).toEqual([[2, 3, 4], [5]]);
  });

  it("reads files that split an invoice into header, line and payment rows", () => {
    const split = structure({
      columns: {
        Número: 1,
        "Fecha factura": 2,
        [BASE]: 3,
        "Concepto - % IVA": 4,
        "Cobro - Fecha": 2,
        "Cobro - Importe": 3,
        "Total del documento": 3,
      },
      rowKinds: { source: 0, document: ["FAC"], line: ["LIN"], payment: ["COB"] },
    });
    const [document] = cellsOf(
      [
        ["Tipo", "Num", "Fecha", "Importe", "IVA"],
        ["FAC", "F-1", "15/01/2026", "121", ""],
        ["LIN", "F-1", "", "60", "21"],
        ["LIN", "F-1", "", "40", "21"],
        ["COB", "F-1", "20/01/2026", "121", ""],
        ["TOT", "", "", "121", ""],
      ],
      split,
    );
    expect(document).toHaveLength(4);
    expect(document![0]).not.toHaveProperty(BASE);
    expect(document![0]).not.toHaveProperty("Cobro - Fecha");
    expect(document![1]).toMatchObject({ [UNIT]: "60", "Concepto - % IVA": "21" });
    expect(document![3]).toMatchObject({ "Cobro - Fecha": "20/01/2026", "Cobro - Importe": "121" });
  });

  it("takes the withholding from the invoice's row when its lines don't state it", () => {
    const withheld = (percent: string, amount: string, line = "") => {
      const split = structure({
        columns: {
          Número: 1,
          "Fecha factura": 6,
          [BASE]: 2,
          "Concepto - % IVA": 3,
          "Concepto - % Retención": 4,
          "Concepto - Cuota Retención": 5,
        },
        rowKinds: { source: 0, document: ["FAC"], line: ["LIN"], payment: [] },
      });
      const rows = [
        ["Tipo", "Num", "Base", "IVA", "Ret. %", "Total ret.", "Fecha"],
        ["FAC", "F-1", "", "", percent, amount, "15/01/2026"],
        ["LIN", "F-1", "100", "0,21", line, ""],
        ["LIN", "F-1", "50", "0,21", line, ""],
      ];
      return cellsOf(rows, split)[0]!
        .slice(1)
        .map((cells) => cells["Concepto - % Retención"]);
    };
    expect(withheld("0,07", "10,5")).toEqual(["7", "7"]);
    expect(withheld("", "-10,5")).toEqual(["7", "7"]);
    expect(withheld("0", "0")).toEqual(["0", "0"]);
    expect(withheld("", "")).toEqual(["", ""]);
    expect(withheld("0,07", "10,5", "0,15")).toEqual(["15", "15"]);
  });

  it("gives a payment only to the invoice it names, and leaves those without one to review", () => {
    const split = structure({
      kind: "purchases",
      columns: {
        Número: 1,
        "Proveedor - Nombre o Razón Social": 2,
        "Fecha factura": 3,
        [BASE]: 4,
        "Pago - Fecha": 3,
        "Pago - Importe": 4,
      },
      rowKinds: { source: 0, document: ["FAC"], line: [], payment: ["PAG"] },
    });
    const rows = [
      ["Tipo", "Num", "Proveedor", "Fecha", "Importe"],
      ["FAC", "123", "Uno S.L.", "15/01/2026", "100"],
      ["FAC", "123", "Dos", "15/01/2026", "50"],
      ["PAG", "123", "UNO SL", "20/01/2026", "100"],
      ["PAG", "123", "", "20/01/2026", "50"],
      ["PAG", "999", "Dos", "20/01/2026", "70"],
      ["FAC", "7", "Dos", "21/01/2026", "30"],
      ["PAG", "", "", "22/01/2026", "30"],
    ];
    const { purchases } = readDocuments([{ name: "", rows }], [split]);
    expect(purchases.map((d) => d.rows.map((r) => r.line))).toEqual([[2, 4], [3], [5], [6], [7, 8]]);
    // Nothing makes an invoice of a payment: it has no date or base
    expect(purchases[3]!.rows[0]!.cells).toMatchObject({ Número: "999", "Pago - Importe": "70" });
    expect(purchases[3]!.rows[0]!.cells["Fecha factura"]).toBeUndefined();
    expect(purchases[3]!.rows[0]!.cells[BASE]).toBeUndefined();
  });

  it("doesn't give a line or payment to an invoice of another supplier", () => {
    const split = structure({
      kind: "purchases",
      columns: {
        Número: 1,
        "Proveedor - Nombre o Razón Social": 2,
        "Fecha factura": 3,
        [BASE]: 4,
        "Pago - Fecha": 3,
        "Pago - Importe": 4,
      },
      rowKinds: { source: 0, document: ["FAC"], line: ["LIN"], payment: ["PAG"] },
    });
    const rows = [
      ["Tipo", "Num", "Proveedor", "Fecha", "Importe"],
      ["FAC", "123", "Uno", "15/01/2026", "100"],
      ["LIN", "123", "Uno", "", "100"],
      ["LIN", "123", "Dos", "", "40"],
      ["FAC", "7", "Uno", "15/01/2026", "30"],
      ["LIN", "", "", "", "30"],
      ["PAG", "", "Dos", "20/01/2026", "40"],
      ["PAG", "", "Tres", "20/01/2026", "50"],
    ];
    const { purchases } = readDocuments([{ name: "", rows }], [split]);
    expect(purchases.map((d) => d.rows.map((r) => r.line))).toEqual([[2, 3], [4], [5, 6], [7], [8]]);
    expect(purchases.map((d) => d.rows[0]!.cells["Proveedor - Nombre o Razón Social"])).toEqual([
      "Uno",
      "Dos",
      "Uno",
      "Dos",
      "Tres",
    ]);
  });

  it("gives lines with a repeated number to the invoice above, unless the file groups its rows by kind", () => {
    const split = structure({
      kind: "purchases",
      columns: { Número: 1, "Proveedor - Nombre o Razón Social": 2, "Fecha factura": 3, [BASE]: 4 },
      rowKinds: { source: 0, document: ["FAC"], line: ["LIN"], payment: [] },
    });
    const header = ["Tipo", "Num", "Proveedor", "Fecha", "Importe"];
    const one = ["FAC", "123", "Uno", "15/01/2026", ""];
    const two = ["FAC", "123", "Dos", "15/01/2026", ""];
    const line = ["LIN", "123", "", "", "40"];
    const lines = (...rows: string[][]) =>
      readDocuments([{ name: "", rows: [header, ...rows] }], [split]).purchases.map((d) => d.rows.map((r) => r.line));
    expect(lines(one, line, two, line, line)).toEqual([
      [2, 3],
      [4, 5, 6],
    ]);
    expect(lines(one, two, line, line)).toEqual([[2], [3], [4], [5]]);
  });

  it("reads 100 % and 21 % stored as 1 and 0,21", () => {
    const purchases = structure({
      kind: "purchases",
      columns: { "Fecha factura": 0, [BASE]: 1, "Concepto - % IVA": 2, "% Imputación": 3, "Concepto - % Retención": 4 },
    });
    const rows = [
      ["Fecha", "Base", "IVA", "Afecto", "Ret"],
      ["15/01/2026", "100", "0,21", "1", "0,15"],
      ["16/01/2026", "100", "0,1", "0,5", "0"],
    ];
    const [first, second] = readDocuments([{ name: "", rows }], [purchases]).purchases.map((d) => d.rows[0]!.cells);
    expect(first).toMatchObject({ "Concepto - % IVA": "21", "% Imputación": "100", "Concepto - % Retención": "15" });
    expect(second).toMatchObject({ "Concepto - % IVA": "10", "% Imputación": "50", "Concepto - % Retención": "0" });
    rows.push(["17/01/2026", "100", "21", "100", "15"]);
    const third = readDocuments([{ name: "", rows }], [purchases]).purchases[2]!.rows[0]!.cells;
    expect(third).toMatchObject({ "Concepto - % IVA": "21", "% Imputación": "100", "Concepto - % Retención": "15" });
  });

  it("takes the base the file states over a rounded unit price", () => {
    const given = structure({
      columns: { Número: 0, "Fecha factura": 1, [UNIT]: 2, "Concepto - Cantidad": 3, [BASE]: 4 },
    });
    const [[row]] = cellsOf(
      [
        ["N", "F", "P", "C", "B"],
        ["F-1", "15/01/2026", "33,33", "3", "100"],
      ],
      given,
    ) as [[Record<string, string>]];
    expect(row).toMatchObject({ [UNIT]: "100", "Concepto - Cantidad": "1" });
  });

  it("works the VAT out of the total when nothing else tells it, credit notes included", () => {
    const given = structure({
      columns: { Número: 0, "Fecha factura": 1, [BASE]: 2, "Concepto - Cuota Retención": 3, "Total del documento": 4 },
    });
    const documents = cellsOf(
      [
        ["N", "F", "B", "R", "T"],
        ["F-1", "15/01/2026", "100", "15", "106"],
        ["F-2", "15/01/2026", "-100", "-15", "-106"],
      ],
      given,
    );
    expect(documents.map(([row]) => row!["Concepto - % IVA"])).toEqual(["21", "21"]);
    expect(documents.map(([row]) => row!["Concepto - % Retención"])).toEqual(["15", "15"]);
  });

  it("takes the tax ID from the file's own sheet of clients, unless the name is shared", () => {
    const clients = structure({
      sheet: 1,
      kind: "clients",
      columns: { "Cliente - Nombre o Razón Social": 0, "Cliente - NIF": 1, "Cliente - País": 2 },
    });
    const { sales } = readDocuments(
      [
        {
          name: "Ventas",
          rows: [HEADER, ["F-1", "15/01/2026", "ACME", "1", "", ""], ["F-2", "15/01/2026", "Eco", "1", "", ""]],
        },
        {
          name: "Clientes",
          rows: [
            ["Nombre", "NIF", "País"],
            ["Acme", "FR40303265045", ""],
            ["Eco", "1", ""],
            ["Eco", "2", ""],
          ],
        },
      ],
      [SALES, clients],
    );
    expect(sales[0]!.rows[0]!.cells).toMatchObject({ "Cliente - NIF": "FR40303265045", "Cliente - País": "Francia" });
    expect(sales[1]!.rows[0]!.cells["Cliente - NIF"]).toBeUndefined();
  });

  it("puts a separate series in the number", () => {
    const given = structure({ columns: { Serie: 0, Número: 1, "Fecha factura": 2, [BASE]: 3 } });
    const documents = cellsOf(
      [
        ["S", "N", "F", "B"],
        ["A", "12", "15/01/2026", "1"],
        ["R", "3", "15/01/2026", "1"],
      ],
      given,
    );
    expect(documents.map(([row]) => [row!["Número"], row!["Serie"]])).toEqual([
      ["A-12", ""],
      ["R-3", "Rectificativa"],
    ]);
  });
});

describe("isReadableSheet", () => {
  it("needs the columns an import can't do without", () => {
    expect(isReadableSheet(SALES)).toBe(true);
    expect(isReadableSheet({ ...SALES, columns: { Número: 0 } })).toBe(false);
    expect(isReadableSheet({ ...SALES, kind: "assets" })).toBe(false);
  });
});

describe("statedTotal", () => {
  it("adds up parts, but not a total repeated on every row", () => {
    const rows = (...totals: string[]) => totals.map((t) => ({ "Total del documento": t }));
    expect(statedTotal(rows("121", "121"))).toBe(121);
    expect(statedTotal(rows("121", "11"))).toBe(132);
    expect(statedTotal(rows("", ""))).toBeNull();
  });
});

describe("countryFromText", () => {
  it("reads codes and names in other languages", () => {
    expect(["ES", "spain", "FRANCE", "Germany", "EE. UU.", "Narnia"].map(countryFromText)).toEqual([
      "España",
      "España",
      "Francia",
      "Alemania",
      "Estados Unidos",
      "Narnia",
    ]);
  });
});

describe("sampleSheets", () => {
  it("masks personal data and keeps what tells the structure", () => {
    expect(maskCell("B12345674")).toBe("X00000000");
    expect(maskCell("600123123")).toBe("000000000");
    expect(maskCell("ana@acme.es")).toBe("xxx@xxxx.xx");
    expect(maskCell("Factura de Ana Ruiz")).toBe("Factura de Xxx Xxxx");
    expect(maskCell("1.210,00")).toBe("1.210,00");
    expect(maskCell("15/01/2026")).toBe("15/01/2026");
    expect(maskCell("612 345 678")).toBe("000 000 000");
    expect(maskCell("612.345.678")).toBe("000.000.000");
    expect(maskCell("2026-01-15 Ana")).toBe("0000-00-00 Xxx");
    expect(maskCell("Base 21 %")).toBe("Base 21 %");
  });

  it("shows a row of each kind, however far down", () => {
    const line = ["LIN", "", "", "10"];
    const rows = [
      ["Ventas de Ana Ruiz"],
      ["Tipo", "Num", "Cliente", "Importe"],
      ["FAC", "F-1", "Ana Ruiz", "90"],
      ...Array.from({ length: 30 }, () => line),
      ["COB", "F-1", "Ana Ruiz", "90"],
    ];
    const [sample] = sampleSheets([{ name: "Ventas Ana", rows }]);
    expect(sample!.name).toBe("Ventas Xxx");
    expect(sample!.rows[0]).toEqual({ row: 0, cells: ["Ventas de Xxx Xxxx", "", "", ""] });
    expect(sample!.rows[1]!.cells).toEqual(["Tipo", "Num", "Cliente", "Importe"]);
    expect(sample!.rows.at(-1)).toEqual({ row: 33, cells: ["COB", "X-0", "Xxx Xxxx", "90"] });
    expect(JSON.stringify(sample)).not.toContain("Ruiz");
  });

  it("masks the first row of a sheet without a header", () => {
    const [sample] = sampleSheets([{ name: "1", rows: [["F-1", "15/01/2026", "Ana Ruiz"]] }]);
    expect(sample!.rows[0]!.cells).toEqual(["X-0", "15/01/2026", "Xxx Xxxx"]);
    const [contacts] = sampleSheets([{ name: "1", rows: [["Ana García", "ana@example.com", "612345678"]] }]);
    expect(contacts!.rows[0]!.cells).toEqual(["Xxx Xxxxxx", "xxx@xxxxxxx.xxx", "000000000"]);
  });

  it("keeps headers that are already the import's", () => {
    const header = Object.values(SHEET_COLUMNS).flat().slice(0, 100);
    const [sample] = sampleSheets([{ name: "1", rows: [header] }]);
    expect(sample!.rows[0]!.cells).toEqual(header.map((column) => column.replace("H7", "H0")));
  });
});
