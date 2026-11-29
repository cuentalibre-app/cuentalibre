import type { PurchaseExtraction } from "@cuentalibre/contracts";
import { cents, toIsoDate } from "@cuentalibre/core";
import { initialSuppliers } from "@/mocks/contacts";
import type { Backend } from "./backend";

/*
 * The backend of the demo. Data lives only in memory and every change is
 * accepted; a few server features are imitated so the demo shows them.
 */

const READING_DELAY_MS = 1200;

/** Any PDF or photo "reads" as this month's invoice from the sample coworking. */
async function extractPurchase(): Promise<PurchaseExtraction> {
  await new Promise((resolve) => setTimeout(resolve, READING_DELAY_MS));
  const supplier = initialSuppliers[0]!;
  const issuedOn = toIsoDate(new Date());
  return {
    draft: {
      kind: "invoice",
      supplier: {
        name: supplier.name,
        taxId: supplier.taxId,
        address: supplier.address ?? "",
        postalCode: supplier.postalCode ?? "",
        city: supplier.city ?? "",
        country: supplier.country ?? "España",
      },
      number: `LN-${issuedOn.slice(0, 7)}-118`,
      issuedOn,
      dueOn: null,
      concept: "Puesto fijo en coworking",
      currency: "EUR",
      vatBreakdown: [{ rate: 0.21, base: cents(25000), vat: cents(5250), surchargeRate: 0, surcharge: cents(0) }],
      withholding: null,
      total: cents(30250),
      expenseType: null,
    },
    supplierId: supplier.id,
    issues: [],
    source: "text",
  };
}

export const demoBackend = {
  send: () => Promise.resolve(),
  extractPurchase,
} satisfies Backend;

/** Server features the demo leaves out on purpose: their screens say they need an account. */
const notInDemo = [
  "upload",
  "fileUrl",
  "files",
  "sendEmail",
  "emailsOf",
  "emailSender",
  "apiKeys",
  "billing",
  "extractionUsage",
  "helpChat",
  "members",
] as const satisfies readonly (keyof Backend)[];

// Fails typecheck when Backend gains a feature the demo hasn't decided on: imitate it above or list it in notInDemo.
type Undecided = Exclude<keyof Backend, keyof typeof demoBackend | (typeof notInDemo)[number]>;
export const demoCoversBackend: [Undecided] extends [never] ? true : Undecided = true;
