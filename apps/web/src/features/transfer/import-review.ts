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
import { documentTotals } from "@/features/sales/sales-model";
import {
  previewDocuments,
  type ImportContext,
  type ImportIssue,
  type ImportIssueCode,
  type ImportItem,
  type ImportPreview,
} from "./import-model";

/*
 * Reviewing another app's spreadsheet before importing it: the documents read from it, where
 * each one stands, and what there is to decide about them, grouped by cause so one answer
 * settles many. Corrections change cells of the file, and the documents are read again.
 */

/** Documents already in cuentalibre aren't a decision: they are skipped. */
export type DecisionCode = Exclude<ImportIssueCode, "owned">;

export type DocumentStatus = "ready" | "pending" | "saving" | "imported" | "owned" | "noTaxId" | "blocked";

export interface ReviewDocument {
  key: string;
  kind: ImportKind;
  /** The cells it was read from, corrections included. */
  file: FileDocument;
  item: ImportItem;
  status: DocumentStatus;
  /** Null when its date can't be read. */
  period: Period | null;
}

/** Who the document is with; an expense may only have its concept. */
export const documentName = ({ kind, file, item }: ReviewDocument) =>
  item.contactName || (kind === "expenses" ? (file.rows[0]!.cells["Concepto"] ?? "").trim() : "");

export interface Decision {
  id: string;
  code: DecisionCode;
  kind: ImportKind;
  documents: ReviewDocument[];
}

export interface Correction {
  document: string;
  /** The document's row, from 0. */
  row: number;
  column: string;
  value: string;
}

/** A decision already made, which can be undone until its documents are imported. */
export interface Settled {
  id: string;
  code: DecisionCode;
  kind: ImportKind;
  how: "fixed" | "left";
  documents: string[];
  corrections: Correction[];
}

