import { applyColumnMap } from "@cuentalibre/core";
import { describe, expect, it } from "vitest";
import { previewImport } from "./import-model";

const ctx = { isLocked: () => null };
const HEADER = [
  "Número",
  "Fecha factura",
  "Concepto - Base imponible unitaria",
  "Cliente - NIF",
  "Cliente - Nombre o Razón Social",
  "Cliente - País",
];
const sale = (number: string, taxId: string, name: string, country = "") => [
  number,
  "15/01/2026",
  "100",
  taxId,
  name,
  country,
];

describe("previewImport", () => {
  it("only creates contacts with a valid tax ID", () => {
    const preview = previewImport(
      "sales",
      [
        HEADER,
        sale("IMP-1", "", "Sin NIF S.L."),
        sale("IMP-2", "B12345675", "Letra Mal S.L."),
        sale("IMP-3", "b-22.222.228", "Bien S.L."),
        sale("IMP-4", "FR40303265045", "Paris SARL", "Francia"),
      ],
      ctx,
    );
    const errors = Object.fromEntries(preview.items.map((i) => [i.number, i.errors]));
    expect(errors["IMP-1"]).toContain("Falta el NIF del cliente «Sin NIF S.L.».");
    expect(errors["IMP-2"]).toContain("El NIF B12345675 del cliente «Letra Mal S.L.» no es válido.");
    expect(errors["IMP-3"]).not.toContainEqual(expect.stringContaining("NIF"));
    expect(errors["IMP-4"]).not.toContainEqual(expect.stringContaining("NIF"));
    expect(preview.newContacts.find((c) => c.name === "Bien S.L.")?.taxId).toBe("B22222228");
  });

  it("refuses a line whose tax amounts aren't its rates on the base, to the cent", () => {
    const exported = [
      ["Num", "Fecha", "NIF", "Cliente", "Subtotal", "IVA", "Retención"],
      ["IMP-5", "15/01/2026", "B22222228", "Bien S.L.", "100,00", "20,60", ""],
      ["IMP-6", "15/01/2026", "B22222228", "Bien S.L.", "1000,00", "210,04", ""],
      ["IMP-7", "15/01/2026", "B22222228", "Bien S.L.", "1000,00", "210,00", "-150,00"],
    ];
    const map = {
      Número: 0,
      "Fecha factura": 1,
      "Cliente - NIF": 2,
      "Cliente - Nombre o Razón Social": 3,
      "Concepto - Total base imponible": 4,
      "Concepto - Cuota IVA": 5,
      "Concepto - Cuota Retención": 6,
    };
    const preview = previewImport("sales", applyColumnMap("sales", exported, map), ctx);
    const byNumber = Object.fromEntries(preview.items.map((i) => [i.number, i]));
    expect(byNumber["IMP-5"]!.errors).toContain("Tipo de IVA no válido en la fila 2: «20,6».");
    expect(byNumber["IMP-6"]!.errors).toContain("En la fila 3 la cuota de IVA (210,04) no es el 21 % de la base (1000).");
    expect(byNumber["IMP-7"]!.errors).toEqual([]);
    expect(byNumber["IMP-7"]!.total).toBe(106000);
  });
});
