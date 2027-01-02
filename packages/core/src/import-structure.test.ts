import { describe, expect, it } from "vitest";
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
  });
});
