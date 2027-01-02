import { localizedOption, sourceT, t, type LocalizedOption, type LocalizedOptionGroup } from "@/i18n";
import {
  lateInterest,
  claimRevision,
  INVOICE_VAT_RATES,
  newId,
  SURCHARGE_RATES,
  WITHHOLDING_RATES,
  centsToEuros,
  eurosToCents,
  amountOutstanding,
  cents,
  correctedLines,
  fullyRectified,
  reversedLine,
  unrectifiedLines,
  invoiceTotals,
  lineBase,
  isOverdue,
  laterInvoiceInSeries,
  laterNumberInSeries,
  outOfOrderInSeries,
  nextDocumentNumber,
  nextInvoiceNumber,
  paymentStatus,
  periodKey,
  quantitiesByProduct,
  quarterOfMonth,
  sumCents,
  type Cents,
  type InvoiceTotals,
  type OperationType,
  type RectificationMethod,
  type RectificationReason,
  type WithholdingKind,
} from "@cuentalibre/core";
import {
  countsAsInvoice,
  invoiceSeriesList as allInvoiceSeries,
  invoiceSeriesOf,
  isBuiltInSeries,
  type InvoiceSeries,
  type Contact,
  type IncomeType,
  type InvoiceSeriesDefinition,
  type Payment,
  type RentalLocation,
  type SalesDocument,
  type SalesKind,
  type SalesLine,
} from "@cuentalibre/contracts";
import type { BadgeProps } from "@cuentalibre/ui/components/badge";
import { contactsStore } from "@/features/contacts/contacts-store";
import { invoiceSettingsStore } from "./invoice-settings";

export interface KindConfig {
  title: string;
  /** Short explanation shown in the list header's help tooltip. */
  help: string;
  /** "Factura", for titles. */
  singular: string;
  /** Lowercase noun with article, for sentences: "la factura". */
  noun: string;
  path: string;
  newPath: string;
  newLabel: string;
  createLabel: string;
  empty: string;
  /** Label of `dueOn`, or null when the kind has no such date. */
  dueLabel: string | null;
  numberPrefix: string;
  /** Name of the kind's own numbering series; invoices pick between normal and rectifying series instead. */
  seriesLabel: string;
  /** Whether the document can't be saved without a client. */
  clientRequired: boolean;
  /** Placeholder of the client select; with an optional client it is also the "no client" choice. */
  clientPlaceholder: string;
  /** Statuses that can be set by hand, in workflow order. */
  statuses: StatusKey[];
}

