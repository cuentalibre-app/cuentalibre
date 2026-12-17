import { t } from "@/i18n";
import {
  SPAIN,
  WITHHOLDING_RATES,
  cents,
  countryFromVatPrefix,
  findSupplierByTaxId,
  invoiceTotals,
  isDuplicateExpense,
  isDuplicatePurchase,
  isSupportedDate,
  newId,
  type Period,
} from "@cuentalibre/core";
import type {
  Attachment,
  Contact,
  Expense,
  ExpenseType,
  PurchaseExtraction,
  PurchaseInvoice,
} from "@cuentalibre/contracts";
import { fromDraft, toDraft } from "@/features/contacts/contact-draft";
import { linesError, toLines } from "@/features/sales/document-editor";
import { expenseIdentity } from "./expenses-model";
import {
  betterForm,
  contactFromDraft,
  draftTotal,
  expenseFlags,
  invoiceFlags,
  linesFromDraft,
  totalDiffers,
  withholdingKindOf,
} from "./reading-model";

/*
 * Bringing in many received invoices or receipts read with AI at once. Each
 * reading becomes the record the form would save, or the reason it needs the
 * form: nothing is saved until the user confirms, and a reading that needs a
 * second look opens in the usual form instead.
 */

export type BulkKind = "invoice" | "expense";

/** Received invoices take this account unless the supplier's history or the reading says otherwise. */
const DEFAULT_INVOICE_TYPE: ExpenseType = "600";
const DEFAULT_EXPENSE_TYPE: ExpenseType = "629";

/** Why a reading can't be saved as it is. `flag` carries the field check's own message. */
export type BulkProblem =
  | { code: "flag"; message: string }
  | { code: "otherKind" }
  | { code: "currency"; currency: string }
  | { code: "foreign" }
  | { code: "operation" }
  | { code: "concept" }
  | { code: "number" }
  | { code: "total" }
  | { code: "date" }
  | { code: "duplicate" }
  | { code: "locked"; period: Period };

/** The form field a problem asks to check, as its `data-field`; none when the reading's own marks already say. */
export function problemField(problem: BulkProblem, kind: BulkKind): string | null {
  switch (problem.code) {
    case "foreign":
    case "operation":
      return "operationType";
    case "duplicate":
    case "number":
      return "number";
    case "locked":
      return kind === "invoice" ? "bookedOn" : "date";
    case "date":
      return kind === "invoice" ? "issuedOn" : "date";
    case "concept":
      return kind === "invoice" ? "lines" : "concept";
    default:
      return null;
  }
}

export interface BulkItem {
  attachment: Attachment;
  extraction: PurchaseExtraction;
}

export type BulkPlan =
  | { ready: true; invoice: PurchaseInvoice; expense?: never; newSupplier?: Contact }
  | { ready: true; expense: Expense; invoice?: never; newSupplier?: never }
  | { ready: false; problem: BulkProblem; invoice?: never; expense?: never; newSupplier?: never };

export interface BulkContext {
  purchases: PurchaseInvoice[];
  expenses: Expense[];
  suppliers: Contact[];
  /** The closed quarter a date falls in, if any. */
  lockedQuarterOf: (isoDate: string) => Period | null;
  /** How a receipt is paid when its supplier names no method: most are paid on the spot, as in the expense form. */
  paymentMethodId: string;
  /** Makes IDs; tests pass a predictable one. */
  makeId?: () => string;
}

/**
 * What each reading would save, in order. Readings earlier in the batch count as
 * registered for the duplicate check, and invoices from the same new supplier
 * share one new contact.
 */
export function planBatch(kind: BulkKind, items: BulkItem[], ctx: BulkContext): BulkPlan[] {
  const purchases = [...ctx.purchases];
  const expenses = [...ctx.expenses];
  const suppliers = [...ctx.suppliers];
  return items.map((item) => {
    const plan =
      kind === "invoice"
        ? planInvoice(item, { ...ctx, purchases, suppliers })
        : planExpense(item, { ...ctx, expenses, suppliers });
    if (plan.ready && plan.invoice) purchases.push(plan.invoice);
    if (plan.ready && plan.expense) expenses.push(plan.expense);
    if (plan.ready && plan.newSupplier) suppliers.push(plan.newSupplier);
    return plan;
  });
}

const notReady = (problem: BulkProblem): BulkPlan => ({ ready: false, problem });

/** The supplier with the reading's tax ID: the one the server matched, or one new in this batch. */
function knownSupplier({ extraction }: BulkItem, suppliers: Contact[]): Contact | undefined {
  const matched = extraction.supplierId && suppliers.find((s) => s.id === extraction.supplierId);
  if (matched) return matched;
  const taxId = extraction.draft.supplier.taxId.trim();
  return taxId ? findSupplierByTaxId(taxId, suppliers) : undefined;
}

/** Problems every reading shares: another currency, or a date that can't be booked. */
function commonProblem({ extraction }: BulkItem, date: string | null, ctx: BulkContext): BulkProblem | null {
  const currency = extraction.draft.currency.trim().toUpperCase();
  if (currency && currency !== "EUR") return { code: "currency", currency };
  if (!date || !isSupportedDate(date)) return { code: "date" };
  const locked = ctx.lockedQuarterOf(date);
  return locked ? { code: "locked", period: locked } : null;
}

