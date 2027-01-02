import {
  isOtherEuCountry,
  countryOf,
  filingStatus,
  invoiceTotals,
  normalizeHeader,
  periodKey,
  quarterOfMonth,
  sumBy,
  type Cents,
  type FileDocument,
  type ImportKind,
  type OperationType,
  type Period,
  type PurchaseOperationType,
} from "@cuentalibre/core";
import type { Contact, Expense, PurchaseInvoice, SalesDocument } from "@cuentalibre/contracts";
import type { LineCell } from "@/features/sales/document-editor";
import { documentTotals } from "@/features/sales/sales-model";
import {
  previewDocuments,
  type ImportContext,
  type ImportIssue,
  type ImportIssueCode,
  type ImportItem,
  type ImportPreview,
  type SavedDocument,
} from "./import-model";

/*
 * Reviewing another app's spreadsheet before importing it: the documents read from it, where each
 * one stands, and what is in doubt about it. Doubts are settled in the document's own form, and the
 * answer can go to the others that share them.
 */

export type DocumentStatus = "ready" | "pending" | "saving" | "imported" | "owned";

export interface ReviewDocument {
  key: string;
  kind: ImportKind;
  /** The cells it was read from, corrections included. */
  file: FileDocument;
  item: ImportItem;
  status: DocumentStatus;
  /** What is left to settle. */
  doubts: ImportIssue[];
  /** Null when its date can't be read. */
  period: Period | null;
}

/** Who the document is with; an expense may only have its concept. */
export const documentName = ({ kind, file, item }: ReviewDocument) =>
  item.contactName ||
  (kind === "expenses" ? (item.document as Expense).concept || (file.rows[0]!.cells["Concepto"] ?? "").trim() : "");

/** What the user has settled about a document: itself, or with another that shared its doubts. */
export interface DocumentAnswer {
  saved?: SavedDocument;
  /** Cells of its first row, corrected as those of the other document. */
  cells?: Record<string, string>;
  /** The kind of operation is right, whatever the contact's country. */
  operationChecked?: boolean;
}

export type Answers = ReadonlyMap<string, DocumentAnswer>;

export interface Review {
  documents: ReviewDocument[];
  previews: Record<ImportKind, ImportPreview>;
}

export interface ReviewContext {
  isLocked: ImportContext["isLocked"];
  /** The ID each document was imported with, while it is still in cuentalibre. */
  imported: ReadonlyMap<string, string>;
  /** Those whose answer from the server hasn't come. */
  saving: ReadonlySet<string>;
}

export const REVIEW_KINDS: ImportKind[] = ["sales", "purchases", "expenses"];

function corrected(file: FileDocument, cells: Record<string, string> | undefined): FileDocument {
  if (!cells) return file;
  const [first, ...others] = file.rows;
  return { ...file, rows: [{ ...first!, cells: { ...first!.cells, ...cells } }, ...others] };
}

const periodOf = (isoDate: string): Period | null =>
  isoDate ? { year: Number(isoDate.slice(0, 4)), quarter: quarterOfMonth(Number(isoDate.slice(5, 7)) - 1) } : null;

/** Where every document stands, and what is in doubt about it. */
export function reviewDocuments(
  files: Record<ImportKind, FileDocument[]>,
  answers: Answers,
  { isLocked, imported, saving }: ReviewContext,
): Review {
  const documents: ReviewDocument[] = [];
  const read = (kind: ImportKind) => {
    const own = files[kind].map((file) => corrected(file, answers.get(file.key)?.cells));
    const preview = previewDocuments(
      kind,
      own.map((file) => file.rows),
      { isLocked, review: { imported: new Set(imported.values()), saved: own.map((f) => answers.get(f.key)?.saved) } },
    );
    preview.items.forEach((item, i) => {
      const file = own[i]!;
      const doubts = item.issues.filter(
        ({ code }) => code !== "owned" && !(code === "foreign" && answers.get(file.key)?.operationChecked),
      );
      const status: DocumentStatus = saving.has(file.key)
        ? "saving"
        : imported.has(file.key)
          ? "imported"
          : item.issues.some(({ code }) => code === "owned")
            ? "owned"
            : doubts.length
              ? "pending"
              : "ready";
      documents.push({ key: file.key, kind, file, item, status, doubts, period: periodOf(item.date) });
    });
    return preview;
  };
  const previews = { sales: read("sales"), purchases: read("purchases"), expenses: read("expenses") };
  return { documents, previews };
}

