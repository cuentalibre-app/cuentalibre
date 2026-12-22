import { expect, it } from "vitest";
import { cents } from "./money";
import { chainVerifactuInvoice, verifactuAmount, verifactuQrUrl, verifactuTimestamp } from "./verifactu-chain";

const first = {
  issuer: { taxId: "89890001K", name: "Test" },
  number: "12345678/G33",
  issuedOn: "2024-01-01",
  invoiceType: "F1",
  totalTax: cents(1235),
  total: cents(12345),
  issuedAt: new Date("2024-01-01T18:20:30Z"),
} as const;

it("matches the AEAT examples of registering and voiding byte for byte", async () => {
  const link = await chainVerifactuInvoice(first, null);
  expect(link.hash).toBe("3C464DAF61ACB827C65FDA19F352A4E3BDC2C640E9E9FC4CC058073F38F12F60");
  const next = await chainVerifactuInvoice(
    { ...first, number: "12345679/G34", issuedAt: new Date("2024-01-01T18:20:35Z") },
    { taxId: first.issuer.taxId, number: first.number, issuedOn: first.issuedOn, hash: link.hash },
  );
  expect(next.hash).toBe("F7B94CFD8924EDFF273501B01EE5153E4CE8F259766F88CF6ACB8935802A2B97");
  const voided = { ...first, number: "12345679/G34" };
  const last = await chainVerifactuInvoice(
    { ...voided, issuedAt: new Date("2024-01-01T18:20:40Z") },
    { taxId: first.issuer.taxId, number: voided.number, issuedOn: first.issuedOn, hash: next.hash },
    true,
  );
  expect(last.hash).toBe("177547C0D57AC74748561D054A9CEC14B4C4EA23D1BEFD6F2E69E3A388F90C68");
});
it("distinguishes the two 02:30s in Madrid and encodes the QR fields", () => {
  expect(verifactuTimestamp(new Date("2026-10-25T00:30:00Z"))).toBe("2026-10-25T02:30:00+02:00");
  expect(verifactuTimestamp(new Date("2026-10-25T01:30:00Z"))).toBe("2026-10-25T02:30:00+01:00");
  expect(verifactuAmount(cents(-1))).toBe("-0.01");
  expect(verifactuQrUrl({ ...first, number: "12345678&G33" }, "test")).toBe(
    "https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=89890001K&numserie=12345678%26G33&fecha=01-01-2024&importe=123.45",
  );
  expect(verifactuQrUrl(first, "production")).toContain("https://www2.agenciatributaria.gob.es/");
});