export interface Review {
  documents: ReviewDocument[];
  decisions: Decision[];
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

/** The order decisions are shown in: first those that keep more from being imported. */
const DECISION_CODES: DecisionCode[] = [
  "taxId",
  "cell",
  "locked",
  "repeated",
  "operation",
  "account",
  "foreign",
  "total",
];

function corrected(file: FileDocument, corrections: Correction[]): FileDocument {
  const own = corrections.filter((c) => c.document === file.key);
  if (own.length === 0) return file;
  const rows = file.rows.map((row) => ({ ...row, cells: { ...row.cells } }));
  for (const { row, column, value } of own) rows[row]!.cells[column] = value;
  return { ...file, rows };
}

const periodOf = (isoDate: string): Period | null =>
  isoDate ? { year: Number(isoDate.slice(0, 4)), quarter: quarterOfMonth(Number(isoDate.slice(5, 7)) - 1) } : null;

/** Where every document stands, and what is left to decide. */
export function reviewDocuments(
  files: Record<ImportKind, FileDocument[]>,
  settled: Settled[],
  { isLocked, imported, saving }: ReviewContext,
): Review {
  const corrections = settled.flatMap((s) => s.corrections);
  const left = new Set(
    settled.filter((s) => s.how === "left").flatMap((s) => s.documents.map((key) => `${s.code}|${key}`)),
  );
  const context: ImportContext = { isLocked, review: { imported: new Set(imported.values()) } };
  const decisions = new Map<string, Decision>();
  const documents: ReviewDocument[] = [];

  const read = (kind: ImportKind) => {
    const own = files[kind].map((file) => corrected(file, corrections));
    const preview = previewDocuments(
      kind,
      own.map((file) => file.rows),
      context,
    );
    preview.items.forEach((item, i) => {
      const file = own[i]!;
      const open = item.issues.filter((issue) => !left.has(`${issue.code}|${file.key}`));
      const status: DocumentStatus = saving.has(file.key)
        ? "saving"
        : imported.has(file.key)
          ? "imported"
          : item.issues.some((issue) => issue.code === "owned")
            ? "owned"
            : open.length
              ? "pending"
              : item.issues.some((issue) => issue.code === "taxId")
                ? "noTaxId"
                : item.errors.length
                  ? "blocked"
                  : "ready";
      const document: ReviewDocument = { key: file.key, kind, file, item, status, period: periodOf(item.date) };
      documents.push(document);
      if (status !== "pending") return;
      for (const code of new Set(open.map((issue) => issue.code as DecisionCode))) {
        const id = `${code}-${kind}`;
        const decision = decisions.get(id) ?? { id, code, kind, documents: [] };
        decision.documents.push(document);
        decisions.set(id, decision);
      }
    });
    return preview;
  };

  const previews = { sales: read("sales"), purchases: read("purchases"), expenses: read("expenses") };
  return {
    documents,
    previews,
    decisions: [...decisions.values()].sort((a, b) => DECISION_CODES.indexOf(a.code) - DECISION_CODES.indexOf(b.code)),
  };
}

/** One question of a decision's dialog: its answer changes the same cells of every document in it. */
export interface Question {
  id: string;
  documents: ReviewDocument[];
  /** Everything of the decision's kind that is wrong, to be fixed in one go. */
  issues: ImportIssue[];
  contact?: Contact;
  /** The cells to fill in, with what they hold now or the answer proposed. */
  fields: { row: number; column: string; value: string; proposed: boolean }[];
}

const TYPE_COLUMNS: Record<ImportKind, string> = {
  sales: "Tipo ingreso",
  purchases: "Tipo de gasto",
  expenses: "Tipo de gasto",
};

/** The operation a foreign party's invoice without VAT most likely is: services, unless the user says otherwise. */
export function foreignOperation(kind: ImportKind, contact: Contact): OperationType | PurchaseOperationType {
  if (isOtherEuCountry(countryOf(contact))) return "intraEu";
  return kind === "sales" ? "notSubject" : "reverseCharge";
}

/** What to ask to settle a decision: once per contact or category when they share the answer, else per document. */
export function decisionQuestions({ code, kind, documents }: Decision, defaultType: string): Question[] {
  const questions = new Map<string, Question>();
  for (const document of documents) {
    const issues = document.item.issues.filter((i) => i.code === code);
    const cells = new Map(issues.flatMap((i) => i.cells).map((c) => [`${c.row}|${c.column}`, c]));
    const { contact } = document.item;
    const cell = (row: number, column: string) => (document.file.rows[row]?.cells[column] ?? "").trim();
    const id =
      code === "taxId" || code === "foreign"
        ? `${normalizeHeader(contact?.name ?? "")}|${contact?.taxId ?? ""}`
        : code === "account"
          ? normalizeHeader(cell(0, TYPE_COLUMNS[kind]))
          : code === "operation"
            ? normalizeHeader(cell(0, "Tipo operación"))
            : code === "locked"
              ? periodKey(document.period!)
              : document.key;
    const known = questions.get(id);
    if (known) {
      known.documents.push(document);
      continue;
    }
    const proposal =
      code === "foreign" && contact
        ? foreignOperation(kind, contact)
        : code === "account"
          ? defaultType
          : code === "operation"
            ? "national"
            : null;
    questions.set(id, {
      id,
      documents: [document],
      issues,
      contact,
      fields: [...cells.values()].map(({ row, column }) => ({
        row,
        column,
        value: proposal ?? cell(row, column),
        proposed: proposal !== null,
      })),
    });
  }
  return [...questions.values()];
}

/** The cells a question's answer changes, in every document it asks about. */
export function answerCorrections(question: Question, values: string[]): Correction[] {
  return question.documents.flatMap((document) =>
    question.fields.map(({ row, column }, i) => ({ document: document.key, row, column, value: values[i]!.trim() })),
  );
}

/**
 * What is still wrong in the cells a question asks for, once answered. Problems that only show up
 * in other cells don't count: the document goes back to the decisions, which ask for those.
 */
export const unsolvedIssues = ({ fields }: Question, code: DecisionCode, after: ReviewDocument): ImportIssue[] =>
  after.item.issues.filter(
    (issue) =>
      issue.code === code && issue.cells.some((c) => fields.some((f) => f.row === c.row && f.column === c.column)),
  );

/** Keeping what the file says. A category cuentalibre doesn't have becomes the default one. */
export function leaveDecision({ code, kind, documents }: Decision, id: string): Settled {
  const keys = documents.map((d) => d.key);
  const corrections =
    code === "account" ? keys.map((document) => ({ document, row: 0, column: TYPE_COLUMNS[kind], value: "" })) : [];
  return { id, code, kind, how: "left", documents: keys, corrections };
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
