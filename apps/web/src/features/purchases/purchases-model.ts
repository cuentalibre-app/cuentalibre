import type { ParseKeys } from "i18next";
import { localizedOption, sourceT, t, type LocalizedOption, type LocalizedOptionGroup } from "@/i18n";
import {
  ASSET_CATEGORIES,
  WITHHOLDING_RATES,
  amortizableValue,
  amountOutstanding,
  cents,
  deductibleAmounts,
  invoiceTotals,
  isOverdue,
  paymentStatus,
  type AmortizationMethod,
  type AmortizedAsset,
  type AssetCategory,
  type AssetCondition,
  type Cents,
  type DeductibleAmounts,
  type InvoiceTotals,
  type PurchaseOperationType,
} from "@cuentalibre/core";
import type { Contact, ExpenseType, PurchaseInvoice } from "@cuentalibre/contracts";
import type { BadgeProps } from "@cuentalibre/ui/components/badge";
import { contactsStore } from "@/features/contacts/contacts-store";

export const PURCHASES_PATH = "/compras/facturas";
export const NEW_PURCHASE_PATH = "/compras/facturas/nueva";
export const ASSETS_PATH = "/compras/bienes-de-inversion";
export const NEW_ASSET_PATH = "/compras/bienes-de-inversion/nuevo";

/** Edit form of a received invoice, or of an investment good. */
export const purchasePath = (doc: Pick<PurchaseInvoice, "id" | "asset">) =>
  `${doc.asset ? ASSETS_PATH : PURCHASES_PATH}/${doc.id}`;

/** What the list shows: the payment status, with "overdue" derived from the due date. */
export type PurchaseStatus = "pending" | "partial" | "paid" | "overdue";

export const PURCHASE_STATUS: Record<
  PurchaseStatus,
  { label: string; sourceLabel: string; tone: BadgeProps["tone"]; hint: string }
> = {
  pending: {
    get label() {
      return t("common.pending");
    },
    get sourceLabel() {
      return sourceT("common.pending");
    },
    tone: "primary",
    get hint() {
      return t("purchases.purchases.purchaseStatus.pendingHint");
    },
  },
  partial: {
    get label() {
      return t("purchases.purchases.purchaseStatus.partialLabel");
    },
    get sourceLabel() {
      return sourceT("purchases.purchases.purchaseStatus.partialLabel");
    },
    tone: "warning",
    get hint() {
      return t("purchases.purchases.purchaseStatus.partialHint");
    },
  },
  paid: {
    get label() {
      return t("purchases.purchases.purchaseStatus.paidLabel");
    },
    get sourceLabel() {
      return sourceT("purchases.purchases.purchaseStatus.paidLabel");
    },
    tone: "success",
    get hint() {
      return t("purchases.purchases.purchaseStatus.paidHint");
    },
  },
  overdue: {
    get label() {
      return t("purchases.purchases.purchaseStatus.overdueLabel");
    },
    get sourceLabel() {
      return sourceT("purchases.purchases.purchaseStatus.overdueLabel");
    },
    tone: "danger",
    get hint() {
      return t("purchases.purchases.purchaseStatus.overdueHint");
    },
  },
};

export const PURCHASE_STATUS_ORDER: PurchaseStatus[] = ["pending", "partial", "overdue", "paid"];

export function purchaseTotals(doc: Pick<PurchaseInvoice, "lines" | "withholding">): InvoiceTotals {
  return invoiceTotals(doc.lines, WITHHOLDING_RATES[doc.withholding]);
}

export function purchaseStatus(doc: PurchaseInvoice, today: Date): PurchaseStatus {
  const { total } = purchaseTotals(doc);
  const status = paymentStatus(
    total,
    doc.payments.map((p) => p.amount),
  );
  if (status !== "paid" && isOverdue(doc.dueOn, false, today)) return "overdue";
  return status;
}

export function outstanding(doc: PurchaseInvoice): Cents {
  return amountOutstanding(
    purchaseTotals(doc).total,
    doc.payments.map((p) => p.amount),
  );
}

/**
 * Deductible base and VAT after the imputation percentages. An investment good's VAT is
 * deducted at once, but its base is no expense: it counts through its amortization.
 */
export function deductible(doc: PurchaseInvoice): DeductibleAmounts {
  const amounts = deductibleAmounts(purchaseTotals(doc), doc.imputation, doc.vatImputation);
  return doc.asset ? { ...amounts, base: cents(0) } : amounts;
}

export const isAsset = (doc: Pick<PurchaseInvoice, "asset">) => Boolean(doc.asset);

/** Date an investment good starts being used: the operation date, or the invoice's. */
export const assetStartsOn = (doc: Pick<PurchaseInvoice, "operationOn" | "issuedOn">) =>
  doc.operationOn ?? doc.issuedOn;

/** The amortization inputs of an investment good. Only call it on invoices with `asset`. */
export function assetOf(doc: PurchaseInvoice): AmortizedAsset {
  const totals = purchaseTotals(doc);
  return {
    value: amortizableValue(totals.base, totals.vat, doc.imputation, doc.vatImputation),
    startsOn: assetStartsOn(doc),
    plan: doc.asset!,
  };
}