const FIELDS: Record<string, string> = {
  Número: "number",
  "Número recibo": "number",
  "Fecha factura": "issuedOn",
  Fecha: "date",
  "Fecha vencimiento": "dueOn",
  "Fecha operación": "operationOn",
  "Tipo operación": "operationType",
  "Tipo ingreso": "incomeType",
  "Tipo de gasto": "expenseType",
  "% Imputación": "imputation",
  "Imputación a IVA": "vatImputation",
  "Concepto - % Retención": "withholding",
  Concepto: "concept",
  Importe: "amount",
};

/** The form field a doubt is about, as its `data-field`. */
export function doubtField({ cells }: ImportIssue): string {
  const column = cells[0]?.column ?? "";
  if (FIELDS[column]) return FIELDS[column];
  if (column.startsWith("Cliente - ")) return "clientId";
  if (column.startsWith("Proveedor - ")) return "supplierId";
  return /^(Cobro|Pago) - /.test(column) ? "payments" : "lines";
}

const LINE_CELLS: Record<string, LineCell> = {
  "Concepto - Base imponible unitaria": "unitPrice",
  "Concepto - Cantidad": "quantity",
  "Concepto - % descuento": "discount",
  "Concepto - % IVA": "vatRate",
  "Concepto - % RE": "surchargeRate",
  "Concepto - Inicio servicio": "serviceFrom",
  "Concepto - Fin servicio": "serviceTo",
};

/** The cells in doubt of each concept, in the document's order. Rows that only carry a payment aren't concepts. */
export function lineDoubts({ file, doubts }: Pick<ReviewDocument, "file" | "doubts">): LineCell[][] {
  const cells = doubts.filter((d) => doubtField(d) === "lines").flatMap((d) => d.cells);
  return file.rows.flatMap((row, i) =>
    ["Concepto - Descripción", "Concepto - Base imponible unitaria"].some((c) => row.cells[c]?.trim())
      ? [cells.flatMap(({ row, column }) => (row === i && LINE_CELLS[column]) || [])]
      : [],
  );
}

const TYPE_COLUMNS: Record<ImportKind, string> = {
  sales: "Tipo ingreso",
  purchases: "Tipo de gasto",
  expenses: "Tipo de gasto",
};

/** What others with the same doubt have in common with the document, or null for doubts that are its own. */
function sharedBy({ kind, file, item }: ReviewDocument, code: ImportIssueCode): string | null {
  const cell = (column: string) => normalizeHeader(file.rows[0]!.cells[column] ?? "");
  if (code === "taxId" || code === "foreign")
    return `${normalizeHeader(item.contact?.name ?? "")}|${item.contact?.taxId ?? ""}`;
  if (code === "account") return cell(TYPE_COLUMNS[kind]);
  return code === "operation" ? cell("Tipo operación") : null;
}

/** What a document's answer settles in the others still pending that share its doubts. */
export interface SharedAnswer {
  answers: Map<string, DocumentAnswer>;
  /** The doubts it settles. */
  codes: ImportIssueCode[];
}

