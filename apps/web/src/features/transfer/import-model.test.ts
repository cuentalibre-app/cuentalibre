import { applyColumnMap, matchingColumns } from "@cuentalibre/core";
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
    expect(byNumber["IMP-6"]!.errors).toContain(
      "En la fila 3 la cuota de IVA (210,04) no es el 21 % de la base (1000).",
    );
    expect(byNumber["IMP-7"]!.errors).toEqual([]);
    expect(byNumber["IMP-7"]!.total).toBe(106000);
  });

  it("warns when the file's taxes add up differently from the invoice's", () => {
    const header = [
      "Número",
      "Fecha factura",
      "Cliente - NIF",
      "Cliente - Nombre o Razón Social",
      "Concepto - Base imponible unitaria",
      "Concepto - % IVA",
      "Concepto - Cuota IVA",
    ];
    // Ten lines of 0,99 € with 0,21 € of VAT each: 2,10 € in the file, 2,08 € on the summed base
    const lines = Array.from({ length: 10 }, () => [
      "IMP-8",
      "15/01/2026",
      "B22222228",
      "Bien S.L.",
      "0,99",
      "21",
      "0,21",
    ]);
    const [item] = previewImport("sales", [header, ...lines], ctx).items;
    expect(item!.errors).toEqual([]);
    expect(item!.warnings).toContain("La cuota de IVA del archivo (2,10) no coincide con la que se guardará (2,08).");
  });

  it("works out a template file's missing VAT rate from its amount", () => {
    const header = [
      "Número",
      "Fecha factura",
      "Cliente - NIF",
      "Concepto - Base imponible unitaria",
      "Concepto - Cuota IVA",
    ];
    const table = [
      [...header, "Cliente - Nombre o Razón Social"],
      ["IMP-9", "15/01/2026", "B22222228", "100", "10", "Bien S.L."],
    ];
    const [item] = previewImport(
      "sales",
      applyColumnMap("sales", table, matchingColumns("sales", table[0]!), 0),
      ctx,
    ).items;
    expect(item!.total).toBe(11000);
  });
});
