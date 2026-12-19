import { verifactuIdentity } from "@cuentalibre/core";
import type { ActivationStatus, ActivationAction } from "@cuentalibre/contracts";
import { normalizeTaxId, viesNumber, viesVatNumber } from "@cuentalibre/core";
import type { ViesCheck, ViesCheckRequest } from "@cuentalibre/contracts";
import { initialClients, initialSuppliers } from "@/mocks/contacts";
import { BANK, initialExpenses } from "@/mocks/expenses";
import { SAMPLE_FILE, initialPurchaseInvoices } from "@/mocks/purchases";
import { sampleInvoicePdf, sampleTicketPdf } from "@/mocks/sample-pdfs";
import { initialPaymentMethods, initialProfile } from "@/mocks/settings";
import { ApiError } from "./api";
import type { Backend } from "./backend";

/*
 * The backend of the demo: data lives only in memory and every change is
 * accepted. The demo has no server, so its screens show the server's features
 * as the app does and say they need an account when used, or leave them out.
 */
export const demoBackend = {
  send: () => Promise.resolve(),
  fileUrl: sampleFileUrl,
  checkVies: demoViesCheck,
  activation: demoActivation,
  // Issuing asks for confirmation once VERI*FACTU is activated in the demo's settings
  canIssue: () => Promise.resolve({ allowed: true, verifactu: demoState === "active" }),
} satisfies Backend;

/**
 * VIES as the demo sees it: every well-formed number is registered, and the
 * sample contacts' numbers give their name and address, as many member states do.
 */
function demoViesCheck({ taxId, country }: ViesCheckRequest): Promise<ViesCheck> {
  const number = viesNumber(taxId, country);
  if (!number) return Promise.reject(new ApiError(400, "not_eu_vat_number", "Not an EU VAT number."));
  const vatNumber = viesVatNumber(number);
  const sample = [...initialClients, ...initialSuppliers].find((c) => normalizeTaxId(c.taxId) === vatNumber);
  return new Promise((resolve) =>
    setTimeout(
      () =>
        resolve({
          vatNumber,
          checkedAt: new Date().toISOString(),
          valid: true,
          ...(sample && { name: sample.name.toUpperCase() }),
          ...(sample?.address && {
            address: [sample.address, [sample.postalCode, sample.city].filter(Boolean).join(" ")]
              .join(", ")
              .toUpperCase(),
          }),
        }),
      600,
    ),
  );
}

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

let demoState: ActivationStatus["state"] = "inactive";
async function demoActivation(input?: ActivationAction): Promise<ActivationStatus> {
  const { settingsStore } = await import("@/features/settings/settings-store");
  const { profile, tax } = settingsStore.get();
  if (input) demoState = input.action === "activate" ? "active" : input.action === "request" ? "pending" : "inactive";
  return {
    organizationId: "demo",
    issuer: verifactuIdentity(profile),
    region: tax.region,
    proxy: { name: "cuentalibre", taxId: "B12345674" },
    revision: null,
    state: demoState,
    ready: demoState === "pending",
    reviewed: demoState !== "inactive",
    declared: true,
    exit: null,
    notified: false,
    test: true,
  };
}
