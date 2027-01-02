import { t } from "@/i18n";
import {
  SPAIN,
  newId,
  WITHHOLDING_RATES,
  cents,
  contactTaxIdProblem,
  countryOf,
  defaultIncomeAccount,
  eurosToCents,
  invoiceTotals,
  isDuplicateExpense,
  isDuplicatePurchase,
  isValidImputation,
  normalizeHeader,
  normalizeTaxId,
  operationChargesVat,
  parseAmount,
  parseSeriesNumber,
  parseDate,
  parsePercent,
  paymentStatus,
  purchaseCarriesVat,
  storedTaxId,
  statedTotal,
  sumBy,
  surchargeRateFromPercent,
  vatRateFromPercent,
  withholdingFromPercent,
  type Cents,
  type DocumentRow,
  type ImportKind,
  type OperationType,
  type Period,
  type PurchaseOperationType,
  type WithholdingKind,
} from "@cuentalibre/core";
import type {
  Contact,
  ContactRole,
  Expense,
  ExpenseType,
  IncomeType,
  OtherPayee,
  Payment,
  PurchaseInvoice,
  PurchaseLine,
  SalesDocument,
  SalesLine,
} from "@cuentalibre/contracts";
import { contactsStore } from "@/features/contacts/contacts-store";
import { expenseIdentity } from "@/features/purchases/expenses-model";
import { expensesStore } from "@/features/purchases/expenses-store";
import { EXPENSE_TYPE_GROUPS, PURCHASE_OPERATION_TYPES } from "@/features/purchases/purchases-model";
import { purchasesStore } from "@/features/purchases/purchases-store";
import {
  INCOME_TYPE_GROUPS,
  OPERATION_TYPES,
  documentTotals,
  invoiceSeriesList,
  seriesRefOf,
} from "@/features/sales/sales-model";
import { salesStore } from "@/features/sales/sales-store";
import { METHOD_TYPES, defaultPaymentMethodId } from "@/features/settings/settings-model";
import { settingsStore } from "@/features/settings/settings-store";
import { formatEUR } from "@cuentalibre/ui/lib/format";

/*
 * Importing issued invoices, received invoices and expenses from the spreadsheet of
 * another app, already rewritten into the columns of IMPORT_COLUMNS (@cuentalibre/core).
 */

const norm = normalizeHeader;

type Cells = Record<string, string>;
const get = (cells: Cells, column: string) => (cells[column] ?? "").trim();

/**
 * What is wrong with a document. `cell`: a cell is missing or can't be read. `owned`: it is already in
 * cuentalibre. `repeated`: another document of the file is the same. `foreign` and `total` don't keep it
 * from being imported, but what the file says looks wrong.
 */
export type ImportIssueCode =
  "cell" | "taxId" | "account" | "operation" | "locked" | "owned" | "repeated" | "foreign" | "total";

export interface ImportIssue {
  code: ImportIssueCode;
  message: string;
  /** The cells that would fix it, by the document's row (from 0) and import column. */
  cells: { row: number; column: string }[];
}

const isBlocking = (issue: ImportIssue) => issue.code !== "foreign" && issue.code !== "total";

/** The problems found in a document while reading it. */
class Issues {
  readonly list: ImportIssue[] = [];
  add(code: ImportIssueCode, message: string, columns: string[] = [], row = 0) {
    this.list.push({ code, message, cells: columns.map((column) => ({ row, column })) });
  }
  cell(message: string, column: string, row = 0) {
    this.add("cell", message, [column], row);
  }
  get errors() {
    return this.list.filter(isBlocking).map((issue) => issue.message);
  }
}

/** One document of the file, ready to import when it has no errors. */
export interface ImportItem {
  /** The ID it is imported with. */
  id: string;
  number: string;
  date: string;
  contactName: string;
  /** The client or supplier, saved or new, if it has one. */
  contact?: Contact;
  total: Cents;
  /** Before taxes, as far as it could be read; what an expense without an invoice costs. */
  base: Cents;
  issues: ImportIssue[];
  errors: string[];
  /** Adds the document to its store. Settles once the server has answered. */
  commit: () => Promise<void>;
  /** What it would save, with what couldn't be read left blank or at its default. */
  document: ImportedDocument;
}

export type ImportedDocument = SalesDocument | PurchaseInvoice | Expense;

/** A document of the file as the user saved it in its form, with the contact it is with. */
export interface SavedDocument {
  document: ImportedDocument;
  contact?: Contact;
}