export const KINDS: Record<SalesKind, KindConfig> = {
  invoice: {
    get title() {
      return t("navigation.labels.issuedInvoices");
    },
    get help() {
      return t("sales.sales.kinds.invoiceHelp");
    },
    get singular() {
      return t("sales.sales.kinds.invoiceSingular");
    },
    get noun() {
      return t("sales.sales.kinds.invoiceNoun");
    },
    path: "/ventas/facturas",
    newPath: "/ventas/facturas/nueva",
    get newLabel() {
      return t("sales.sales.kinds.invoiceNewLabel");
    },
    get createLabel() {
      return t("sales.sales.kinds.invoiceCreateLabel");
    },
    get empty() {
      return t("sales.sales.kinds.invoiceEmpty");
    },
    get dueLabel() {
      return t("sales.sales.kinds.invoiceDueLabel");
    },
    numberPrefix: "",
    get seriesLabel() {
      return t("sales.sales.kinds.invoiceSeriesLabel");
    },
    clientRequired: true,
    get clientPlaceholder() {
      return t("sales.sales.kinds.invoiceClientPlaceholder");
    },
    statuses: ["pending", "partial", "overdue", "paid", "voided"],
  },
  draft: {
    get title() {
      return t("navigation.labels.drafts");
    },
    get help() {
      return t("sales.sales.kinds.draftHelp");
    },
    get singular() {
      return t("sales.sales.kinds.draftSingular");
    },
    get noun() {
      return t("sales.sales.kinds.draftNoun");
    },
    path: "/ventas/borradores",
    newPath: "/ventas/borradores/nuevo",
    get newLabel() {
      return t("sales.sales.kinds.draftNewLabel");
    },
    get createLabel() {
      return t("sales.sales.kinds.draftCreateLabel");
    },
    get empty() {
      return t("sales.sales.kinds.draftEmpty");
    },
    get dueLabel() {
      return t("sales.sales.kinds.draftDueLabel");
    },
    numberPrefix: "BOR-",
    get seriesLabel() {
      return t("sales.sales.kinds.draftSeriesLabel");
    },
    clientRequired: false,
    get clientPlaceholder() {
      return t("sales.sales.kinds.invoiceClientPlaceholder");
    },
    statuses: [],
  },
  quote: {
    get title() {
      return t("navigation.labels.quotes");
    },
    get help() {
      return t("sales.sales.kinds.quoteHelp");
    },
    get singular() {
      return t("navigation.labels.quote");
    },
    get noun() {
      return t("sales.sales.kinds.quoteNoun");
    },
    path: "/ventas/presupuestos",
    newPath: "/ventas/presupuestos/nuevo",
    get newLabel() {
      return t("sales.sales.kinds.quoteNewLabel");
    },
    get createLabel() {
      return t("sales.sales.kinds.quoteCreateLabel");
    },
    get empty() {
      return t("sales.sales.kinds.quoteEmpty");
    },
    get dueLabel() {
      return t("sales.sales.kinds.draftDueLabel");
    },
    numberPrefix: "P-",
    get seriesLabel() {
      return t("navigation.labels.quotes");
    },
    clientRequired: false,
    get clientPlaceholder() {
      return t("sales.sales.kinds.quoteClientPlaceholder");
    },
    statuses: ["created", "sent", "accepted", "rejected", "invoiced"],
  },
  deliveryNote: {
    get title() {
      return t("navigation.labels.deliveryNotes");
    },
    get help() {
      return t("sales.sales.kinds.deliveryNoteHelp");
    },
    get singular() {
      return t("navigation.labels.deliveryNote");
    },
    get noun() {
      return t("sales.sales.kinds.deliveryNoteNoun");
    },
    path: "/ventas/albaranes",
    newPath: "/ventas/albaranes/nuevo",
    get newLabel() {
      return t("sales.sales.kinds.deliveryNoteNewLabel");
    },
    get createLabel() {
      return t("sales.sales.kinds.deliveryNoteCreateLabel");
    },
    get empty() {
      return t("sales.sales.kinds.deliveryNoteEmpty");
    },
    dueLabel: null,
    numberPrefix: "AL-",
    get seriesLabel() {
      return t("navigation.labels.deliveryNotes");
    },
    clientRequired: true,
    get clientPlaceholder() {
      return t("sales.sales.kinds.invoiceClientPlaceholder");
    },
    statuses: ["created", "sent", "accepted", "rejected", "invoiced"],
  },
};

/** What the list shows: the stored status, with "partial" and "overdue" derived for unpaid invoices. */
export type StatusKey = SalesDocument["status"] | "partial" | "overdue" | "draft";

export const STATUS: Record<StatusKey, { label: string; sourceLabel: string; tone: BadgeProps["tone"] }> = {
  draft: {
    get label() {
      return t("sales.sales.status.draftLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.draftLabel");
    },
    tone: "neutral",
  },
  pending: {
    get label() {
      return t("common.pending");
    },
    get sourceLabel() {
      return sourceT("common.pending");
    },
    tone: "primary",
  },
  partial: {
    get label() {
      return t("sales.sales.status.partialLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.partialLabel");
    },
    tone: "warning",
  },
  overdue: {
    get label() {
      return t("sales.sales.status.overdueLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.overdueLabel");
    },
    tone: "danger",
  },
  paid: {
    get label() {
      return t("sales.sales.status.paidLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.paidLabel");
    },
    tone: "success",
  },
  voided: {
    get label() {
      return t("verifactu.status.voided");
    },
    get sourceLabel() {
      return sourceT("verifactu.status.voided");
    },
    tone: "neutral",
  },
  created: {
    get label() {
      return t("sales.sales.status.createdLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.createdLabel");
    },
    tone: "neutral",
  },
  sent: {
    get label() {
      return t("sales.sales.status.sentLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.sentLabel");
    },
    tone: "primary",
  },
  accepted: {
    get label() {
      return t("sales.sales.status.acceptedLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.acceptedLabel");
    },
    tone: "success",
  },
  rejected: {
    get label() {
      return t("sales.sales.status.rejectedLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.rejectedLabel");
    },
    tone: "danger",
  },
  // Solid: the document reached the end of its workflow, past "accepted"
  invoiced: {
    get label() {
      return t("sales.sales.status.invoicedLabel");
    },
    get sourceLabel() {
      return sourceT("sales.sales.status.invoicedLabel");
    },
    tone: "solidSuccess",
  },
};

