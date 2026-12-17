import { t } from "@/i18n";
import {
  newId,
  WITHHOLDING_RATES,
  cents,
  centsToEuros,
  contactTaxIdProblem,
  countryOf,
  defaultIncomeAccount,
  eurosToCents,
  groupRows,
  invoiceTotals,
  isDuplicateExpense,
  isDuplicatePurchase,
  isValidImputation,
  normalizeTaxId,
  operationChargesVat,
  parseAmount,
  parseSeriesNumber,
  parseDate,
  parsePercent,
  paymentStatus,
  purchaseCarriesVat,
  storedTaxId,
  sumBy,
  surchargeRateFromPercent,
  vatRateFromPercent,
  withholdingFromPercent,
  type Cents,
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
import { EXPENSES_PATH, expenseIdentity } from "@/features/purchases/expenses-model";
import { expensesStore } from "@/features/purchases/expenses-store";
import { EXPENSE_TYPE_GROUPS, PURCHASES_PATH, PURCHASE_OPERATION_TYPES } from "@/features/purchases/purchases-model";
import { purchasesStore } from "@/features/purchases/purchases-store";
import {
  INCOME_TYPE_GROUPS,
  KINDS,
  OPERATION_TYPES,
  documentTotals,
  invoiceSeriesList,
  seriesRefOf,
} from "@/features/sales/sales-model";
import { salesStore } from "@/features/sales/sales-store";
import { METHOD_TYPES, defaultPaymentMethodId } from "@/features/settings/settings-model";
import { settingsStore } from "@/features/settings/settings-store";
import type { Cell } from "@/lib/xlsx";

/*
 * Importing issued invoices, received invoices and expenses from a spreadsheet
 * with a fixed set of columns, so an exported file (or the sample filled in by
 * hand) comes back in as-is. Invoices take one row per concept: consecutive rows
 * with the same number belong to the same invoice.
 */

export type ImportKind = "sales" | "purchases" | "expenses";

const CONCEPT_COLUMNS = [
  "Concepto - Inicio servicio",
  "Concepto - Fin servicio",
  "Concepto - Descripción",
  "Concepto - Descripción detallada",
  "Concepto - Base imponible unitaria",
  "Concepto - Cantidad",
  "Concepto - % descuento",
  "Concepto - Total base imponible",
  "Concepto - % IVA",
  "Concepto - Cuota IVA",
  "Concepto - % RE",
  "Concepto - Cuota RE",
  "Concepto - % Retención",
  "Concepto - Cuota Retención",
];

const contactColumns = (who: "Cliente" | "Proveedor") =>
  [
    "NIF",
    "Nombre o Razón Social",
    "Dirección",
    "Cód. Postal",
    "Población",
    "Provincia",
    "País",
    "Telf",
    "Fax",
    "Email",
  ].map((c) => `${who} - ${c}`);

const paymentColumns = (prefix: "Cobro" | "Pago", noun: "cobro" | "pago") => [
  `${prefix} - Fecha`,
  `${prefix} - Importe`,
  `${prefix} - Método de ${noun}`,
  `${prefix} - Tipo de método de ${noun}`,
  `${prefix} - Número de cuenta o tarjeta`,
];

const SAMPLE_CONTACT = [
  "B00000000",
  "Nombre de empresa de ejemplo",
  "Calle de ejemplo",
  "08080",
  "Barcelona",
  "Barcelona",
  "España",
  "933333333",
  "",
  "email@ejemplo.com",
];

export interface ImportKindConfig {
  label: string;
  /** Value of ?tipo= that preselects it. */
  param: string;
  columns: string[];
  /** Columns a file must have to be read as this kind. */
  required: string[];
  sample: Cell[][];
  sampleName: string;
  listPath: string;
  listLabel: string;
  noun: [singular: string, plural: string];
}

export const IMPORT_KINDS: Record<ImportKind, ImportKindConfig> = {
  sales: {
    get label() {
      return t("navigation.labels.issuedInvoices");
    },
    param: "emitidas",
    columns: [
      "Serie",
      "Número",
      "Período",
      "Número de factura que rectifica (sólo para facturas rectificativas)",
      "Fecha factura",
      "Fecha vencimiento",
      "Estado",
      "Tipo ingreso",
      "Notas privadas",
      "Notas en la factura",
      "Fecha operación",
      "Tipo operación",
      ...CONCEPT_COLUMNS,
      ...contactColumns("Cliente"),
      ...paymentColumns("Cobro", "cobro"),
    ],
    required: ["Número", "Fecha factura", "Concepto - Base imponible unitaria"],
    sample: [
      // prettier-ignore
      ["Facturas normales", "F-2026-0001", "2026-1T", "", "15/01/2026", "14/02/2026", "Cobrada", "705", "Anotaciones solo visibles por ti", "Texto impreso en la factura", "", "Nacional", "01/01/2026", "31/01/2026", "Diseño web", "Maquetación de la página de inicio", "1250", "2", "10", "2250", "21", "472,5", "", "", "15", "337,5", ...SAMPLE_CONTACT, "20/01/2026", "2385", "Ingreso/Transferencia", "Ingreso/Transferencia", ""],
      // prettier-ignore
      ["Facturas normales", "F-2026-0001", "", "", "", "", "", "", "", "", "", "", "", "", "Hosting anual", "", "100", "1", "0", "100", "21", "21", "", "", "15", "15", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
    ],
    sampleName: "plantilla-facturas-emitidas",
    listPath: KINDS.invoice.path,
    get listLabel() {
      return t("transfer.import.importKinds.salesListLabel");
    },
    get noun(): [string, string] {
      return [t("transfer.import.importKinds.salesNoun"), t("transfer.import.importKinds.salesNoun2")];
    },
  },
  purchases: {
    get label() {
      return t("navigation.labels.receivedInvoices");
    },
    param: "recibidas",
    columns: [
      "Número",
      "Período",
      "Fecha factura",
      "Fecha vencimiento",
      "Estado",
      "Tipo de gasto",
      "% Imputación",
      "Imputación a IVA",
      "Número DUA/H7 (solo para facturas de importación)",
      "Notas privadas",
      "Notas en la factura",
      "Fecha operación",
      "Tipo operación",
      ...CONCEPT_COLUMNS,
      ...contactColumns("Proveedor"),
      ...paymentColumns("Pago", "pago"),
    ],
    required: ["Número", "Fecha factura", "Concepto - Base imponible unitaria"],
    sample: [
      // prettier-ignore
      ["FR-2026-0001", "2026-1T", "10/01/2026", "09/02/2026", "Pagada", "6294", "100", "", "", "Portátil de trabajo", "", "", "Nacional", "", "", "Ratón inalámbrico", "", "45", "2", "0", "90", "21", "18,9", "", "", "", "", ...SAMPLE_CONTACT, "12/01/2026", "108,9", "Tarjeta", "Tarjeta", ""],
    ],
    sampleName: "plantilla-facturas-recibidas",
    listPath: PURCHASES_PATH,
    get listLabel() {
      return t("transfer.import.importKinds.purchasesListLabel");
    },
    get noun(): [string, string] {
      return [t("transfer.import.importKinds.salesNoun"), t("transfer.import.importKinds.salesNoun2")];
    },
  },
  expenses: {
    get label() {
      return t("navigation.labels.expenses");
    },
    param: "gastos",
    columns: [
      "Número recibo",
      "Período",
      "Fecha",
      "Importe",
      "% Imputación",
      "Tipo de gasto",
      "Concepto",
      "Notas privadas",
      "NIF",
      "Proveedor - Nombre o Razón Social",
      "Proveedor - Dirección",
      "Proveedor - Cód. Postal",
      "Proveedor - Población",
      "Proveedor - Provincia",
      "Proveedor - País",
      "Cliente - Teléfono",
      "Proveedor - Fax",
      "Proveedor - Email",
      "Método de pago",
      "Tipo de método de pago",
      "Número de cuenta o tarjeta",
    ],
    required: ["Fecha", "Importe", "Concepto"],
    sample: [
      // prettier-ignore
      ["123456", "2026-1T", "17/01/2026", "12,50", "100", "626", "Comisión de mantenimiento de la cuenta", "", "A28000115", "Banco de ejemplo S.A.", "", "", "", "", "España", "", "", "", "Cuenta principal", "Recibo bancario", ""],
    ],
    sampleName: "plantilla-gastos",
    listPath: EXPENSES_PATH,
    get listLabel() {
      return t("transfer.import.importKinds.expensesListLabel");
    },
    get noun(): [string, string] {
      return [t("transfer.import.importKinds.expensesNoun"), t("transfer.import.importKinds.expensesListLabel")];
    },
  },
};

/** Header text compared without accents, case or extra spaces. */
const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Looks a cell up by column name in a row of the file. */
type Getter = (row: string[], column: string) => string;

function columnGetter(header: string[]): { get: Getter; has: (column: string) => boolean } {
  const index = new Map(header.map((h, i) => [norm(h), i] as const));
  // Some expense files call the phone column "Cliente - Teléfono"; accept either spelling
  const aliases: Record<string, string[]> = {
    [norm("Cliente - Teléfono")]: [norm("Proveedor - Teléfono"), norm("Proveedor - Telf")],
  };
  const find = (column: string) => {
    const key = norm(column);
    if (index.has(key)) return index.get(key)!;
    return (aliases[key] ?? []).map((a) => index.get(a)).find((i) => i !== undefined);
  };
  return {
    get: (row, column) => {
      const i = find(column);
      return i === undefined ? "" : (row[i] ?? "").trim();
    },
    has: (column) => find(column) !== undefined,
  };
}

/** One document of the file, ready to import when it has no errors. */
export interface ImportItem {
  /** Spreadsheet row numbers (1 is the header). */
  rows: number[];
  number: string;
  date: string;
  contactName: string;
  total: Cents;
  errors: string[];
  warnings: string[];
  /** Adds the document to its store. */
  commit: () => void;
}

export interface ImportPreview {
  kind: ImportKind;
  items: ImportItem[];
  /** Problems with the file itself (missing columns…). */
  fileErrors: string[];
  /** Contacts the file will create when imported. */
  newContacts: Contact[];
}

interface Context {
  isLocked: (isoDate: string) => Period | null;
}

const blank = (row: string[]) => row.every((c) => !c.trim());

/** Payment method by its name, or by its type ("Tarjeta"), or the default one. */
function paymentMethodFor(name: string, type: string, warnings: string[]): string {
  const methods = settingsStore.get().paymentMethods;
  const byName = methods.find((m) => norm(m.name) === norm(name));
  if (byName) return byName.id;
  const typeValue = METHOD_TYPES.find(
    (t) => norm(t.sourceLabel) === norm(type) || norm(t.sourceLabel) === norm(name),
  )?.value;
  const byType = typeValue && methods.find((m) => m.type === typeValue && m.active);
  if (byType) return byType.id;
  if (name || type) warnings.push(t("transfer.import.paymentMethodFor.methodPayment", { value: name || type }));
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
const isPaidStatus = (text: string) => /^(pagad|cobrad)[oa]s?$/.test(norm(text));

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
function parseLines(
  rows: string[][],
  get: Getter,
  chargesVat: boolean,
  errors: string[],
  warnings: string[],
  rowNumbers: number[],
): ParsedLines {
  const lines: SalesLine[] = [];
  const withholdings = new Set<WithholdingKind>();
  rows.forEach((row, i) => {
    const at = t("transfer.import.at.message", { value: rowNumbers[i] });
    const concept = get(row, "Concepto - Descripción");
    const unit = get(row, "Concepto - Base imponible unitaria");
    // A row with no concept only carries a payment
    if (!concept && !unit) return;
    const unitPrice = parseAmount(unit);
    if (unitPrice === null) {
      errors.push(t("transfer.import.parseLines.base", { at }));
      return;
    }
    const quantity = get(row, "Concepto - Cantidad") ? parseAmount(get(row, "Concepto - Cantidad")) : 1;
    if (quantity === null) errors.push(t("transfer.import.parseLines.quantity", { at }));
    const discountText = get(row, "Concepto - % descuento");
    const discount = discountText ? parsePercent(discountText) : 0;
    if (discount === null || discount < 0 || discount > 100)
      errors.push(t("transfer.import.parseLines.discount", { at }));
    const vatText = get(row, "Concepto - % IVA");
    const vatPercent = vatText ? parsePercent(vatText) : chargesVat ? 21 : 0;
    const vatRate = vatPercent === null ? null : vatRateFromPercent(vatPercent);
    if (vatRate === null) errors.push(t("transfer.import.parseLines.typeVat", { at, vatText }));
    const reText = get(row, "Concepto - % RE");
    const rePercent = reText ? parsePercent(reText) : 0;
    const surchargeRate = rePercent === null ? null : surchargeRateFromPercent(rePercent);
    if (surchargeRate === null) errors.push(t("transfer.import.parseLines.surcharge", { at }));
    const whText = get(row, "Concepto - % Retención");
    const whPercent = whText ? parsePercent(whText) : 0;
    const withholding = whPercent === null ? null : withholdingFromPercent(whPercent);
    if (withholding === null) errors.push(t("transfer.import.parseLines.withholding", { at, whText }));
    else withholdings.add(withholding);
    const from = get(row, "Concepto - Inicio servicio");
    const to = get(row, "Concepto - Fin servicio");
    if (from && !parseDate(from)) errors.push(t("transfer.import.parseLines.startService", { at }));
    if (to && !parseDate(to)) errors.push(t("transfer.import.parseLines.service", { at }));
    const line: SalesLine = {
      id: newId(),
      concept,
      detail: get(row, "Concepto - Descripción detallada") || undefined,
      serviceFrom: parseDate(from) ?? undefined,
      serviceTo: parseDate(to) ?? undefined,
      unitPrice: unitPrice,
      quantity: quantity ?? 1,
      discount: (discount ?? 0) / 100,
      vatRate: vatRate ?? 0,
      surchargeRate: surchargeRate || undefined,
    };
    const stated = parseAmount(get(row, "Concepto - Total base imponible"));
    const computed = invoiceTotals([line]).base;
    if (stated !== null && Math.abs(eurosToCents(stated) - computed) > 1)
      warnings.push(
        t("transfer.import.parseLines.baseTotalFile", { at, stated, centsToEuros: centsToEuros(computed) }),
      );
    lines.push(line);
  });
  if (lines.length === 0) errors.push(t("transfer.import.parseLines.concept"));
  if (withholdings.size > 1) errors.push(t("transfer.import.parseLines.conceptsWithholdings"));
  return { lines, withholding: [...withholdings][0] ?? "none" };
}

function requiredDate(text: string, label: string, errors: string[]): string {
  if (!text) {
    errors.push(t("transfer.import.requiredDate.message", { label }));
    return "";
  }
  const iso = parseDate(text);
  if (!iso)
    errors.push(
      t("transfer.import.requiredDate.message2", { upperCase: label[0]!.toUpperCase(), slice: label.slice(1), text }),
    );
  return iso ?? "";
}

function optionalDate(text: string, label: string, errors: string[]): string | null {
  if (!text) return null;
  const iso = parseDate(text);
  if (!iso) errors.push(t("transfer.import.optionalDate.message", { label, text }));
  return iso;
}

function lockedError(date: string, ctx: Context, errors: string[]) {
  const locked = date ? ctx.isLocked(date) : null;
  if (locked) errors.push(t("transfer.import.lockedError.closed", { quarter: locked.quarter, year: locked.year }));
}

function parseSales(body: { row: string[]; line: number }[], get: Getter, ctx: Context): ImportPreview {
  const contacts = new ContactResolver("client");
  const accepted: SalesDocument[] = [];
  // Rows without an income type take the one proposed for the main activity, as new invoices do
  const proposedIncomeType = defaultIncomeAccount(settingsStore.get().tax.activities[0]);
  const items = groupRows(body, (r) => `${get(r.row, "Serie")}|${get(r.row, "Número")}`.replace(/^\|$/, "")).map(
    (group): ImportItem => {
      const rows = group.map((g) => g.row);
      const first = rows[0]!;
      const at = (column: string) => get(first, column);
      const errors: string[] = [];
      const warnings: string[] = [];
      const number = at("Número");
      if (!number) errors.push(t("transfer.import.items.numberInvoice"));
      const issuedOn = requiredDate(at("Fecha factura"), t("transfer.import.issuedOn.dateInvoice"), errors);
      const dueOn = optionalDate(at("Fecha vencimiento"), t("transfer.import.dueOn.dateDueDate"), errors);
      const operationOn = optionalDate(at("Fecha operación"), t("transfer.import.operationOn.dateOperation"), errors);
      // A series of the settings by its name; otherwise the built-in series that the name suggests
      const named = invoiceSeriesList().find((series) => norm(series.name) === norm(at("Serie")));
      const rectifying = named ? named.type === "rectifying" : norm(at("Serie")).includes("rectificativa");
      const seriesRef = named
        ? seriesRefOf(named)
        : { series: rectifying ? ("rectifying" as const) : ("normal" as const) };
      if (named && seriesRef.seriesId && number && !parseSeriesNumber(named.mask, number))
        errors.push(t("transfer.import.items.number", { number, mask: named.mask, name: named.name }));
      const operationType: OperationType | null = at("Tipo operación")
        ? operationFor(at("Tipo operación"), OPERATION_TYPES)
        : "national";
      if (!operationType) errors.push(t("transfer.import.items.typeOperation", { at: at("Tipo operación") }));
      const incomeType = (
        at("Tipo ingreso")
          ? accountCode(
              at("Tipo ingreso"),
              INCOME_TYPE_GROUPS.flatMap((g) => g.options),
            )
          : proposedIncomeType
      ) as IncomeType | null;
      if (!incomeType || !INCOME_TYPES.has(incomeType))
        errors.push(t("transfer.import.items.typeIncome", { at: at("Tipo ingreso") }));
      const client = contacts.resolve((c) => at(c), "Cliente");
      if (!client) errors.push(t("transfer.import.items.clientTaxId"));
      const clientTaxIdError = client && contacts.taxIdError(client, "cliente");
      if (clientTaxIdError) errors.push(clientTaxIdError);
      const { lines, withholding } = parseLines(
        rows,
        get,
        operationChargesVat(operationType ?? "national"),
        errors,
        warnings,
        group.map((g) => g.line),
      );

      let rectifiesId: string | undefined;
      const rectifiesNumber = at("Número de factura que rectifica (sólo para facturas rectificativas)");
      if (rectifiesNumber) {
        rectifiesId = salesStore.all().find((d) => d.kind === "invoice" && d.number === rectifiesNumber)?.id;
        if (!rectifiesId) warnings.push(t("transfer.import.items.invoice", { rectifiesNumber }));
      }

      const year = issuedOn.slice(0, 4);
      const taken = (d: SalesDocument) =>
        d.kind === "invoice" && d.number === number && d.issuedOn.slice(0, 4) === year;
      if (number && issuedOn && salesStore.all().some(taken))
        errors.push(t("transfer.import.items.invoice2", { number, year }));
      else if (number && issuedOn && accepted.some(taken))
        errors.push(t("transfer.import.items.invoiceFile", { number }));
      lockedError(issuedOn, ctx, errors);

      // Each row with a date is a collection; without an amount it collects what is left
      const total = invoiceTotals(lines, WITHHOLDING_RATES[withholding]).total;
      const payments: Payment[] = [];
      for (const row of rows) {
        const date = get(row, "Cobro - Fecha");
        if (!date) continue;
        const iso = optionalDate(date, t("transfer.import.iso.dateCollection"), errors);
        const amountText = get(row, "Cobro - Importe");
        const amount = amountText ? parseAmount(amountText) : null;
        if (amountText && amount === null) errors.push(t("transfer.import.items.amountCollection", { amountText }));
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
            warnings,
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
      if (errors.length === 0) accepted.push(doc);
      return {
        rows: group.map((g) => g.line),
        number,
        date: issuedOn,
        contactName: client?.name ?? "",
        total: errors.length ? cents(0) : documentTotals(doc).total,
        errors,
        warnings,
        commit: () => salesStore.issue(doc, { imported: true }),
      };
    },
  );
  return { kind: "sales", items, fileErrors: [], newContacts: contacts.created };
}

function parsePurchases(body: { row: string[]; line: number }[], get: Getter, ctx: Context): ImportPreview {
  const contacts = new ContactResolver("supplier");
  const accepted: PurchaseInvoice[] = [];
  const items = groupRows(body, (r) => get(r.row, "Número")).map((group): ImportItem => {
    const rows = group.map((g) => g.row);
    const first = rows[0]!;
    const at = (column: string) => get(first, column);
    const errors: string[] = [];
    const warnings: string[] = [];
    const number = at("Número");
    const issuedOn = requiredDate(at("Fecha factura"), t("transfer.import.issuedOn.dateInvoice"), errors);
    const dueOn = optionalDate(at("Fecha vencimiento"), t("transfer.import.dueOn.dateDueDate"), errors);
    const operationOn = optionalDate(at("Fecha operación"), t("transfer.import.operationOn.dateOperation"), errors);
    const operationType: PurchaseOperationType | null = at("Tipo operación")
      ? operationFor(at("Tipo operación"), PURCHASE_OPERATION_TYPES)
      : "national";
    if (!operationType) errors.push(t("transfer.import.items.typeOperation", { at: at("Tipo operación") }));
    const expenseType = (
      at("Tipo de gasto")
        ? accountCode(
            at("Tipo de gasto"),
            EXPENSE_TYPE_GROUPS.flatMap((g) => g.options),
          )
        : "600"
    ) as ExpenseType | null;
    if (!expenseType || !EXPENSE_TYPES.has(expenseType))
      errors.push(t("transfer.import.items.typeExpense", { at: at("Tipo de gasto") }));
    const imputation = at("% Imputación") ? parsePercent(at("% Imputación")) : 100;
    if (imputation === null || !isValidImputation(imputation)) errors.push(t("transfer.import.items.number2"));
    const vatImputation = at("Imputación a IVA") ? parsePercent(at("Imputación a IVA")) : null;
    if (at("Imputación a IVA") && (vatImputation === null || !isValidImputation(vatImputation)))
      errors.push(t("transfer.import.items.vat"));
    const supplier = contacts.resolve((c) => at(c), "Proveedor");
    if (!supplier) errors.push(t("transfer.import.items.supplierTaxId"));
    const supplierTaxIdError = supplier && contacts.taxIdError(supplier, "proveedor");
    if (supplierTaxIdError) errors.push(supplierTaxIdError);
    const { lines, withholding } = parseLines(
      rows,
      get,
      purchaseCarriesVat(operationType ?? "national"),
      errors,
      warnings,
      group.map((g) => g.line),
    );
    const totals = invoiceTotals(lines, WITHHOLDING_RATES[withholding]);

    if (supplier && number && issuedOn) {
      const candidate = { supplierId: supplier.id, number, issuedOn };
      if (isDuplicatePurchase(candidate, purchasesStore.all()))
        errors.push(t("transfer.import.items.invoice3", { number }));
      else if (isDuplicatePurchase(candidate, accepted))
        errors.push(t("transfer.import.items.invoiceFile", { number }));
    }
    if (!number) errors.push(t("transfer.import.items.numberInvoice"));
    lockedError(issuedOn, ctx, errors);

    const payments: Payment[] = [];
    for (const row of rows) {
      const date = get(row, "Pago - Fecha");
      if (!date) continue;
      const iso = optionalDate(date, t("transfer.import.iso.datePayment"), errors);
      const amountText = get(row, "Pago - Importe");
      const amount = amountText ? parseAmount(amountText) : null;
      if (amountText && amount === null) errors.push(t("transfer.import.items.amountPayment", { amountText }));
      if (!iso) continue;
      payments.push({
        id: newId(),
        date: iso,
        amount: amount === null ? cents(totals.total - sumBy(payments, (p) => p.amount)) : eurosToCents(amount),
        paymentMethodId: paymentMethodFor(
          get(row, "Pago - Método de pago"),
          get(row, "Pago - Tipo de método de pago"),
          warnings,
        ),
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
      errors.push(t("transfer.import.items.paymentsTotal"));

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
    if (errors.length === 0) accepted.push(doc);
    return {
      rows: group.map((g) => g.line),
      number,
      date: issuedOn,
      contactName: supplier?.name ?? "",
      total: errors.length ? cents(0) : totals.total,
      errors,
      warnings,
      commit: () => purchasesStore.add(doc),
    };
  });
  return { kind: "purchases", items, fileErrors: [], newContacts: contacts.created };
}

function parseExpenses(body: { row: string[]; line: number }[], get: Getter, ctx: Context): ImportPreview {
  const accepted: Expense[] = [];
  const items = body.map(({ row, line }): ImportItem => {
    const at = (column: string) => get(row, column);
    const errors: string[] = [];
    const warnings: string[] = [];
    const date = requiredDate(at("Fecha"), "fecha", errors);
    const amount = parseAmount(at("Importe"));
    if (amount === null)
      errors.push(
        at("Importe") ? t("transfer.import.items.amount", { at: at("Importe") }) : t("transfer.import.items.amount2"),
      );
    const imputation = at("% Imputación") ? parsePercent(at("% Imputación")) : 100;
    if (imputation === null || !isValidImputation(imputation)) errors.push(t("transfer.import.items.number2"));
    const expenseType = (
      at("Tipo de gasto")
        ? accountCode(
            at("Tipo de gasto"),
            EXPENSE_TYPE_GROUPS.flatMap((g) => g.options),
          )
        : "629"
    ) as ExpenseType | null;
    if (!expenseType || !EXPENSE_TYPES.has(expenseType))
      errors.push(t("transfer.import.items.typeExpense", { at: at("Tipo de gasto") }));
    const concept = at("Concepto");
    if (!concept) errors.push(t("transfer.import.items.concept"));
    lockedError(date, ctx, errors);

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
      payment:
        methodName || methodType ? { date, paymentMethodId: paymentMethodFor(methodName, methodType, warnings) } : null,
      rental: false,
      privateNotes: at("Notas privadas"),
    };
    if (errors.length === 0) {
      const identity = expenseIdentity(expense);
      const known = [...expensesStore.all(), ...accepted].map(expenseIdentity);
      if (isDuplicateExpense({ ...identity, id: undefined }, known)) errors.push(t("transfer.import.items.expense"));
      else accepted.push(expense);
    }
    return {
      rows: [line],
      number: expense.number,
      date,
      contactName: supplier?.name ?? name,
      total: errors.length ? cents(0) : expense.amount,
      errors,
      warnings,
      commit: () => expensesStore.add(expense),
    };
  });
  return { kind: "expenses", items, fileErrors: [], newContacts: [] };
}

/** Reads the rows of a file (header first) as documents of `kind`, with what's wrong with each. */
export function previewImport(kind: ImportKind, table: string[][], ctx: Context): ImportPreview {
  const headerIndex = table.findIndex((row) => !blank(row));
  const empty: ImportPreview = { kind, items: [], fileErrors: [], newContacts: [] };
  if (headerIndex < 0) return { ...empty, fileErrors: [t("transfer.import.previewImport.file")] };
  const header = table[headerIndex]!;
  const { get, has } = columnGetter(header);
  const missing = IMPORT_KINDS[kind].required.filter((c) => !has(c));
  if (missing.length)
    return {
      ...empty,
      fileErrors: [
        t("transfer.import.previewImport.template", {
          join: missing.map((c) => `«${c}»`).join(", "),
          lowerCase: IMPORT_KINDS[kind].label.toLowerCase(),
        }),
      ],
    };
  const body = table
    .map((row, i) => ({ row, line: i + 1 }))
    .slice(headerIndex + 1)
    .filter((r) => !blank(r.row));
  if (body.length === 0) return { ...empty, fileErrors: [t("transfer.import.previewImport.file2")] };
  if (kind === "sales") return parseSales(body, get, ctx);
  if (kind === "purchases") return parsePurchases(body, get, ctx);
  return parseExpenses(body, get, ctx);
}

/** Adds the valid documents, and the contacts they need, to the stores. Returns how many were imported. */
export function commitImport(preview: ImportPreview): number {
  const valid = preview.items.filter((i) => i.errors.length === 0);
  const role: ContactRole = preview.kind === "sales" ? "client" : "supplier";
  const used = new Set(valid.map((i) => i.contactName));
  for (const contact of preview.newContacts) if (used.has(contact.name)) contactsStore.add(role, contact);
  for (const item of valid) item.commit();
  return valid.length;
}