export interface ImportPreview {
  kind: ImportKind;
  items: ImportItem[];
  /** Contacts the file will create when imported. */
  newContacts: Contact[];
}

export interface ImportContext {
  isLocked: (isoDate: string) => Period | null;
  /** The documents already imported from this file. */
  imported: ReadonlySet<string>;
  /** Those saved in their form, by their place among those given. */
  saved: (SavedDocument | undefined)[];
}

/** Payment method by its name, or by its type ("Tarjeta"), or the default one. */
function paymentMethodFor(name: string, type: string): string {
  const methods = settingsStore.get().paymentMethods;
  const byName = methods.find((m) => norm(m.name) === norm(name));
  if (byName) return byName.id;
  const typeValue = METHOD_TYPES.find(
    (t) => norm(t.sourceLabel) === norm(type) || norm(t.sourceLabel) === norm(name),
  )?.value;
  const byType = typeValue && methods.find((m) => m.type === typeValue && m.active);
  if (byType) return byType.id;
  return defaultPaymentMethodId();
}

const INCOME_TYPES = new Set(INCOME_TYPE_GROUPS.flatMap((g) => g.options.map((o) => o.value)));
const EXPENSE_TYPES = new Set(EXPENSE_TYPE_GROUPS.flatMap((g) => g.options.map((o) => o.value)));

/** "705", "705. Prestación de servicios" or "Prestación de servicios" → the account code. */
function accountCode(text: string, labels: { value: string; sourceLabel: string }[]): string | null {
  const code = /^(\d{3,4})\b/.exec(text.trim())?.[1];
  if (code) return labels.some((l) => l.value === code) ? code : null;
  const match = labels.find(
    (l) => norm(l.sourceLabel.replace(/^\d+\.\s*/, "").replace(/\s*\(.*\)$/, "")) === norm(text),
  );
  return match?.value ?? null;
}

function operationFor<T extends string>(text: string, options: { value: T; sourceLabel: string }[]): T | null {
  return options.find((o) => norm(o.sourceLabel) === norm(text) || o.value === text)?.value ?? null;
}

/** "Pagada", "Cobrado", "Pagado"… */
const isPaidStatus = (text: string) => /^(pagad|cobrad|saldad|liquidad)[oa]s?$/.test(norm(text));

/** Contacts found by tax ID, or by name when there is none; new ones are kept until the import. */
class ContactResolver {
  readonly created: Contact[] = [];
  constructor(private role: ContactRole) {}

  resolve(get: (column: string) => string, prefix: "Cliente" | "Proveedor"): Contact | null {
    const taxId = get(`${prefix} - NIF`) || (prefix === "Proveedor" ? get("NIF") : "");
    const name = get(`${prefix} - Nombre o Razón Social`);
    const pool = [...contactsStore.all(this.role), ...this.created];
    const found = taxId
      ? pool.find((c) => c.taxId && normalizeTaxId(c.taxId) === normalizeTaxId(taxId))
      : name
        ? pool.find((c) => norm(c.name) === norm(name))
        : undefined;
    if (found) return found;
    if (!name) return null;
    const country = get(`${prefix} - País`) || undefined;
    const contact: Contact = {
      id: newId(),
      name,
      taxId: storedTaxId(taxId, countryOf({ country })),
      address: get(`${prefix} - Dirección`) || undefined,
      postalCode: get(`${prefix} - Cód. Postal`) || undefined,
      city: get(`${prefix} - Población`) || undefined,
      province: get(`${prefix} - Provincia`) || undefined,
      country,
      phone: get(`${prefix} - Telf`) || get("Cliente - Teléfono") || undefined,
      fax: get(`${prefix} - Fax`) || undefined,
      email: get(`${prefix} - Email`) || undefined,
    };
    this.created.push(contact);
    return contact;
  }

  /** The contact a document was saved with: the one with its ID or tax ID, or else itself, still to be created. */
  adopt(contact: Contact): Contact {
    const pool = [...contactsStore.all(this.role), ...this.created];
    const found =
      pool.find((c) => c.id === contact.id) ??
      pool.find((c) => c.taxId && normalizeTaxId(c.taxId) === normalizeTaxId(contact.taxId));
    if (found) return found;
    this.created.push(contact);
    return contact;
  }

  /** Why a contact the import would create can't be saved: every new one needs a valid tax ID. */
  taxIdError(contact: Contact, label: "cliente" | "proveedor"): string | undefined {
    if (!this.created.includes(contact)) return undefined;
    const problem = contactTaxIdProblem(contact);
    if (!problem) return undefined;
    return problem === "empty"
      ? t("transfer.import.taxId", { label, name: contact.name })
      : t("transfer.import.taxId2", { taxId: contact.taxId, label, name: contact.name });
  }
}