export function displayStatus(doc: SalesDocument, today: Date): StatusKey {
  if (doc.kind === "draft") return "draft";
  if (doc.status === "voided") return "voided";
  if (doc.kind === "invoice" && isOverdue(doc.dueOn, doc.status === "paid", documentTotals(doc).total, today))
    return "overdue";
  if (doc.kind === "invoice" && doc.status === "pending" && doc.payments?.length) return "partial";
  return doc.status;
}

/** What has been collected of an invoice; a rectifying invoice's refunds are negative. */
export const collectedOf = (doc: SalesDocument): Cents => sumCents((doc.payments ?? []).map((p) => p.amount));

/** What is still to be collected; never negative. */
export const outstandingOf = (doc: SalesDocument): Cents =>
  amountOutstanding(
    documentTotals(doc).total,
    (doc.payments ?? []).map((p) => p.amount),
  );

/**
 * The changes that set an invoice's collections: it is paid once they cover
 * the total. The server derives the same status.
 */
export function withPayments(doc: SalesDocument, payments: Payment[]): Pick<SalesDocument, "payments" | "status"> {
  const status = paymentStatus(
    documentTotals(doc).total,
    payments.map((p) => p.amount),
  );
  return { payments, status: status === "paid" ? "paid" : "pending" };
}

/** A collection of what is still pending, today, by the method last used or the default one. */
export function settlingPayment(doc: SalesDocument, date: string, paymentMethodId: string): Payment {
  return { id: newId(), date, amount: outstandingOf(doc), paymentMethodId };
}

/** Totals of a document; an issued invoice keeps the ones frozen when it was issued. */
export function documentTotals(
  doc: Pick<SalesDocument, "lines" | "withholding" | "supplies"> & { issued?: SalesDocument["issued"] },
): InvoiceTotals {
  return doc.issued?.totals ?? invoiceTotals(doc.lines, WITHHOLDING_RATES[doc.withholding], doc.supplies);
}

/** Why a rectifying invoice corrects the original (art. 80 LIVA), with the AEAT's key for each cause. */
export const RECTIFICATION_REASONS: { value: RectificationReason; label: string }[] = [
  {
    value: "R1",
    get label() {
      return t("sales.sales.rectificationReasons.r1Label");
    },
  },
  {
    value: "R2",
    get label() {
      return t("sales.sales.rectificationReasons.r2Label");
    },
  },
  {
    value: "R3",
    get label() {
      return t("sales.sales.rectificationReasons.r3Label");
    },
  },
  {
    value: "R4",
    get label() {
      return t("sales.sales.rectificationReasons.r4Label");
    },
  },
];

export const RECTIFICATION_METHODS: { value: RectificationMethod; label: string }[] = [
  {
    value: "differences",
    get label() {
      return t("sales.sales.rectificationMethods.differencesLabel");
    },
  },
  {
    value: "substitution",
    get label() {
      return t("sales.sales.rectificationMethods.substitutionLabel");
    },
  },
];

/**
 * A rectifying invoice by substitution as printed: the corrected invoice that
 * replaces `original`, rather than the change it books. Any other document is
 * printed as it is.
 */
export function printedDocument(doc: SalesDocument, original: SalesDocument | undefined): SalesDocument {
  if (doc.rectification?.method !== "substitution" || !original) return doc;
  const lines = correctedLines(doc.lines, original.lines);
  if (!lines) return doc;
  const supplies = cents((doc.supplies ?? 0) + (original.supplies ?? 0)) || undefined;
  const totals = invoiceTotals(lines, WITHHOLDING_RATES[doc.withholding], supplies);
  return { ...doc, lines, supplies, ...(doc.issued && { issued: { ...doc.issued, totals } }) };
}

/** The issued rectifying invoices of an original that aren't voided, leaving out `except` (the one being edited). */
export function rectifyingInvoicesOf(originalId: string, docs: SalesDocument[], except?: string) {
  return docs.filter((d) => countsAsInvoice(d) && d.rectifiesId === originalId && d.id !== except);
}

/**
 * What "Generar factura rectificativa" rectifies: the invoice itself or, on a
 * rectifying invoice, its original, since rectifying invoices are never rectified.
 */