export function sharedAnswer(
  settled: ReviewDocument,
  { document, contact }: SavedDocument,
  documents: ReviewDocument[],
  before: Answers,
): SharedAnswer {
  const { kind } = settled;
  const party = kind === "sales" ? "Cliente" : "Proveedor";
  const cellsFor = (code: ImportIssueCode): Record<string, string> => {
    if (code === "taxId") return { [`${party} - NIF`]: contact!.taxId, [`${party} - País`]: contact!.country ?? "" };
    if (code === "account")
      return { [TYPE_COLUMNS[kind]]: "incomeType" in document ? document.incomeType : document.expenseType };
    return { "Tipo operación": (document as SalesDocument | PurchaseInvoice).operationType };
  };
  const answers = new Map<string, DocumentAnswer>();
  const codes = new Set<ImportIssueCode>();
  for (const other of documents) {
    if (other.key === settled.key || other.kind !== kind || other.status !== "pending") continue;
    for (const { code } of settled.doubts) {
      const shared = sharedBy(settled, code);
      if (shared === null || !other.doubts.some((d) => d.code === code) || sharedBy(other, code) !== shared) continue;
      const answer = answers.get(other.key) ?? before.get(other.key);
      answers.set(other.key, {
        ...answer,
        cells: { ...answer?.cells, ...cellsFor(code) },
        ...(code === "foreign" && { operationChecked: true }),
      });
      codes.add(code);
    }
  }
  return { answers, codes: [...codes] };
}

/** The operation a foreign party's invoice without VAT most likely is: services, unless the user says otherwise. */
export function foreignOperation(kind: ImportKind, contact: Contact): OperationType | PurchaseOperationType {
  if (isOtherEuCountry(countryOf(contact))) return "intraEu";
  return kind === "sales" ? "notSubject" : "reverseCharge";
}

/** The pending document to open after one: the next in the list, or from its start. */
export function nextPending(documents: ReviewDocument[], key: string, settled: ReadonlySet<string>) {
  const at = documents.findIndex((d) => d.key === key);
  return [...documents.slice(at + 1), ...documents.slice(0, at)].find(
    (d) => d.status === "pending" && !settled.has(d.key),
  );
}

/** A quarter's income and expenses, before taxes, in the file and in cuentalibre. */
export interface QuarterCheck {
  period: Period;
  income: { file: Cents; app: Cents };
  expenses: { file: Cents; app: Cents };
  /** Documents of the file that aren't in cuentalibre. */
  missing: number;
}

export function checkQuarters(
  documents: ReviewDocument[],
  app: { sales: SalesDocument[]; purchases: PurchaseInvoice[]; expenses: Expense[] },
): QuarterCheck[] {
  const periods = new Map<string, Period>();
  for (const { period } of documents) if (period) periods.set(periodKey(period), period);
  return [...periods.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, period]) => {
      const inQuarter = (isoDate: string) => periodKey(periodOf(isoDate)!) === key;
      const own = documents.filter((d) => d.period && periodKey(d.period) === key);
      const invoices = app.sales.filter((d) => d.kind === "invoice" && d.status !== "voided" && inQuarter(d.issuedOn));
      return {
        period,
        income: {
          file: sumBy(own, (d) => (d.kind === "sales" ? d.item.base : (0 as Cents))),
          app: sumBy(invoices, (d) => documentTotals(d).base),
        },
        expenses: {
          file: sumBy(own, (d) => (d.kind === "sales" ? (0 as Cents) : d.item.base)),
          app: (sumBy(
            app.purchases.filter((p) => inQuarter(p.issuedOn)),
            (p) => invoiceTotals(p.lines).base,
          ) +
            sumBy(
              app.expenses.filter((e) => inQuarter(e.date)),
              (e) => e.amount,
            )) as Cents,
        },
        missing: own.filter((d) => d.status !== "imported" && d.status !== "owned").length,
      };
    });
}

/** The file's quarters that have ended and aren't closed, and whether their returns were due by now. */
export function quartersToFile(documents: ReviewDocument[], closed: ReadonlySet<string>, today: Date) {
  const periods = new Map<string, Period>();
  for (const { period } of documents) if (period) periods.set(periodKey(period), period);
  return [...periods.entries()]
    .filter(([key]) => !closed.has(key))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, period]) => ({ period, status: filingStatus(period.year, period.quarter, today) }))
    .filter(({ status }) => status === "open" || status === "closed")
    .map(({ period, status }) => ({ period, due: status === "closed" }));
}