interface ParsedLines {
  lines: SalesLine[];
  withholding: WithholdingKind;
}

/** Concepts of an invoice's rows. Withholding is per invoice here, so every concept must agree. */
function parseLines(rows: Cells[], chargesVat: boolean, issues: Issues, rowNumbers: number[]): ParsedLines {
  const lines: SalesLine[] = [];
  const withholdings = new Set<WithholdingKind>();
  rows.forEach((row, i) => {
    const at = t("transfer.import.at.message", { value: rowNumbers[i] });
    const concept = get(row, "Concepto - Descripción");
    const unit = get(row, "Concepto - Base imponible unitaria");
    // A row with no concept only carries a payment
    if (!concept && !unit) return;
    const unitPrice = parseAmount(unit);
    if (unitPrice === null)
      issues.cell(t("transfer.import.parseLines.base", { at }), "Concepto - Base imponible unitaria", i);
    const quantity = get(row, "Concepto - Cantidad") ? parseAmount(get(row, "Concepto - Cantidad")) : 1;
    if (quantity === null) issues.cell(t("transfer.import.parseLines.quantity", { at }), "Concepto - Cantidad", i);
    const discountText = get(row, "Concepto - % descuento");
    const discount = discountText ? parsePercent(discountText) : 0;
    if (discount === null || discount < 0 || discount > 100)
      issues.cell(t("transfer.import.parseLines.discount", { at }), "Concepto - % descuento", i);
    const vatText = get(row, "Concepto - % IVA");
    const vatPercent = vatText ? parsePercent(vatText) : chargesVat ? null : 0;
    const vatRate = vatPercent === null ? null : vatRateFromPercent(vatPercent);
    if (vatRate === null) issues.cell(t("transfer.import.parseLines.typeVat", { at, vatText }), "Concepto - % IVA", i);
    const reText = get(row, "Concepto - % RE");
    const rePercent = reText ? parsePercent(reText) : 0;
    const surchargeRate = rePercent === null ? null : surchargeRateFromPercent(rePercent);
    if (surchargeRate === null) issues.cell(t("transfer.import.parseLines.surcharge", { at }), "Concepto - % RE", i);
    const whText = get(row, "Concepto - % Retención");
    const whPercent = whText ? parsePercent(whText) : 0;
    const withholding = whPercent === null ? null : withholdingFromPercent(whPercent);
    if (withholding === null)
      issues.cell(t("transfer.import.parseLines.withholding", { at, whText }), "Concepto - % Retención", i);
    else withholdings.add(withholding);
    const from = get(row, "Concepto - Inicio servicio");
    const to = get(row, "Concepto - Fin servicio");
    if (from && !parseDate(from))
      issues.cell(t("transfer.import.parseLines.startService", { at }), "Concepto - Inicio servicio", i);
    if (to && !parseDate(to))
      issues.cell(t("transfer.import.parseLines.service", { at }), "Concepto - Fin servicio", i);
    const line: SalesLine = {
      id: newId(),
      concept,
      detail: get(row, "Concepto - Descripción detallada") || undefined,
      serviceFrom: parseDate(from) ?? undefined,
      serviceTo: parseDate(to) ?? undefined,
      unitPrice: unitPrice ?? 0,
      quantity: quantity ?? 1,
      discount: (discount ?? 0) / 100,
      vatRate: vatRate ?? 0,
      surchargeRate: surchargeRate || undefined,
    };
    lines.push(line);
  });
  if (lines.length === 0) issues.cell(t("transfer.import.parseLines.concept"), "Concepto - Base imponible unitaria");
  if (withholdings.size > 1)
    issues.list.push({
      code: "cell",
      message: t("transfer.import.parseLines.conceptsWithholdings"),
      cells: rows.flatMap((cells, row) =>
        get(cells, "Concepto - Base imponible unitaria") ? [{ row, column: "Concepto - % Retención" }] : [],
      ),
    });
  return { lines, withholding: [...withholdings][0] ?? "none" };
}

function requiredDate(text: string, label: string, column: string, issues: Issues): string {
  if (!text) {
    issues.cell(t("transfer.import.requiredDate.message", { label }), column);
    return "";
  }
  const iso = parseDate(text);
  if (!iso)
    issues.cell(
      t("transfer.import.requiredDate.message2", { upperCase: label[0]!.toUpperCase(), slice: label.slice(1), text }),
      column,
    );
  return iso ?? "";
}