export function originalToRectify(invoice: SalesDocument, docs: SalesDocument[]): SalesDocument | undefined {
  if (!countsAsInvoice(invoice)) return undefined;
  if (invoice.series === "normal") return invoice;
  return docs.find((d) => countsAsInvoice(d) && d.series === "normal" && d.id === invoice.rectifiesId);
}

/** Whether the rectifying invoices of an original leave nothing of it to rectify. */
export function isFullyRectified(original: SalesDocument, docs: SalesDocument[]) {
  return fullyRectified(
    original.lines,
    rectifyingInvoicesOf(original.id, docs).map((d) => d.lines),
  );
}

/**
 * The lines a new rectifying invoice starts from: what's left of the original
 * reversed, so it cancels the rest, or a rectifying invoice's lines reversed,
 * so it undoes that one.
 */
export function linesToRectify(source: SalesDocument, docs: SalesDocument[], except?: string): SalesLine[] {
  if (source.series === "rectifying") return source.lines.map(reversedLine);
  const rectifying = rectifyingInvoicesOf(source.id, docs, except).map((d) => d.lines);
  return unrectifiedLines(source.lines, rectifying).map(reversedLine);
}

/** The client of a document; an issued invoice keeps the fiscal data it was issued with. */
export function clientOf(doc: SalesDocument, sourceLanguage = false): Contact {
  const translate = sourceLanguage ? sourceT : t;
  // Drafts and quotes can be saved without a client
  if (!doc.clientId) return { id: "", name: translate("sales.sales.clientOf.withoutClient"), taxId: "" };
  const current = contactsStore.get("client", doc.clientId);
  if (doc.issued) return { ...current, id: doc.clientId, ...doc.issued.client };
  return current ?? { id: doc.clientId, name: translate("sales.sales.clientOf.client"), taxId: "" };
}

/** "2026-0046-estudio-norte-s-l.pdf": number (or draft date) and client, for downloads. */
export function documentFileName(doc: SalesDocument, extension: string) {
  const slug = clientOf(doc)
    .name.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return `${doc.number ?? `borrador-${doc.issuedOn}`}-${slug.replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}.${extension}`;
}

/** Issued invoices, as numbering needs them. */
const issuedInvoices = (docs: SalesDocument[]) =>
  docs.filter((d) => d.kind === "invoice" && d.number !== null) as (SalesDocument & { number: string })[];

/** Which series a document is numbered in, as documents and the form carry it. */
export type SeriesRef = Pick<SalesDocument, "series" | "seriesId">;

/** Every invoice series: the built-in ones, then those created in the settings. */
export function invoiceSeriesList(
  stored: readonly InvoiceSeriesDefinition[] | undefined = invoiceSettingsStore.get().series,
): InvoiceSeriesDefinition[] {
  return allInvoiceSeries(stored);
}

/** The series of a document; the server keeps a series in use from being removed, so it's always there. */
export function seriesOf(ref: SeriesRef): InvoiceSeriesDefinition {
  return invoiceSeriesOf(ref, invoiceSettingsStore.get().series) ?? invoiceSeriesOf({ series: ref.series })!;
}

/** The series new invoices of a type are numbered in. */
export function defaultSeries(type: InvoiceSeries): InvoiceSeriesDefinition {
  const { series, defaultSeries } = invoiceSettingsStore.get();
  return (
    invoiceSeriesOf({ series: type, seriesId: defaultSeries?.[type] }, series) ?? invoiceSeriesOf({ series: type })!
  );
}

/** Invoices and drafts numbered in a series: they keep it from being removed or changing its mask. */
export function seriesUsage(series: InvoiceSeriesDefinition, docs: SalesDocument[]): number {
  return docs.filter((d) => (d.kind === "invoice" || d.kind === "draft") && (d.seriesId ?? d.series) === series.id)
    .length;
}

/** How a document names its series, built-in series by their type and custom ones by their id. */
export function seriesRefOf(series: InvoiceSeriesDefinition): SeriesRef {
  return { series: series.type, seriesId: isBuiltInSeries(series.id) ? undefined : series.id };
}

