import { describe, expect, it } from "vitest";
import { parseCsv } from "./xlsx";

describe("parseCsv", () => {
  it("tells the separator by the header under a title", () => {
    expect(parseCsv("Informe de facturas\nNum,Fecha,Base\nF-1,15/01/2026,100")).toEqual([
      ["Informe de facturas"],
      ["Num", "Fecha", "Base"],
      ["F-1", "15/01/2026", "100"],
    ]);
  });

  it("keeps decimal commas in a file separated by semicolons", () => {
    expect(parseCsv("Num;Base;IVA\nF-1;1.000,00;210,00")).toEqual([
      ["Num", "Base", "IVA"],
      ["F-1", "1.000,00", "210,00"],
    ]);
  });

  it("doesn't count separators inside quotes", () => {
    expect(parseCsv('Num;Concepto;Base\nF-1;"Papel, tinta, carpetas, sobres";10,00')).toEqual([
      ["Num", "Concepto", "Base"],
      ["F-1", "Papel, tinta, carpetas, sobres", "10,00"],
    ]);
  });
});