function optionalDate(text: string, label: string, column: string, issues: Issues, row = 0): string | null {
  if (!text) return null;
  const iso = parseDate(text);
  if (!iso) issues.cell(t("transfer.import.optionalDate.message", { label, text }), column, row);
  return iso;
}

function lockedError(date: string, ctx: ImportContext, issues: Issues) {
  const locked = date ? ctx.isLocked(date) : null;
  if (locked)
    issues.add("locked", t("transfer.import.lockedError.closed", { quarter: locked.quarter, year: locked.year }));
}

/** A foreign party's operation isn't national, unless it charges Spanish VAT. */
const isForeignAsNational = (contact: Contact, type: OperationType | PurchaseOperationType, vat: Cents) =>
  type === "national" && vat === 0 && countryOf(contact) !== SPAIN;

/** Compares the total worked out from the concepts with the file's, allowing a cent of rounding per concept. */
function checkTotal(rows: Cells[], total: Cents, issues: Issues) {
  const stated = statedTotal(rows);
  // Without one of its amounts the sum says nothing
  const unread = issues.list.some((i) => i.code === "cell" && i.cells.some((c) => c.column.startsWith("Concepto - ")));
  if (stated === null || unread || Math.abs(eurosToCents(stated) - total) <= rows.length) return;
  const concepts = rows.flatMap((cells, row) => (get(cells, "Concepto - Base imponible unitaria") ? [row] : []));
  issues.list.push({
    code: "total",
    message: t("transfer.import.items.totalFile", {
      stated: formatEUR(eurosToCents(stated)),
      total: formatEUR(total),
    }),
    cells: concepts.flatMap((row) =>
      ["Concepto - Base imponible unitaria", "Concepto - % IVA", "Concepto - % Retención"].map((column) => ({
        row,
        column,
      })),
    ),
  });
}

