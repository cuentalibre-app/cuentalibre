import { addDays } from "@cuentalibre/core";
import { SALES_STATUSES_BY_KIND, type Contact, type SalesDocument, type SalesKind } from "@cuentalibre/contracts";
import { t } from "@/i18n";

/*
 * A made-up document to preview a template with: the organization's own header and
 * logo, a sample client and a few lines, so every part of the layout shows.
 */

export function sampleClient(): Contact {
  return {
    id: "sample-client",
    name: t("sales.sampleDocument.client"),
    taxId: "B12345674",
    address: t("sales.sampleDocument.address"),
    postalCode: "28013",
    city: "Madrid",
    province: "Madrid",
    country: "España",
    email: "facturas@ejemplo.es",
  };
}

export function sampleDocument(kind: SalesKind, issuedOn: string): SalesDocument {
  const line = (n: number, concept: string, unitPrice: number, quantity: number) => ({
    id: `sample-line-${n}`,
    concept,
    unitPrice,
    quantity,
    discount: 0,
    vatRate: 0.21,
  });
  return {
    id: "sample",
    kind,
    number: kind === "invoice" ? `${issuedOn.slice(0, 4)}-0001` : null,
    series: "normal",
    clientId: "sample-client",
    issuedOn,
    dueOn: kind === "deliveryNote" ? null : addDays(issuedOn, 30),
    incomeType: "705",
    withholding: "professional",
    operationType: "national",
    operationOn: null,
    cashBasis: false,
    rental: false,
    lines: [
      line(1, t("sales.sampleDocument.design"), 1_200, 1),
      line(2, t("sales.sampleDocument.consulting"), 65, 8),
      line(3, t("sales.sampleDocument.hosting"), 15, 12),
    ],
    status: SALES_STATUSES_BY_KIND[kind][0]!,
    // Titled, so it reads as a placeholder for the user's own notes, and shows the note title settings
    noteBlocks: [{ id: "sample-note", title: t("sales.sampleDocument.noteTitle"), text: t("sales.sampleDocument.note") }],
    publicNotes: "",
    privateNotes: "",
  };
}