export function planInvoice(item: BulkItem, ctx: BulkContext): BulkPlan {
  const { draft, issues } = item.extraction;
  const makeId = ctx.makeId ?? newId;
  if (betterForm(draft, "invoice") === "expense") return notReady({ code: "otherKind" });

  const known = knownSupplier(item, ctx.suppliers);
  const flags = invoiceFlags(issues, Boolean(known));
  const flag = Object.values(flags)[0];
  if (flag) return notReady({ code: "flag", message: flag });
  const common = commonProblem(item, draft.issuedOn, ctx);
  if (common) return notReady(common);

  // A foreign VAT number read without its country still says where the supplier is
  const read = {
    ...draft.supplier,
    country: draft.supplier.country.trim() || countryFromVatPrefix(draft.supplier.taxId) || "",
  };
  const supplier =
    known ??
    (read.name.trim() && read.taxId.trim()
      ? fromDraft("supplier", { ...toDraft(undefined), ...contactFromDraft(read) }, makeId())
      : undefined);
  if (!supplier) return notReady({ code: "flag", message: t("purchases.bulkReading.planInvoice.readSupplier") });
  // Intra-EU, imports and reverse charge need their operation type chosen in the form
  if ((supplier.country || SPAIN) !== SPAIN) return notReady({ code: "foreign" });

  const last = ctx.purchases
    .filter((p) => p.supplierId === supplier.id && !p.asset)
    .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))[0];
  if (last && last.operationType !== "national") return notReady({ code: "operation" });

  // What the form asks of every invoice: its number and a described concept per line
  if (!draft.number.trim()) return notReady({ code: "number" });
  const drafts = linesFromDraft(draft);
  if (drafts.length === 0) return notReady({ code: "flag", message: t("purchases.bulkReading.planInvoice.read") });
  if (!draft.concept.trim()) return notReady({ code: "concept" });
  const linesProblem = linesError(drafts);
  if (linesProblem) return notReady({ code: "flag", message: linesProblem });
  const lines = toLines(drafts);
  const withholding = draft.withholding ? withholdingKindOf(draft.withholding.rate) : "none";
  // The form compares the totals as it goes; here nobody would see them differ
  if (
    draft.total !== null &&
    totalDiffers(draft.total, invoiceTotals(lines, WITHHOLDING_RATES[withholding]).total, lines.length)
  )
    return notReady({ code: "total" });
  const issuedOn = draft.issuedOn!;
  const invoice: PurchaseInvoice = {
    id: makeId(),
    supplierId: supplier.id,
    number: draft.number.trim(),
    issuedOn,
    bookedOn: issuedOn,
    dueOn: draft.dueOn,
    expenseType: last?.expenseType ?? draft.expenseType ?? DEFAULT_INVOICE_TYPE,
    imputation: last?.imputation ?? 100,
    vatImputation: last?.vatImputation ?? null,
    withholding,
    operationType: "national",
    operationOn: null,
    cashBasis: false,
    rental: false,
    lines,
    payments: [],
    privateNotes: "",
    attachments: [item.attachment],
  };
  if (isDuplicatePurchase(invoice, ctx.purchases)) return notReady({ code: "duplicate" });
  return { ready: true, invoice, newSupplier: known ? undefined : supplier };
}

export function planExpense(item: BulkItem, ctx: BulkContext): BulkPlan {
  const { draft, issues } = item.extraction;
  const makeId = ctx.makeId ?? newId;
  if (betterForm(draft, "expense") === "invoice") return notReady({ code: "otherKind" });

  const supplier = knownSupplier(item, ctx.suppliers);
  const flags = expenseFlags(issues, draft, Boolean(supplier));
  const flag = Object.values(flags)[0];
  if (flag) return notReady({ code: "flag", message: flag });
  const common = commonProblem(item, draft.issuedOn, ctx);
  if (common) return notReady(common);

  const name = draft.supplier.name.trim();
  const concept = draft.concept.trim() || name;
  if (!concept) return notReady({ code: "concept" });
  const amount = draftTotal(draft) ?? cents(0);
  if (amount <= 0) return notReady({ code: "flag", message: t("purchases.bulkReading.planExpense.readAmount") });

  const last = supplier
    ? ctx.expenses.filter((e) => e.supplierId === supplier.id).sort((a, b) => b.date.localeCompare(a.date))[0]
    : undefined;
  const date = draft.issuedOn!;
  const expense: Expense = {
    id: makeId(),
    date,
    number: draft.number.trim(),
    concept,
    amount,
    expenseType: last?.expenseType ?? draft.expenseType ?? DEFAULT_EXPENSE_TYPE,
    imputation: last?.imputation ?? 100,
    supplierId: supplier?.id ?? null,
    otherPayee: !supplier && name ? { name, taxId: draft.supplier.taxId.trim().toUpperCase() } : undefined,
    // As in the form: the supplier's own method first
    payment: { date, paymentMethodId: supplier?.paymentMethodId || ctx.paymentMethodId },
    rental: false,
    privateNotes: "",
    attachments: [item.attachment],
  };
  if (isDuplicateExpense(expenseIdentity(expense), ctx.expenses.map(expenseIdentity)))
    return notReady({ code: "duplicate" });
  return { ready: true, expense };
}
