import { describe, expect, it } from "vitest";
import { csvText, csvTextField, parseCsv, plainText } from "./xlsx";

describe("csvTextField", () => {
  it("keeps formula-like text as text", () => {
    expect(csvTextField("=SUM(A1:A2)")).toBe(`"'=SUM(A1:A2)"`);
    expect(csvTextField("+2+2")).toBe(`"'+2+2"`);
    expect(csvTextField("-2+3")).toBe(`"'-2+3"`);
    expect(csvTextField("@SUM(A1:A2)")).toBe(`"'@SUM(A1:A2)"`);
    expect(csvTextField(" =2+5")).toBe(`"' =2+5"`);
    expect(csvTextField("\t=2+5")).toBe(`"'\t=2+5"`);
  });

  it("leaves ordinary text alone, separators and quotes included", () => {
    expect(csvTextField("Factura 2026-001")).toBe(`"Factura 2026-001"`);
    expect(csvTextField("Pan; vino")).toBe(`"Pan; vino"`);
    expect(csvTextField('Dijo "hola"')).toBe(`"Dijo ""hola"""`);
    expect(csvTextField("línea uno\nlínea dos")).toBe(`"línea uno\nlínea dos"`);
    expect(csvTextField("")).toBe(`""`);
  });
});

describe("csvText", () => {
  it("keeps numeric amounts as numbers, negative ones too", () => {
    const sheet = {
      name: "Ventas",
      header: ["Concepto", "Importe"],
      rows: [
        ["=cmd", 123.45],
        ["Devolución", -50],
      ],
    };
    expect(csvText(sheet)).toBe(`﻿"Concepto";"Importe"\r\n"'=cmd";123,45\r\n"Devolución";-50`);
  });

  it("prints date cells as text", () => {
    const sheet = { name: "Ventas", header: ["Fecha"], rows: [[{ date: "2026-02-01" }]] };
    expect(csvText(sheet)).toBe(`﻿"Fecha"\r\n"01/02/2026"`);
  });
});

describe("parseCsv", () => {
  it("tells the separator by the header under a title, without those inside quotes", () => {
    expect(parseCsv('Informe de facturas\nNum;Concepto;Base\nF-1;"Papel, tinta, sobres, cajas";10,00')).toEqual([
      ["Informe de facturas"],
      ["Num", "Concepto", "Base"],
      ["F-1", "Papel, tinta, sobres, cajas", "10,00"],
    ]);
  });

  it("isn't misled by a text with many commas, or by decimal commas", () => {
    const rows = parseCsv(
      "Fecha;Concepto;Importe\n01/01/2026;Papel, tinta, sobres, cajas, clips, grapas;125,50\n;b;1,5",
    );
    expect(rows.map((row) => row.length)).toEqual([3, 3, 3]);
    expect(parseCsv("a,b,c\n1,x;y;z;w,3")[1]).toEqual(["1", "x;y;z;w", "3"]);
  });
});

describe("plainText", () => {
  it("decodes the control characters the format escapes", () => {
    expect(plainText("Abril 2026_x000D_\n6 horas")).toBe("Abril 2026\n6 horas");
    expect(plainText("_x005F_x000D_ snake_x_case")).toBe("_x000D_ snake_x_case");
  });
});