function parseSales(documents: DocumentRow[][], ctx: ImportContext): ImportPreview {
  const contacts = new ContactResolver("client");
  const accepted: SalesDocument[] = [];
  // Rows without an income type take the one proposed for the main activity, as new invoices do
  const proposedIncomeType = defaultIncomeAccount(settingsStore.get().tax.activities[0]);
  const checkNumber = (number: string, issuedOn: string, issues: Issues) => {
    const year = issuedOn.slice(0, 4);
    // Numbers aren't used again, not even in another year: the server refuses them
    const taken = (d: SalesDocument) => d.kind === "invoice" && d.number === number;
    const same = number && issuedOn ? salesStore.all().find(taken) : undefined;
    if (same && !ctx.imported.has(same.id) && same.issuedOn.slice(0, 4) === year)
      issues.add("owned", t("transfer.import.items.invoice2", { number, year }), ["Número"]);
    else if (same && !ctx.imported.has(same.id))
      issues.cell(t("transfer.import.items.invoice2", { number, year: same.issuedOn.slice(0, 4) }), "Número");
    else if (same || (number && issuedOn && accepted.some(taken)))
      issues.add("repeated", t("transfer.import.items.invoiceFile", { number }), ["Número"]);
  };
  const toItem = (doc: SalesDocument, client: Contact | null, issues: Issues): ImportItem => {
    const totals = documentTotals(doc);
    const { errors } = issues;
    if (errors.length === 0) accepted.push(doc);
    return {
      id: doc.id,
      number: doc.number ?? "",
      date: doc.issuedOn,
      contactName: client?.name ?? "",
      contact: client ?? undefined,
      total: totals.total,
      base: totals.base,
      issues: issues.list,
      errors,
      commit: () => salesStore.issue(doc, { imported: true }),
      document: doc,
    };
  };
  const items = documents.map((group, i): ImportItem => {
    const saved = ctx.saved[i];
    if (saved) {
      const client = contacts.adopt(saved.contact!);
      const doc = { ...(saved.document as SalesDocument), clientId: client.id };
      const issues = new Issues();
      checkNumber(doc.number ?? "", doc.issuedOn, issues);
      lockedError(doc.issuedOn, ctx, issues);
      return toItem(doc, client, issues);
    }
    const rows = group.map((g) => g.cells);
    const first = rows[0]!;
    const at = (column: string) => get(first, column);
    const issues = new Issues();
    const number = at("Número");
    if (!number) issues.cell(t("transfer.import.items.numberInvoice"), "Número");
    const issuedOn = requiredDate(
      at("Fecha factura"),
      t("transfer.import.issuedOn.dateInvoice"),
      "Fecha factura",
      issues,
    );
    const dueOn = optionalDate(
      at("Fecha vencimiento"),
      t("transfer.import.dueOn.dateDueDate"),
      "Fecha vencimiento",
      issues,
    );
    const operationOn = optionalDate(
      at("Fecha operación"),
      t("transfer.import.operationOn.dateOperation"),
      "Fecha operación",
      issues,
    );
    // A series of the settings by its name; otherwise the built-in series that the name suggests
    const named = invoiceSeriesList().find((series) => norm(series.name) === norm(at("Serie")));
    const rectifying = named ? named.type === "rectifying" : norm(at("Serie")).includes("rectificativa");
    const seriesRef = named
      ? seriesRefOf(named)
      : { series: rectifying ? ("rectifying" as const) : ("normal" as const) };
    if (named && seriesRef.seriesId && number && !parseSeriesNumber(named.mask, number))
      issues.cell(t("transfer.import.items.number", { number, mask: named.mask, name: named.name }), "Número");
    const operationType: OperationType | null = at("Tipo operación")
      ? operationFor(at("Tipo operación"), OPERATION_TYPES)
      : "national";
    if (!operationType)
      issues.add("operation", t("transfer.import.items.typeOperation", { at: at("Tipo operación") }), [
        "Tipo operación",
      ]);
    const incomeType = (
      at("Tipo ingreso")
        ? accountCode(
            at("Tipo ingreso"),
            INCOME_TYPE_GROUPS.flatMap((g) => g.options),
          )
        : proposedIncomeType
    ) as IncomeType | null;
    if (!incomeType || !INCOME_TYPES.has(incomeType))
      issues.add("account", t("transfer.import.items.typeIncome", { at: at("Tipo ingreso") }), ["Tipo ingreso"]);
    const client = contacts.resolve((c) => at(c), "Cliente");
    if (!client)
      issues.add("cell", t("transfer.import.items.clientTaxId"), ["Cliente - Nombre o Razón Social", "Cliente - NIF"]);
    const clientTaxIdError = client && contacts.taxIdError(client, "cliente");
    if (clientTaxIdError) issues.add("taxId", clientTaxIdError, ["Cliente - NIF", "Cliente - País"]);
    const { lines, withholding } = parseLines(
      rows,
      operationChargesVat(operationType ?? "national"),
      issues,
      group.map((g) => g.line),
    );

    const rectifiesNumber = at("Número de factura que rectifica (sólo para facturas rectificativas)");
    const rectifiesId = rectifiesNumber
      ? salesStore.all().find((d) => d.kind === "invoice" && d.number === rectifiesNumber)?.id
      : undefined;

    checkNumber(number, issuedOn, issues);
    lockedError(issuedOn, ctx, issues);

    // Each row with a date is a collection; without an amount it collects what is left
    const total = invoiceTotals(lines, WITHHOLDING_RATES[withholding]).total;
    const payments: Payment[] = [];
    for (const [i, row] of rows.entries()) {
      const date = get(row, "Cobro - Fecha");
      if (!date) continue;
      const iso = optionalDate(date, t("transfer.import.iso.dateCollection"), "Cobro - Fecha", issues, i);
      const amountText = get(row, "Cobro - Importe");
      const amount = amountText ? parseAmount(amountText) : null;
      if (amountText && amount === null)
        issues.cell(t("transfer.import.items.amountCollection", { amountText }), "Cobro - Importe", i);
      if (!iso) continue;
      const collected = amount === null ? cents(total - sumBy(payments, (p) => p.amount)) : eurosToCents(amount);
      if (collected === 0) continue;
      payments.push({
        id: newId(),
        date: iso,
        amount: collected,
        paymentMethodId: paymentMethodFor(
          get(row, "Cobro - Método de cobro"),
          get(row, "Cobro - Tipo de método de cobro"),
        ),
      });
    }
    if (payments.length === 0 && isPaidStatus(at("Estado")) && issuedOn)
      payments.push({ id: newId(), date: issuedOn, amount: total, paymentMethodId: defaultPaymentMethodId() });
    const paid = paymentStatus(
      total,
      payments.map((p) => p.amount),
    );

    const doc: SalesDocument = {
      id: newId(),
      kind: "invoice",
      number,
      ...seriesRef,
      clientId: client?.id ?? "",
      issuedOn,
      dueOn,
      incomeType: incomeType ?? proposedIncomeType,
      withholding,
      operationType: operationType ?? "national",
      operationOn,
      cashBasis: false,
      rental: incomeType === "752",
      rectifiesId,
      lines,
      status: paid === "paid" ? "paid" : "pending",
      payments: payments.length ? payments : undefined,
      publicNotes: at("Notas en la factura"),
      privateNotes: at("Notas privadas"),
    };
    const totals = documentTotals(doc);
    if (client && isForeignAsNational(client, doc.operationType, totals.vat))
      issues.add("foreign", t("transfer.import.items.foreignClient"), ["Tipo operación"]);
    checkTotal(rows, totals.total, issues);
    return toItem(doc, client, issues);
  });
  return { kind: "sales", items, newContacts: contacts.created };
}

