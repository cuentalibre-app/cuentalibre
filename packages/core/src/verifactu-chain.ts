import { centsToEuros, type Cents } from "./money";
import type { VerifactuInvoice } from "./verifactu";

// Shared by browsers and Node. Keep core independent of the DOM and Node type libraries.
declare const crypto: { subtle: { digest(algorithm: "SHA-256", data: Uint8Array): Promise<ArrayBuffer> } };
declare const TextEncoder: new () => { encode(input: string): Uint8Array };

export type VerifactuEnvironment = "production" | "test";

export const verifactuDate = (iso: string) => iso.split("-").reverse().join("-");
export const verifactuAmount = (value: Cents) => centsToEuros(value).toFixed(2);

/** Keep the offset in the fingerprint, including on the repeated hour in October. */
export function verifactuTimestamp(at: Date) {
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "longOffset",
  });
  const parts = Object.fromEntries(format.formatToParts(at).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${parts.timeZoneName!.slice(-6).replace("−", "-")}`;
}

export interface VerifactuLink {
  taxId: string;
  number: string;
  issuedOn: string;
  hash: string;
}

type HashFields = Pick<
  VerifactuInvoice,
  "issuer" | "number" | "issuedOn" | "invoiceType" | "totalTax" | "total" | "issuedAt"
>;

/** AEAT, hash specification §6. The amounts and timestamp must be identical to the XML.
 * A record that voids the invoice (RegistroAnulacion) names it with other fields and has no amounts. */
export async function chainVerifactuInvoice(invoice: HashFields, previous: VerifactuLink | null, voids = false) {
  if (
    !invoice.number.trim() ||
    [...invoice.number].length > 60 ||
    invoice.number !== invoice.number.trim() ||
    /[^ -~]|["'<>=]/u.test(invoice.number)
  )
    throw new Error("Invalid VERI*FACTU invoice number");
  const generatedAt = verifactuTimestamp(invoice.issuedAt);
  const suffix = voids ? "Anulada=" : "=";
  const input = [
    "IDEmisorFactura" + suffix + invoice.issuer.taxId,
    "NumSerieFactura" + suffix + invoice.number,
    "FechaExpedicionFactura" + suffix + verifactuDate(invoice.issuedOn),
    ...(voids
      ? []
      : [
          "TipoFactura=" + invoice.invoiceType,
          "CuotaTotal=" + verifactuAmount(invoice.totalTax),
          "ImporteTotal=" + verifactuAmount(invoice.total),
        ]),
    "Huella=" + (previous?.hash ?? ""),
    "FechaHoraHusoGenRegistro=" + generatedAt,
  ].join("&");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return { generatedAt, previous, hash };
}

export function verifactuQrUrl(
  invoice: Pick<HashFields, "issuer" | "number" | "issuedOn" | "total">,
  environment: VerifactuEnvironment,
) {
  const host = environment === "test" ? "prewww2.aeat.es" : "www2.agenciatributaria.gob.es";
  const params = Object.entries({
    nif: invoice.issuer.taxId,
    numserie: invoice.number,
    fecha: verifactuDate(invoice.issuedOn),
    importe: verifactuAmount(invoice.total),
  })
    .map(([key, value]) => key + "=" + encodeURIComponent(value))
    .join("&");
  return `https://${host}/wlpl/TIKE-CONT/ValidarQR?${params}`;
}
