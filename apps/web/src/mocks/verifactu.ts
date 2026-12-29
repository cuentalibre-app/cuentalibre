import {
  WITHHOLDING_RATES,
  invoiceTotals,
  verifactuAmounts,
  verifactuIdentity,
  verifactuQrUrl,
} from "@cuentalibre/core";
import type { SalesDocument, VerifactuState } from "@cuentalibre/contracts";
import { initialClients } from "./contacts";
import { initialProfile } from "./settings";

/** The sample business sends its invoices with VERI*FACTU since the fourth quarter of 2026. Made up. */
const SINCE = "2026-10-01";
export const SAMPLE_CERTIFICATE_EXPIRY = "2028-03-14T10:00:00.000Z";

/** The sample client whose name isn't the one the AEAT has for its NIF. */
export const UNIDENTIFIED_CLIENT = initialClients.find((client) => client.id === "c4")!;

/** What the AEAT answered to each sample record; the rest were accepted. */
const answers: Record<string, Partial<VerifactuState>> = {
  "2026-0050": {
    status: "rejected",
    csv: undefined,
    code: "1110",
    description: "El NIF no está identificado en el censo de la AEAT.",
    correction: { target: "recipient", name: UNIDENTIFIED_CLIENT.name, taxId: UNIDENTIFIED_CLIENT.taxId },
  },
  "2026-0049": {
    status: "warnings",
    code: "2004",
    description: "La fecha y hora de generación del registro no es la actual.",
    correction: { target: "resend" },
  },
};

/** The sample invoice as the server keeps it once its record was sent to the AEAT. */
export function registered(doc: SalesDocument): SalesDocument {
  const client = initialClients.find(({ id }) => id === doc.clientId);
  const totals = invoiceTotals(doc.lines, WITHHOLDING_RATES[doc.withholding], doc.supplies);
  const amounts = verifactuAmounts(totals);
  if (!doc.number || doc.issuedOn < SINCE || !client || !amounts) return doc;
  const { name, taxId, address, postalCode, city, province, country } = client;
  const invoice = { issuer: verifactuIdentity(initialProfile), number: doc.number, issuedOn: doc.issuedOn };
  return {
    ...doc,
    issued: { client: { name, taxId, address, postalCode, city, province, country }, totals },
    verifactu: {
      revision: 0,
      generatedAt: `${doc.issuedOn}T09:30:00+01:00`,
      qrUrl: verifactuQrUrl({ ...invoice, total: amounts.total }, "test"),
      hasResponse: true,
      status: "accepted",
      csv: `A-DEMO${doc.number.replace("-", "")}`,
      ...answers[doc.number],
    },
  };
}