function parsePurchases(documents: DocumentRow[][], ctx: ImportContext): ImportPreview {
  const contacts = new ContactResolver("supplier");
  const accepted: PurchaseInvoice[] = [];
  const checkNumber = (candidate: Pick<PurchaseInvoice, "supplierId" | "number" | "issuedOn">, issues: Issues) => {
    const { supplierId, number, issuedOn } = candidate;
    if (!supplierId || !number || !issuedOn) return;
    const stored = purchasesStore.all();
    if (
      isDuplicatePurchase(
        { supplierId, number, issuedOn },
        stored.filter((p) => !ctx.imported.has(p.id)),
      )
    )
      issues.add("owned", t("transfer.import.items.invoice3", { number }), ["Número"]);
    else if (isDuplicatePurchase({ supplierId, number, issuedOn }, [...accepted, ...stored]))
      issues.add("repeated", t("transfer.import.items.invoiceFile", { number }), ["Número"]);
  };
  const toItem = (doc: PurchaseInvoice, supplier: Contact | null, issues: Issues): ImportItem => {
    const totals = invoiceTotals(doc.lines, WITHHOLDING_RATES[doc.withholding]);
    const { errors } = issues;
    if (errors.length === 0) accepted.push(doc);
    return {
      id: doc.id,
      number: doc.number,
      date: doc.issuedOn,
      contactName: supplier?.name ?? "",
      contact: supplier ?? undefined,
      total: totals.total,
      base: totals.base,
      issues: issues.list,
      errors,
      commit: () => purchasesStore.add(doc),
      document: doc,
    };
  };
  const items = documents.map((group, i): ImportItem => {
    const saved = ctx.saved[i];
    if (saved) {
      const supplier = contacts.adopt(saved.contact!);
      const doc = { ...(saved.document as PurchaseInvoice), supplierId: supplier.id };
      const issues = new Issues();
      checkNumber(doc, issues);
      // The booking date decides the quarter
      lockedError(doc.bookedOn, ctx, issues);
      return toItem(doc, supplier, issues);
    }
    const rows = group.map((g) => g.cells);
    const first = rows[0]!;
    const at = (column: string) => get(first, column);
    const issues = new Issues();
    const number = at("Número");
    const issuedOn = requiredDate(
      at("Fecha factura"),
      t("transfer.import.issuedOn.dateInvoice"),
      "Fecha factura",
      issues,
    );
    const dueOn = optionalDate(
      at("Fecha vencimiento"),
      t("transfer.import.dueOn.dateDueDate"),
      "Fecha vencimiento",
      issues,
    );
    const operationOn = optionalDate(
      at("Fecha operación"),
      t("transfer.import.operationOn.dateOperation"),
      "Fecha operación",
      issues,
    );
    const operationType: PurchaseOperationType | null = at("Tipo operación")
      ? operationFor(at("Tipo operación"), PURCHASE_OPERATION_TYPES)
      : "national";
    if (!operationType)
      issues.add("operation", t("transfer.import.items.typeOperation", { at: at("Tipo operación") }), [
        "Tipo operación",
      ]);
    const expenseType = (
      at("Tipo de gasto")
        ? accountCode(
            at("Tipo de gasto"),
            EXPENSE_TYPE_GROUPS.flatMap((g) => g.options),
          )
        : "600"
    ) as ExpenseType | null;
    if (!expenseType || !EXPENSE_TYPES.has(expenseType))
      issues.add("account", t("transfer.import.items.typeExpense", { at: at("Tipo de gasto") }), ["Tipo de gasto"]);
    const imputation = at("% Imputación") ? parsePercent(at("% Imputación")) : 100;
    if (imputation === null || !isValidImputation(imputation))
      issues.cell(t("transfer.import.items.number2"), "% Imputación");
    const vatImputation = at("Imputación a IVA") ? parsePercent(at("Imputación a IVA")) : null;
    if (at("Imputación a IVA") && (vatImputation === null || !isValidImputation(vatImputation)))
      issues.cell(t("transfer.import.items.vat"), "Imputación a IVA");
    const supplier = contacts.resolve((c) => at(c), "Proveedor");
    if (!supplier)
      issues.add("cell", t("transfer.import.items.supplierTaxId"), [
        "Proveedor - Nombre o Razón Social",
        "Proveedor - NIF",
      ]);
    const supplierTaxIdError = supplier && contacts.taxIdError(supplier, "proveedor");
    if (supplierTaxIdError) issues.add("taxId", supplierTaxIdError, ["Proveedor - NIF", "Proveedor - País"]);
    const { lines, withholding } = parseLines(
      rows,
      purchaseCarriesVat(operationType ?? "national"),
      issues,
      group.map((g) => g.line),
    );
    const totals = invoiceTotals(lines, WITHHOLDING_RATES[withholding]);

    checkNumber({ supplierId: supplier?.id ?? "", number, issuedOn }, issues);
    if (!number) issues.cell(t("transfer.import.items.numberInvoice"), "Número");
    lockedError(issuedOn, ctx, issues);

    const payments: Payment[] = [];
    for (const [i, row] of rows.entries()) {
      const date = get(row, "Pago - Fecha");
      if (!date) continue;
      const iso = optionalDate(date, t("transfer.import.iso.datePayment"), "Pago - Fecha", issues, i);
      const amountText = get(row, "Pago - Importe");
      const amount = amountText ? parseAmount(amountText) : null;
      if (amountText && amount === null)
        issues.cell(t("transfer.import.items.amountPayment", { amountText }), "Pago - Importe", i);
      if (!iso) continue;
      payments.push({
        id: newId(),
        date: iso,
        amount: amount === null ? cents(totals.total - sumBy(payments, (p) => p.amount)) : eurosToCents(amount),
        paymentMethodId: paymentMethodFor(get(row, "Pago - Método de pago"), get(row, "Pago - Tipo de método de pago")),
      });
    }
    if (payments.length === 0 && isPaidStatus(at("Estado")) && issuedOn)
      payments.push({
        id: newId(),
        date: issuedOn,
        amount: totals.total,
        paymentMethodId: defaultPaymentMethodId(),
      });
    if (Math.abs(sumBy(payments, (p) => p.amount)) > Math.abs(totals.total))
      issues.list.push({
        code: "cell",
        message: t("transfer.import.items.paymentsTotal"),
        cells: rows.flatMap((cells, row) => (get(cells, "Pago - Fecha") ? [{ row, column: "Pago - Importe" }] : [])),
      });

    const notes = [at("Notas privadas"), at("Notas en la factura")].filter(Boolean).join(" · ");
    const doc: PurchaseInvoice = {
      id: newId(),
      supplierId: supplier?.id ?? "",
      number,
      issuedOn,
      bookedOn: issuedOn,
      dueOn,
      expenseType: expenseType ?? "600",
      imputation: imputation ?? 100,
      vatImputation,
      withholding,
      operationType: operationType ?? "national",
      operationOn,
      customsDocument:
        operationType === "import" ? at("Número DUA/H7 (solo para facturas de importación)") || undefined : undefined,
      cashBasis: false,
      rental: expenseType === "621" && withholding === "rental",
      lines: lines as PurchaseLine[],
      payments,
      privateNotes: notes,
    };
    if (supplier && isForeignAsNational(supplier, doc.operationType, totals.vat))
      issues.add("foreign", t("transfer.import.items.foreignSupplier"), ["Tipo operación"]);
    checkTotal(rows, totals.total, issues);
    return toItem(doc, supplier, issues);
  });
  return { kind: "purchases", items, newContacts: contacts.created };
}