/** Labels of the simplified amortization table; the Spanish ones for spreadsheets that are read back. */
const ASSET_CATEGORY_KEYS = {
  buildings: "purchases.purchases.assetCategoryLabels.buildings",
  installations: "purchases.purchases.assetCategoryLabels.installations",
  machinery: "purchases.purchases.assetCategoryLabels.machinery",
  transport: "purchases.purchases.assetCategoryLabels.transport",
  itEquipment: "purchases.purchases.assetCategoryLabels.information",
  software: "purchases.purchases.assetCategoryLabels.information2",
  tools: "purchases.purchases.assetCategoryLabels.tools",
  cattle: "purchases.purchases.assetCategoryLabels.cattle",
  horses: "purchases.purchases.assetCategoryLabels.horses",
  citrus: "purchases.purchases.assetCategoryLabels.citrus",
  olives: "purchases.purchases.assetCategoryLabels.olives",
  research: "purchases.purchases.assetCategoryLabels.expenses",
  development: "purchases.purchases.assetCategoryLabels.development",
  concessions: "purchases.purchases.assetCategoryLabels.concessions",
  industrialProperty: "purchases.purchases.assetCategoryLabels.industrialProperty",
  goodwill: "purchases.purchases.assetCategoryLabels.goodwill",
  leaseRights: "purchases.purchases.assetCategoryLabels.leaseRights",
} as const satisfies Record<AssetCategory, ParseKeys>;

export const assetCategoryLabel = (category: AssetCategory, sourceLanguage = false) =>
  (sourceLanguage ? sourceT : t)(ASSET_CATEGORY_KEYS[category]);

export const ASSET_CATEGORY_ORDER = Object.keys(ASSET_CATEGORIES) as AssetCategory[];

export const ASSET_CONDITIONS: { value: AssetCondition; label: string; sourceLabel: string; hint: string }[] = [
  {
    value: "new",
    get label() {
      return t("purchases.purchases.assetConditions.newLabel");
    },
    get sourceLabel() {
      return sourceT("purchases.purchases.assetConditions.newLabel");
    },
    get hint() {
      return t("purchases.purchases.assetConditions.newHint");
    },
  },
  {
    value: "used",
    get label() {
      return t("purchases.purchases.assetConditions.usedLabel");
    },
    get sourceLabel() {
      return sourceT("purchases.purchases.assetConditions.usedLabel");
    },
    get hint() {
      return t("purchases.purchases.assetConditions.usedHint");
    },
  },
  {
    value: "accelerated",
    get label() {
      return t("purchases.purchases.assetConditions.acceleratedLabel");
    },
    get sourceLabel() {
      return sourceT("purchases.purchases.assetConditions.acceleratedLabel");
    },
    get hint() {
      return t("purchases.purchases.assetConditions.acceleratedHint");
    },
  },
  {
    value: "lowValue",
    get label() {
      return t("purchases.purchases.assetConditions.lowValueLabel");
    },
    get sourceLabel() {
      return sourceT("purchases.purchases.assetConditions.lowValueLabel");
    },
    get hint() {
      return t("purchases.purchases.assetConditions.lowValueHint");
    },
  },
  {
    value: "free",
    get label() {
      return t("purchases.purchases.assetConditions.freeLabel");
    },
    get sourceLabel() {
      return sourceT("purchases.purchases.assetConditions.freeLabel");
    },
    get hint() {
      return t("purchases.purchases.assetConditions.freeHint");
    },
  },
];

export const AMORTIZATION_METHODS: { value: AmortizationMethod; label: string }[] = [
  {
    value: "rate",
    get label() {
      return t("purchases.purchases.amortizationMethods.rateLabel");
    },
  },
  {
    value: "years",
    get label() {
      return t("purchases.purchases.amortizationMethods.yearsLabel");
    },
  },
];

export function supplierOf(doc: Pick<PurchaseInvoice, "supplierId">): Contact {
  return (
    contactsStore.get("supplier", doc.supplierId) ?? {
      id: doc.supplierId,
      name: t("purchases.purchases.supplierOf.supplier"),
      taxId: "",
    }
  );
}

