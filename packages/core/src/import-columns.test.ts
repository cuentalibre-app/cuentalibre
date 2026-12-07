import { describe, expect, it } from "vitest";
import { IMPORT_COLUMNS, applyColumnMap, matchingColumns, missingColumns } from "./import-columns";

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

  it("keeps the rates the file gives and leaves an odd rate as it is", () => {
    const table = [
      ["Base", "% IVA", "Cuota"],
      ["100", "4", "21"],
      ["100", "", "13"],
    ];
    const [, given, odd] = applyColumnMap("sales", table, {
      "Concepto - Base imponible unitaria": 0,
      "Concepto - % IVA": 1,
      "Concepto - Cuota IVA": 2,
    });
    expect(byColumn("sales", given!)["Concepto - % IVA"]).toBe("4");
    expect(byColumn("sales", odd!)["Concepto - % IVA"]).toBe("13");
  });

  it("doesn't work out concepts for expenses", () => {
    const [, row] = applyColumnMap("expenses", [["Importe"], ["12,50"]], { Importe: 0 });
    expect(byColumn("expenses", row!)["Importe"]).toBe("12,50");
  });
});
