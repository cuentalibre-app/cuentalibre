import { initialSuppliers } from "@/mocks/contacts";
import { BANK, initialExpenses } from "@/mocks/expenses";
import { SAMPLE_FILE, initialPurchaseInvoices } from "@/mocks/purchases";
import { sampleInvoicePdf, sampleTicketPdf } from "@/mocks/sample-pdfs";
import { initialPaymentMethods, initialProfile } from "@/mocks/settings";
import type { Backend } from "./backend";

/*
 * The backend of the demo: data lives only in memory and every change is
 * accepted. The demo has no server, so its screens show the server's features
 * as the app does and say they need an account when used, or leave them out.
 */
export const demoBackend = {
  send: () => Promise.resolve(),
  fileUrl: sampleFileUrl,
} satisfies Backend;

const sampleUrls = new Map<string, string>();

/**
 * The PDFs attached to the sample received invoices and expenses, drawn the first
 * time one is asked for. Files picked in the demo are opened from the tab's own
 * copy and never get here.
 */
function sampleFileUrl(id: string): string {
  const cached = sampleUrls.get(id);
  if (cached) return cached;
  const pdf = samplePdf(id.slice(SAMPLE_FILE.length));
  if (!pdf) return "";
  const url = URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" }));
  sampleUrls.set(id, url);
  return url;
}

function samplePdf(recordId: string): Uint8Array | undefined {
  const supplierOf = (id: string | null | undefined) => initialSuppliers.find((s) => s.id === id);
  const invoice = initialPurchaseInvoices.find((p) => p.id === recordId);
  const supplier = supplierOf(invoice?.supplierId);
  if (invoice && supplier) return sampleInvoicePdf(invoice, supplier, initialProfile);

  const expense = initialExpenses.find((e) => e.id === recordId);
  if (!expense) return undefined;
  const method = initialPaymentMethods.find((m) => m.id === expense.payment?.paymentMethodId);
  const payee = supplierOf(expense.supplierId) ?? expense.otherPayee;
  return sampleTicketPdf(expense, { payee, paidWith: method?.name }, method?.id === "bank1" ? BANK : undefined);
}