/** Accounts of group 6 of the PGC, under their subgroup. */
export const EXPENSE_TYPE_GROUPS: LocalizedOptionGroup<ExpenseType>[] = [
  {
    get label() {
      return t("purchases.purchases.expenseTypeGroups.purchases");
    },
    options: [
      localizedOption("600", "purchases.purchases.expenseTypeGroups.code600Label"),
      localizedOption("602", "purchases.purchases.expenseTypeGroups.code602Label"),
      localizedOption("607", "purchases.purchases.expenseTypeGroups.code607Label"),
    ],
  },
  {
    get label() {
      return t("purchases.purchases.expenseTypeGroups.services");
    },
    options: [
      localizedOption("621", "purchases.purchases.expenseTypeGroups.code621Label"),
      localizedOption("622", "purchases.purchases.expenseTypeGroups.code622Label"),
      localizedOption("623", "purchases.purchases.expenseTypeGroups.code623Label"),
      localizedOption("6231", "purchases.purchases.expenseTypeGroups.code6231Label"),
      localizedOption("624", "purchases.purchases.expenseTypeGroups.code624Label"),
      localizedOption("625", "purchases.purchases.expenseTypeGroups.code625Label"),
      localizedOption("626", "purchases.purchases.expenseTypeGroups.code626Label"),
      localizedOption("627", "purchases.purchases.expenseTypeGroups.code627Label"),
      localizedOption("628", "purchases.purchases.expenseTypeGroups.code628Label"),
      localizedOption("629", "purchases.purchases.expenseTypeGroups.code629Label"),
      localizedOption("6291", "purchases.purchases.expenseTypeGroups.code6291Label"),
      localizedOption("6292", "purchases.purchases.expenseTypeGroups.code6292Label"),
      localizedOption("6293", "purchases.purchases.expenseTypeGroups.code6293Label"),
      localizedOption("6294", "purchases.purchases.expenseTypeGroups.code6294Label"),
      localizedOption("6295", "purchases.purchases.expenseTypeGroups.code6295Label"),
      localizedOption("6297", "purchases.purchases.expenseTypeGroups.code6297Label"),
    ],
  },
  {
    get label() {
      return t("purchases.purchases.expenseTypeGroups.label");
    },
    options: [localizedOption("631", "purchases.purchases.expenseTypeGroups.code631Label")],
  },
  {
    get label() {
      return t("purchases.purchases.expenseTypeGroups.expenses");
    },
    options: [
      localizedOption("640", "purchases.purchases.expenseTypeGroups.code640Label"),
      localizedOption("641", "purchases.purchases.expenseTypeGroups.code641Label"),
      localizedOption("642", "purchases.purchases.expenseTypeGroups.code642Label"),
      localizedOption("6421", "purchases.purchases.expenseTypeGroups.code6421Label"),
      localizedOption("6422", "purchases.purchases.expenseTypeGroups.code6422Label"),
      localizedOption("649", "purchases.purchases.expenseTypeGroups.code649Label"),
    ],
  },
  {
    get label() {
      return t("purchases.purchases.expenseTypeGroups.expenses2");
    },
    options: [
      localizedOption("660", "purchases.purchases.expenseTypeGroups.code660Label"),
      localizedOption("662", "purchases.purchases.expenseTypeGroups.code662Label"),
      localizedOption("663", "purchases.purchases.expenseTypeGroups.code663Label"),
    ],
  },
  {
    get label() {
      return t("purchases.purchases.expenseTypeGroups.label2");
    },
    options: [
      localizedOption("680", "purchases.purchases.expenseTypeGroups.code680Label"),
      localizedOption("681", "purchases.purchases.expenseTypeGroups.code681Label"),
      localizedOption("682", "purchases.purchases.expenseTypeGroups.code682Label"),
    ],
  },
];

const EXPENSE_TYPE_LABELS = new Map(EXPENSE_TYPE_GROUPS.flatMap((g) => g.options.map((o) => [o.value, o])));

/** "6291. Comunicaciones (internet, móvil…)" */
export function expenseTypeLabel(type: ExpenseType, sourceLanguage = false) {
  const option = EXPENSE_TYPE_LABELS.get(type);
  return (sourceLanguage ? option?.sourceLabel : option?.label) ?? type;
}

/** "Comunicaciones", without the account number or the examples. */
export const expenseTypeShortLabel = (type: ExpenseType) =>
  expenseTypeLabel(type)
    .replace(/^\d+\.\s*/, "")
    .replace(/\s*\(.*\)$/, "");

export const PURCHASE_OPERATION_TYPES: (LocalizedOption<PurchaseOperationType> & { hint: string })[] = [
  localizedOption(
    "national",
    "purchases.purchases.purchaseOperationTypes.nationalLabel",
    "purchases.purchases.purchaseOperationTypes.nationalHint",
  ),
  localizedOption(
    "exempt",
    "purchases.purchases.purchaseOperationTypes.exemptLabel",
    "purchases.purchases.purchaseOperationTypes.exemptHint",
  ),
  localizedOption(
    "notSubject",
    "purchases.purchases.purchaseOperationTypes.notSubjectLabel",
    "purchases.purchases.purchaseOperationTypes.notSubjectHint",
  ),
  localizedOption(
    "reverseCharge",
    "purchases.purchases.purchaseOperationTypes.reverseChargeLabel",
    "purchases.purchases.purchaseOperationTypes.reverseChargeHint",
  ),
  localizedOption(
    "intraEu",
    "purchases.purchases.purchaseOperationTypes.intraEuLabel",
    "purchases.purchases.purchaseOperationTypes.intraEuHint",
  ),
  localizedOption(
    "import",
    "purchases.purchases.purchaseOperationTypes.importLabel",
    "purchases.purchases.purchaseOperationTypes.importHint",
  ),
];

/** The expense type last used with a supplier, to prefill the next invoice. */
export function lastExpenseType(supplierId: string, invoices: PurchaseInvoice[]): ExpenseType | null {
  const latest = invoices
    .filter((d) => d.supplierId === supplierId)
    .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))[0];
  return latest?.expenseType ?? null;
}