/** The active series of a select, and `current` even if it's inactive, grouped by type. */
export function seriesGroups(list: InvoiceSeriesDefinition[], current?: string): OptionGroup[] {
  const options = (type: InvoiceSeriesDefinition["type"]) =>
    list
      .filter((s) => s.type === type && (s.active !== false || s.id === current))
      .map((s) => ({ value: s.id, label: s.active === false ? t("sales.sales.label", { name: s.name }) : s.name }));
  return [
    { label: t("sales.sales.seriesGroups.series"), options: options("normal") },
    { label: t("sales.sales.seriesGroups.series2"), options: options("rectifying") },
  ];
}

/**
 * Next number of a kind. For invoices it's a forecast of the one the server
 * will assign on issuing; the other kinds keep the number they are given.
 */
export function nextNumber(kind: SalesKind, series: SeriesRef, issuedOn: string, docs: SalesDocument[]): string {
  if (kind === "invoice") return nextInvoiceNumber(seriesOf(series).mask, issuedOn, issuedInvoices(docs));
  const numbers = docs.filter((d) => d.number !== null).map((d) => d.number!);
  return nextDocumentNumber(KINDS[kind].numberPrefix, Number(issuedOn.slice(0, 4)), numbers);
}

/** The invoice of the series dated after `issuedOn` that keeps a new one from being issued, if any. */
export function laterInvoice(series: SeriesRef, issuedOn: string, docs: SalesDocument[]) {
  return laterInvoiceInSeries(seriesOf(series).mask, issuedOn, issuedInvoices(docs));
}

/** The invoice of the series that moving an issued invoice to `issuedOn` would put out of order, if any. */
export function outOfOrderInvoice(invoice: SeriesRef & { number: string }, issuedOn: string, docs: SalesDocument[]) {
  return outOfOrderInSeries(seriesOf(invoice).mask, { number: invoice.number, issuedOn }, issuedInvoices(docs));
}

/**
 * Why an issued invoice can't be deleted even where deleting is allowed, if
 * so: numbering stays gapless, so only the last of its series goes, and never
 * while a rectifying invoice corrects it.
 */
export function deleteBlocker(invoice: SalesDocument, docs: SalesDocument[]): string | null {
  if (docs.some((d) => d.kind === "invoice" && d.rectifiesId === invoice.id))
    return t("sales.sales.deleteBlocker.corrective");
  if (invoice.number && laterNumberInSeries(seriesOf(invoice).mask, invoice.number, issuedInvoices(docs)))
    return t("sales.sales.deleteBlocker.series");
  return null;
}

/**
 * One line per tax rate (VAT and surcharge) naming the source document, for invoicing a delivery
 * note without copying its lines. Discounts are folded into each line's amount, and each line
 * keeps the units of the products it groups, for the stock.
 */
export function groupLinesByTax(doc: SalesDocument): SalesLine[] {
  const name = `${KINDS[doc.kind].singular} ${doc.number ?? ""}`.trim();
  const groups = new Map<string, SalesLine>();
  const grouped = new Map<string, SalesLine[]>();
  for (const line of doc.lines) {
    const surchargeRate = line.surchargeRate ?? 0;
    const key = `${line.vatRate}|${surchargeRate}`;
    const group = groups.get(key);
    grouped.set(key, [...(grouped.get(key) ?? []), line]);
    // Unit prices are in euros; add the line bases as cents so the sum stays exact
    if (group) group.unitPrice = centsToEuros(eurosToCents(group.unitPrice + centsToEuros(lineBase(line))));
    else
      groups.set(key, {
        id: newId(),
        concept: name,
        unitPrice: centsToEuros(lineBase(line)),
        quantity: 1,
        discount: 0,
        vatRate: line.vatRate,
        surchargeRate,
      });
  }
  for (const [key, group] of groups) {
    const units = [...quantitiesByProduct(grouped.get(key)!)];
    if (units.length) group.deliveryNoteUnits = units.map(([productId, quantity]) => ({ productId, quantity }));
  }
  const lines = [...groups.values()];
  if (lines.length > 1) for (const line of lines) line.concept = `${name} (IVA ${ratePercent(line.vatRate)})`;
  return lines;
}

/** URL period key ("2026-T4") of the quarter a date falls in. */
export function periodKeyOf(isoDate: string): string {
  const [year, month] = isoDate.split("-").map(Number);
  return periodKey({ year: year!, quarter: quarterOfMonth(month! - 1) });
}

export interface Option<T extends string = string> {
  value: T;
  label: string;
  /** Longer explanation, shown as a tooltip or hint. */
  title?: string;
  disabled?: boolean;
}

