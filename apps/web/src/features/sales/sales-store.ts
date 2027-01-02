import type { CorrectVerifactu, SalesDocument } from "@cuentalibre/contracts";
import { stockChanges } from "@cuentalibre/core";
import { createCollection } from "@/data/collection";
import { syncCollection } from "@/data/sync";
import {
  releaseDocumentStock,
  syncDocumentStock,
  takeDocumentStock,
  unitsSold,
} from "@/features/catalog/catalog-store";
import { initialSalesDocuments } from "@/mocks/sales";

/** Sales documents. Changes apply instantly and are sent to the backend (see `@/data`). */
const documents = createCollection<SalesDocument>("salesDocuments", initialSalesDocuments, { addAt: "start" });
syncCollection("salesDocuments", documents);

export function useSalesDocuments(): SalesDocument[] {
  return documents.use();
}

/** Invoices sent to be issued whose answer hasn't come: they take no stock until it does. */
const issuing = new Set<string>();

/** Changes to a document's kind or units can move stock. */
export const salesStore = {
  get: documents.get,
  all: documents.all,
  /** Drafts, quotes and delivery notes; invoices are issued. */
  add: (doc: SalesDocument) => {
    void documents.add(doc, takeDocumentStock(doc, documents.all()));
  },
  update: (id: string, changes: Partial<SalesDocument>) => {
    const before = documents.get(id);
    if (!before) return;
    const after = { ...before, ...changes };
    // The form sends every field, so what counts is whether the units differ
    const moved = after.kind !== before.kind || stockChanges(unitsSold(before), unitsSold(after)).size > 0;
    void documents.update(
      id,
      changes,
      !issuing.has(id) && moved ? takeDocumentStock(after, documents.all()) : undefined,
    );
  },
  /**
   * Issues an invoice, new or from the draft with the same ID. The number it
   * carries is a forecast: the server gives it the next one of its series and
   * freezes it. An imported invoice keeps its own number. Settles once the server has answered;
   * only then does the invoice take its stock, so a refused one (the store already rolled back)
   * leaves no stock movement behind.
   */
  issue: async (invoice: SalesDocument, { imported = false }: { imported?: boolean } = {}) => {
    issuing.add(invoice.id);
    try {
      await documents.write(invoice, [
        { type: "issue", data: invoice, ...(imported && invoice.number ? { number: invoice.number } : {}) },
      ]);
    } finally {
      issuing.delete(invoice.id);
    }
    // As it is now, with whatever changed while the answer came
    const issued = documents.get(invoice.id);
    if (issued?.kind === "invoice") syncDocumentStock(issued, documents.all());
  },

  /** Settles once the server has answered. */
  async correct(doc: SalesDocument, changes: CorrectVerifactu["changes"]) {
    if (!doc.verifactu?.correction) return;
    const {
      id,
      verifactu: { revision },
    } = doc;
    await documents.write(
      {
        ...doc,
        ...("void" in changes && { status: "voided" as const }),
        // The invoice names the corrected recipient, like the record sent to the AEAT
        ...("recipient" in changes && doc.issued
          ? { issued: { ...doc.issued, client: { ...doc.issued.client, ...changes.recipient } } }
          : {}),
        verifactu: {
          revision: revision + 1,
          hasResponse: doc.verifactu.hasResponse,
          status: "pending",
          generatedAt: new Date().toISOString(),
          qrUrl: doc.verifactu.qrUrl,
        },
      },
      [{ type: "correctVerifactu", id, revision, changes }],
    );
  },
  /** Voids an invoice the AEAT refused as a duplicate. Answers whether the server took it: only then does it give its stock back. */
  async voidInvoice(doc: SalesDocument) {
    await salesStore.correct(doc, { void: true });
    const voided = documents.get(doc.id)?.status === "voided";
    if (voided) releaseDocumentStock(doc, documents.all());
    return voided;
  },
  async remove(id: string) {
    const doc = documents.get(id);
    if (!doc) return;
    await documents.remove(id);
    if (!documents.get(id)) releaseDocumentStock(doc, documents.all());
  },
};
