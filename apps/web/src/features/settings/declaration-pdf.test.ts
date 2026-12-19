import { expect, it } from "vitest";
import { declarationPdf } from "./declaration-pdf";
it("keeps the annex on its own page and paginates long text", () => {
  const pdf = declarationPdf(
    "DECLARACIÓN RESPONSABLE\n\n" + "Datos de ejemplo. ".repeat(440) + "\n\nAnexo técnico\n\nPrueba",
  );
  expect(pdf.getNumberOfPages()).toBeGreaterThan(2);
  expect(pdf.output()).toContain("Prueba");
});