/** Options under an optional heading, as in a grouped select. */
export interface OptionGroup<T extends string = string> {
  label?: string;
  options: Option<T>[];
}

/** Accounts of group 7 of the PGC, under their subgroup. */
export const INCOME_TYPE_GROUPS: LocalizedOptionGroup<IncomeType>[] = [
  {
    get label() {
      return t("sales.sales.incomeTypeGroups.saleServices");
    },
    options: [
      localizedOption("700", "sales.sales.incomeTypeGroups.code700Label"),
      localizedOption("705", "sales.sales.incomeTypeGroups.code705Label"),
      localizedOption("7098", "sales.sales.incomeTypeGroups.code7098Label"),
      localizedOption("7099", "sales.sales.incomeTypeGroups.code7099Label"),
    ],
  },
  {
    get label() {
      return t("sales.sales.incomeTypeGroups.label");
    },
    options: [
      localizedOption("740", "sales.sales.incomeTypeGroups.code740Label"),
      localizedOption("746", "sales.sales.incomeTypeGroups.code746Label"),
      localizedOption("747", "sales.sales.incomeTypeGroups.code747Label"),
    ],
  },
  {
    get label() {
      return t("sales.sales.incomeTypeGroups.otherIncome");
    },
    options: [localizedOption("752", "sales.sales.incomeTypeGroups.code752Label")],
  },
  {
    get label() {
      return t("sales.sales.incomeTypeGroups.income");
    },
    options: [localizedOption("769", "sales.sales.incomeTypeGroups.code769Label")],
  },
];

export const WITHHOLDING_GROUPS: OptionGroup<WithholdingKind>[] = [
  {
    options: [
      {
        value: "none",
        get label() {
          return t("sales.sales.withholdingGroups.noneLabel");
        },
      },
    ],
  },
  {
    get label() {
      return t("sales.sales.withholdingGroups.label");
    },
    options: [
      {
        value: "modules",
        get label() {
          return t("sales.sales.withholdingGroups.modulesLabel");
        },
      },
      {
        value: "farming",
        get label() {
          return t("sales.sales.withholdingGroups.farmingLabel");
        },
      },
      {
        value: "newProfessional",
        get label() {
          return t("sales.sales.withholdingGroups.newProfessionalLabel");
        },
      },
      {
        value: "professional",
        get label() {
          return t("sales.sales.withholdingGroups.professionalLabel");
        },
      },
      {
        value: "rental",
        get label() {
          return t("sales.sales.withholdingGroups.rentalLabel");
        },
      },
      {
        value: "imageRights",
        get label() {
          return t("sales.sales.withholdingGroups.imageRightsLabel");
        },
      },
    ],
  },
  {
    get label() {
      return t("sales.sales.withholdingGroups.label2");
    },
    options: [
      {
        value: "ceutaNewProfessional",
        get label() {
          return t("sales.sales.withholdingGroups.ceutaNewProfessionalLabel");
        },
      },
      {
        value: "ceutaProfessional",
        get label() {
          return t("sales.sales.withholdingGroups.ceutaProfessionalLabel");
        },
      },
      {
        value: "ceutaRental",
        get label() {
          return t("sales.sales.withholdingGroups.ceutaRentalLabel");
        },
      },
    ],
  },
  {
    get label() {
      return t("sales.sales.withholdingGroups.label3");
    },
    options: [
      {
        value: "legacyCeutaNewProfessional2018",
        get label() {
          return t("sales.sales.withholdingGroups.legacyCeutaNewProfessional2018Label");
        },
      },
      {
        value: "legacyCeutaNewProfessional2015",
        get label() {
          return t("sales.sales.withholdingGroups.legacyCeutaNewProfessional2015Label");
        },
      },
      {
        value: "legacyCeutaProfessional2018",
        get label() {
          return t("sales.sales.withholdingGroups.legacyCeutaProfessional2018Label");
        },
      },
      {
        value: "legacyNewProfessional2015",
        get label() {
          return t("sales.sales.withholdingGroups.legacyNewProfessional2015Label");
        },
      },
      {
        value: "legacyCeutaProfessional2015",
        get label() {
          return t("sales.sales.withholdingGroups.legacyCeutaProfessional2015Label");
        },
      },
      {
        value: "legacyCeutaProfessional2014",
        get label() {
          return t("sales.sales.withholdingGroups.legacyCeutaProfessional2014Label");
        },
      },
      {
        value: "legacyRental2009",
        get label() {
          return t("sales.sales.withholdingGroups.legacyRental2009Label");
        },
      },
      {
        value: "legacyRental2015",
        get label() {
          return t("sales.sales.withholdingGroups.legacyRental2015Label");
        },
      },
      {
        value: "legacyRentalJuly2015",
        get label() {
          return t("sales.sales.withholdingGroups.legacyRentalJuly2015Label");
        },
      },
      {
        value: "legacyProfessional2014",
        get label() {
          return t("sales.sales.withholdingGroups.legacyProfessional2014Label");
        },
      },
    ],
  },
];

