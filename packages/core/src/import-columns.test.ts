import { describe, expect, it } from "vitest";
import {
  IMPORT_COLUMNS,
  amountMatchesRate,
  applyColumnMap,
  isTemplateHeader,
  matchingColumns,
  missingColumns,
  spreadsheetHeader,
} from "./import-columns";
import { cents } from "./money";

/** The cells of a rewritten row by template column. */
const byColumn = (kind: "sales" | "expenses", row: string[]) =>
  Object.fromEntries(IMPORT_COLUMNS[kind].map((c, i) => [c, row[i]]));

describe("matchingColumns", () => {
  it("finds the template's columns whatever their case and accents", () => {
    expect(matchingColumns("sales", ["numero", "FECHA FACTURA", "Otra"])).toEqual({
      Número: 0,
      "Fecha factura": 1,
    });
  });
});

describe("spreadsheetHeader", () => {
  it("skips a title above the header", () => {
    expect(spreadsheetHeader([["Informe"], ["Num", "Fecha", "Base"], ["F-1", "1/1/26", "100"]])?.index).toBe(1);
  });

  it("keeps a header with an unnamed column over rows that fill it", () => {
    const table = [
      ["Num", "Fecha", "", "Base"],
      ["F-1", "1/1/26", "x", "100"],
    ];
    expect(spreadsheetHeader(table)?.index).toBe(0);
  });

  it("takes the row the user picks", () => {
    expect(spreadsheetHeader([["Informe"], ["Num"]], 0)?.header).toEqual(["Informe"]);
    expect(spreadsheetHeader([["Informe"], [""]], 1)).toBeNull();
  });
});

describe("isTemplateHeader", () => {
  it("is the template only when every named column is one of it and the required ones are there", () => {
    const required = ["Número", "Fecha factura", "Concepto - Base imponible unitaria"];
    expect(isTemplateHeader("sales", [...required, "", "cliente - nif"])).toBe(true);
    expect(isTemplateHeader("sales", [...required, "IVA"])).toBe(false);
    expect(isTemplateHeader("sales", ["Número", "Fecha factura", "Concepto - Total base imponible"])).toBe(false);
  });
});

describe("amountMatchesRate", () => {
  it("compares to the cent, whatever the sign", () => {
    expect(amountMatchesRate(cents(10000), 0.21, 21)).toBe(true);
    expect(amountMatchesRate(cents(100000), 0.15, -150)).toBe(true);
    expect(amountMatchesRate(cents(10000), 0.21, 20.6)).toBe(false);
    expect(amountMatchesRate(cents(10000), 0.21, 21.01, 1)).toBe(true);
  });
});

describe("missingColumns", () => {
  it("accepts the line's base instead of the unit base", () => {
    expect(missingColumns("sales", { Número: 0, "Fecha factura": 1 })).toEqual(["Concepto - Base imponible unitaria"]);
    expect(missingColumns("sales", { Número: 0, "Fecha factura": 1, "Concepto - Total base imponible": 2 })).toEqual(
      [],
    );
  });
});

describe("applyColumnMap", () => {
  const exported = [
    ["Informe de facturas"],
    ["Num", "Fecha", "Cliente", "Subtotal", "IVA", "Retención", "Total"],
    ["F-1", "15/01/2026", "Acme S.L.", "1.000,00", "210,00", "-150,00", "1.060,00"],
    ["F-2", "16/01/2026", "Beta S.L.", "33,33", "3,33", "", "36,66"],
    ["", "", "", "", "", "", ""],
  ];
  const map = {
    Número: 0,
    "Fecha factura": 1,
    "Cliente - Nombre o Razón Social": 2,
    "Concepto - Total base imponible": 3,
    "Concepto - Cuota IVA": 4,
    "Concepto - Cuota Retención": 5,
  };

  it("rewrites the rows under the template's header, keeping their numbers", () => {
    const [title, header, ...rows] = applyColumnMap("sales", exported, map);
    expect(title).toEqual([]);
    expect(header).toEqual(IMPORT_COLUMNS.sales);
    expect(rows).toHaveLength(3);
    const first = byColumn("sales", rows[0]!);
    expect(first["Número"]).toBe("F-1");
    expect(first["Cliente - Nombre o Razón Social"]).toBe("Acme S.L.");
    expect(first["Notas privadas"]).toBe("");
  });

  it("takes the unit base from the line's base and the rates from their amounts", () => {
    const [, , first, second] = applyColumnMap("sales", exported, map);
    expect(byColumn("sales", first!)).toMatchObject({
      "Concepto - Base imponible unitaria": "1.000,00",
      "Concepto - Cantidad": "1",
      "Concepto - % IVA": "21",
      "Concepto - % Retención": "15",
    });
    // 3,33 over 33,33 is 9,99 %: the nearest VAT rate
    expect(byColumn("sales", second!)["Concepto - % IVA"]).toBe("10");
    expect(byColumn("sales", second!)["Concepto - % Retención"]).toBe("");
  });

  it("keeps the rates the file gives, and the bare ratio when no rate gives the amount to the cent", () => {
    const table = [
      ["Base", "% IVA", "Cuota"],
      ["100", "4", "21"],
      ["100", "", "13"],
      ["100", "", "20,60"],
      ["1000", "", "210,04"],
    ];
    const [, given, odd, near, nearer] = applyColumnMap("sales", table, {
      "Concepto - Base imponible unitaria": 0,
      "Concepto - % IVA": 1,
      "Concepto - Cuota IVA": 2,
    });
    expect(byColumn("sales", given!)["Concepto - % IVA"]).toBe("4");
    expect(byColumn("sales", odd!)["Concepto - % IVA"]).toBe("13");
    expect(byColumn("sales", near!)["Concepto - % IVA"]).toBe("20,6");
    // Rounds to 21 when written: the import refuses it, as the amount isn't 21 % of the base
    expect(byColumn("sales", nearer!)["Concepto - % IVA"]).toBe("21");
  });

  it("starts below the header row the user picks", () => {
    const table = [
      ["Num", "Base"],
      ["F-1", "100"],
    ];
    const [header, row] = applyColumnMap("sales", table, { Número: 0 }, 0);
    expect(header).toEqual(IMPORT_COLUMNS.sales);
    expect(byColumn("sales", row!)["Número"]).toBe("F-1");
  });

  it("doesn't work out concepts for expenses", () => {
    const [, row] = applyColumnMap("expenses", [["Importe"], ["12,50"]], { Importe: 0 });
    expect(byColumn("expenses", row!)["Importe"]).toBe("12,50");
  });
});