function parseExpenses(documents: DocumentRow[][], ctx: ImportContext): ImportPreview {
  const accepted: Expense[] = [];
  const checkRepeated = (expense: Expense, issues: Issues) => {
    const identity = { ...expenseIdentity(expense), id: undefined };
    const stored = expensesStore.all();
    const owned = stored.filter((e) => !ctx.imported.has(e.id));
    if (isDuplicateExpense(identity, owned.map(expenseIdentity)))
      issues.add("owned", t("transfer.import.items.expense"), ["Número recibo"]);
    else if (isDuplicateExpense(identity, [...accepted, ...stored].map(expenseIdentity)))
      issues.add("repeated", t("transfer.import.items.expenseFile"), ["Número recibo"]);
  };
  const toItem = (expense: Expense, contactName: string, issues: Issues): ImportItem => {
    if (issues.errors.length === 0) accepted.push(expense);
    return {
      id: expense.id,
      number: expense.number,
      date: expense.date,
      contactName,
      total: expense.amount,
      base: expense.amount,
      issues: issues.list,
      errors: issues.errors,
      commit: () => expensesStore.add(expense),
      document: expense,
    };
  };
  const items = documents.map(([first], i): ImportItem => {
    const { cells } = first!;
    const saved = ctx.saved[i];
    if (saved) {
      const expense = saved.document as Expense;
      const issues = new Issues();
      lockedError(expense.date, ctx, issues);
      checkRepeated(expense, issues);
      const payee = expense.supplierId
        ? contactsStore.get("supplier", expense.supplierId)?.name
        : expense.otherPayee?.name;
      return toItem(expense, payee ?? "", issues);
    }
    const at = (column: string) => get(cells, column);
    const issues = new Issues();
    const date = requiredDate(at("Fecha"), "fecha", "Fecha", issues);
    const amount = parseAmount(at("Importe"));
    if (amount === null)
      issues.cell(
        at("Importe") ? t("transfer.import.items.amount", { at: at("Importe") }) : t("transfer.import.items.amount2"),
        "Importe",
      );
    const imputation = at("% Imputación") ? parsePercent(at("% Imputación")) : 100;
    if (imputation === null || !isValidImputation(imputation))
      issues.cell(t("transfer.import.items.number2"), "% Imputación");
    const expenseType = (
      at("Tipo de gasto")
        ? accountCode(
            at("Tipo de gasto"),
            EXPENSE_TYPE_GROUPS.flatMap((g) => g.options),
          )
        : "629"
    ) as ExpenseType | null;
    if (!expenseType || !EXPENSE_TYPES.has(expenseType))
      issues.add("account", t("transfer.import.items.typeExpense", { at: at("Tipo de gasto") }), ["Tipo de gasto"]);
    const concept = at("Concepto");
    if (!concept) issues.cell(t("transfer.import.items.concept"), "Concepto");
    lockedError(date, ctx, issues);

    // A saved supplier when the NIF matches; otherwise a one-off payee, as the expense form allows
    const taxId = at("NIF");
    const name = at("Proveedor - Nombre o Razón Social");
    const supplier = taxId
      ? contactsStore.all("supplier").find((c) => c.taxId && normalizeTaxId(c.taxId) === normalizeTaxId(taxId))
      : undefined;
    const otherPayee: OtherPayee | undefined =
      !supplier && (taxId || name) ? { name, taxId: taxId.toUpperCase() } : undefined;

    const methodName = at("Método de pago");
    const methodType = at("Tipo de método de pago");
    const expense: Expense = {
      id: newId(),
      date,
      number: at("Número recibo"),
      concept,
      amount: eurosToCents(amount ?? 0),
      expenseType: expenseType ?? "629",
      imputation: imputation ?? 100,
      supplierId: supplier?.id ?? null,
      otherPayee,
      payment: methodName || methodType ? { date, paymentMethodId: paymentMethodFor(methodName, methodType) } : null,
      rental: false,
      privateNotes: at("Notas privadas"),
    };
    if (date && amount !== null) checkRepeated(expense, issues);
    return toItem(expense, supplier?.name ?? name, issues);
  });
  return { kind: "expenses", items, newContacts: [] };
}

/** What importing each document, a list of rows, would save, with what's wrong with it. */
export function previewDocuments(kind: ImportKind, documents: DocumentRow[][], ctx: ImportContext): ImportPreview {
  if (kind === "sales") return parseSales(documents, ctx);
  if (kind === "purchases") return parsePurchases(documents, ctx);
  return parseExpenses(documents, ctx);
}

/** Adds documents of a preview, and the contacts they need, to the stores. Each promise settles once the server has answered. */
export function commitItems(preview: ImportPreview, items: ImportItem[]): Promise<void>[] {
  const role: ContactRole = preview.kind === "sales" ? "client" : "supplier";
  const used = new Set(items.map((i) => i.contact));
  for (const contact of preview.newContacts) if (used.has(contact)) void contactsStore.add(role, contact);
  return items.map((item) => item.commit());
}
