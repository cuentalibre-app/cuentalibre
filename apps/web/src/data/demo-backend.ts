import { initialSuppliers } from "@/mocks/contacts";
import { SAMPLE_FILE, initialPurchaseInvoices } from "@/mocks/purchases";
import { sampleInvoicePdf } from "@/mocks/sample-invoice-pdf";
import { initialProfile } from "@/mocks/settings";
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
 * The sample received invoices' PDFs, drawn the first time one is asked for. Files
 * picked in the demo are opened from the tab's own copy and never get here.
 */
function sampleFileUrl(id: string): string {
  const cached = sampleUrls.get(id);
  if (cached) return cached;
  const doc = initialPurchaseInvoices.find((p) => `${SAMPLE_FILE}${p.id}` === id);
  const supplier = doc && initialSuppliers.find((s) => s.id === doc.supplierId);
  if (!doc || !supplier) return "";
  const pdf = sampleInvoicePdf(doc, supplier, initialProfile);
  const url = URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" }));
  sampleUrls.set(id, url);
  return url;
}

/** Server features the demo doesn't have. */
const notInDemo = [
  "upload",
  "files",
  "sendEmail",
  "emailsOf",
  "emailSender",
  "apiKeys",
  "billing",
  "extractPurchase",
  "extractionUsage",
  "helpChat",
  "members",
] as const satisfies readonly (keyof Backend)[];

// Fails typecheck when Backend gains a feature the demo hasn't decided on: add it to demoBackend or to notInDemo.
type Undecided = Exclude<keyof Backend, keyof typeof demoBackend | (typeof notInDemo)[number]>;
export const demoCoversBackend: [Undecided] extends [never] ? true : Undecided = true;