export const OPERATION_TYPES: (LocalizedOption<OperationType> & { hint: string })[] = [
  localizedOption("national", "sales.sales.operationTypes.nationalLabel", "sales.sales.operationTypes.nationalHint"),
  localizedOption("exempt", "sales.sales.operationTypes.exemptLabel", "sales.sales.operationTypes.exemptHint"),
  localizedOption(
    "notSubject",
    "sales.sales.operationTypes.notSubjectLabel",
    "sales.sales.operationTypes.notSubjectHint",
  ),
  localizedOption(
    "reverseCharge",
    "sales.sales.operationTypes.reverseChargeLabel",
    "sales.sales.operationTypes.reverseChargeHint",
  ),
  localizedOption("intraEu", "sales.sales.operationTypes.intraEuLabel", "sales.sales.operationTypes.intraEuHint"),
  localizedOption("export", "sales.sales.operationTypes.exportLabel", "sales.sales.operationTypes.exportHint"),
];

export const RENTAL_LOCATIONS: Option<RentalLocation>[] = [
  {
    value: "spain",
    get label() {
      return t("sales.sales.rentalLocations.spainLabel");
    },
  },
  {
    value: "basqueCountry",
    get label() {
      return t("sales.sales.rentalLocations.basqueCountryLabel");
    },
  },
  {
    value: "navarre",
    get label() {
      return t("sales.sales.rentalLocations.navarreLabel");
    },
  },
  {
    value: "noCadastralRef",
    get label() {
      return t("sales.sales.rentalLocations.noCadastralRefLabel");
    },
  },
  {
    value: "abroad",
    get label() {
      return t("sales.sales.rentalLocations.abroadLabel");
    },
  },
];

/** "7,5 %" */
export const ratePercent = (rate: number) => `${String(Math.round(rate * 10_000) / 100).replace(".", ",")} %`;

export const VAT_RATE_OPTIONS: Option[] = INVOICE_VAT_RATES.map((r) => ({ value: String(r), label: ratePercent(r) }));

const SURCHARGE_HINTS: Record<number, string> = {
  get 0() {
    return t("sales.sales.surchargeHints.surcharge");
  },
  get 0.0026() {
    return t("sales.sales.surchargeHints.vatType");
  },
  get 0.005() {
    return t("sales.sales.surchargeHints.vatType2");
  },
  get 0.0062() {
    return t("sales.sales.surchargeHints.vatType3");
  },
  get 0.01() {
    return t("sales.sales.surchargeHints.vatType4");
  },
  get 0.014() {
    return t("sales.sales.surchargeHints.vatType5");
  },
  get 0.0175() {
    return t("sales.sales.surchargeHints.sale");
  },
  get 0.052() {
    return t("sales.sales.surchargeHints.vatType6");
  },
};

export const SURCHARGE_OPTIONS: Option[] = SURCHARGE_RATES.map((r) => ({
  value: String(r),
  label: ratePercent(r),
  get title() {
    return SURCHARGE_HINTS[r];
  },
}));

export function currentClaim(doc: SalesDocument, claim: NonNullable<SalesDocument["lateClaim"]>, rectified: boolean) {
  if (rectified) return claim;
  const latest = claim.revisions.at(-1)!;
  const revision = claimRevision(
    lateInterest({
      ...doc,
      total: documentTotals(doc).total,
      today: new Date(),
      confirmedBusiness: true,
      singleDeadline: true,
      agreedRate: claim.agreedRate,
      includeRecovery: !!latest.recovery,
    }),
  );
  return revision && revision.interest > latest.interest
    ? { ...claim, revisions: [...claim.revisions, revision] }
    : claim;
}
