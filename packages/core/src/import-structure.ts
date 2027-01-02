import { COUNTRY_CODES, EU_VAT_PREFIXES, countryFromVatPrefix, normalizeTaxId } from "./contacts";
import { FILE_TOTAL_COLUMN, SHEET_COLUMNS, type ImportKind, type SheetKind } from "./import-columns";
import { INVOICE_VAT_RATES, SURCHARGE_RATES, WITHHOLDING_RATES } from "./invoices";
import { applyRate, cents, eurosToCents, sumCents, type Cents } from "./money";
import { parseAmount, parsePercent } from "./transfer";

/*
 * Reading the spreadsheet another app exports. An AI model only tells its structure
 * (what each sheet, column and kind of row holds); the rows and amounts are read here,
 * into documents with the columns of the import templates.
 */

/** A sheet of a workbook, as text. */
export interface SpreadsheetSheet {
  name: string;
  rows: string[][];
}

/** Which column of the file (by position) holds each template column. */
export type ColumnMap = Partial<Record<string, number>>;

/** The column that tells kinds of row apart, and its values for each. Rows with any other value are left out. */
export interface RowKinds {
  source: number;
  document: string[];
  line: string[];
  payment: string[];
}

export interface SheetStructure {
  /** The sheet's position in the workbook. */
  sheet: number;
  kind: SheetKind;
  /** The header's position in the sheet, from 0. */
  headerRow: number | null;
  columns: ColumnMap;
  /** Null when every row is a document, or one more concept of the document above. */
  rowKinds: RowKinds | null;
}

/** A row of a document, by template column, and its number in the sheet (from 1). */
export interface DocumentRow {
  line: number;
  cells: Record<string, string>;
}

/** An invoice or expense of the file: its first row names it, and the rest add concepts and payments. */
export interface FileDocument {
  /** The same each time the same file is read. */
  key: string;
  sheet: number;
  rows: DocumentRow[];
}

/** Header text compared without accents, case or extra spaces. */
export const normalizeHeader = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const blankRow = (row: string[]) => row.every((c) => !c.trim());
const filled = (row: string[]) => row.filter((c) => c.trim()).length;

/** Rows searched for the header: exports may start with a title, a date range or blank rows. */
const HEADER_SEARCH_ROWS = 20;

/**
 * The likely header, or null when the sheet is empty. Of its first rows, the first with at
 * least half as many cells filled in as the fullest one: that skips a report's title.
 */
export function spreadsheetHeader(rows: string[][]): { header: string[]; index: number } | null {
  const first = rows.slice(0, HEADER_SEARCH_ROWS);
  const most = Math.max(0, ...first.map(filled));
  const index = first.findIndex((row) => filled(row) > 0 && filled(row) * 2 >= most);
  return index < 0 ? null : { header: rows[index]!, index };
}

const UNIT = "Concepto - Base imponible unitaria";
const BASE = "Concepto - Total base imponible";

/** Columns without which a sheet can't be imported. */
const REQUIRED: Record<ImportKind, string[][]> = {
  sales: [["Número"], ["Fecha factura"], [UNIT, BASE]],
  purchases: [["Fecha factura"], [UNIT, BASE]],
  expenses: [["Fecha"], ["Importe"]],
};

const isImportKind = (kind: SheetKind): kind is ImportKind => kind in REQUIRED;

/** Whether a sheet holds documents and has the columns to import them. */
export function isReadableSheet(structure: SheetStructure): structure is SheetStructure & { kind: ImportKind } {
  const { kind, columns, headerRow } = structure;
  return (
    headerRow !== null &&
    isImportKind(kind) &&
    REQUIRED[kind].every((options) => options.some((column) => columns[column] !== undefined))
  );
}

/** A number as the import reads it: decimal comma, no more decimals than it needs. */
const written = (value: number) => String(Math.round(value * 10_000) / 10_000).replace(".", ",");

const WITHHOLDINGS = [...new Set(Object.values(WITHHOLDING_RATES))];
const RATES: { percent: string; amount: string; rates: readonly number[] }[] = [
  { percent: "Concepto - % IVA", amount: "Concepto - Cuota IVA", rates: INVOICE_VAT_RATES },
  { percent: "Concepto - % RE", amount: "Concepto - Cuota RE", rates: SURCHARGE_RATES },
  { percent: "Concepto - % Retención", amount: "Concepto - Cuota Retención", rates: WITHHOLDINGS },
];

/**
 * A tax rate as a percentage. Spreadsheets may hold 21 % as 21 or as 0,21: no rate is valid
 * both ways, so the one Spain uses is the one meant. Any other is kept, for the import to refuse.
 */
function ratePercent(text: string, rates: readonly number[]): string {
  const value = text.includes("%") ? null : parsePercent(text);
  if (value === null) return text;
  // Withholdings are often written as negative
  const percent = Math.abs(value);
  const valid = (p: number) => rates.some((r) => Math.abs(r * 100 - p) < 0.005);
  return written(!valid(percent) && valid(percent * 100) ? percent * 100 : percent);
}

/**
 * The rate that gives a tax amount on a base, to the cent; the nearest when two do. With
 * none, the bare ratio, which the import refuses.
 */
function rateFor(rates: readonly number[], base: Cents, amount: number): string {
  const percent = Math.abs(eurosToCents(amount) / base) * 100;
  const exact = rates
    .filter((r) => Math.abs(Math.abs(applyRate(base, r)) - Math.abs(eurosToCents(amount))) <= 1)
    .sort((a, b) => Math.abs(a * 100 - percent) - Math.abs(b * 100 - percent));
  return written(exact.length ? exact[0]! * 100 : percent);
}

/**
 * Fills in what another app leaves out of a concept but gives the amounts for, and takes the
 * base it states when its own unit price, quantity and discount, often rounded, don't give it.
 * Returns the concept's base.
 */
function completeConcept(
  cells: Record<string, string>,
  { hasVat, total }: { hasVat: boolean; total: number | null },
): Cents {
  const stated = parseAmount(cells[BASE] ?? "");
  const unit = parseAmount(cells[UNIT] ?? "");
  const quantity = parseAmount(cells["Concepto - Cantidad"] || "1");
  const discount = parsePercent(cells["Concepto - % descuento"] || "0");
  const computed =
    unit === null || quantity === null || discount === null ? null : unit * quantity * (1 - discount / 100);
  if (stated !== null && (computed === null || eurosToCents(computed) !== eurosToCents(stated)))
    Object.assign(cells, {
      [UNIT]: String(stated).replace(".", ","),
      "Concepto - Cantidad": "1",
      "Concepto - % descuento": "",
    });
  const euros = stated ?? computed;
  if (euros === null) return cents(0);
  const base = eurosToCents(euros);

  const [vat, surcharge, withholding] = RATES.map((rate) => parseAmount(cells[rate.amount] ?? ""));
  // The VAT is what the total adds to the base, when nothing else tells it
  if (!hasVat && total !== null)
    cells["Concepto - Cuota IVA"] = written(
      total - euros - (surcharge ?? 0) + Math.sign(euros) * Math.abs(withholding ?? 0),
    );
  for (const { percent, amount, rates } of RATES) {
    if (cells[percent]) cells[percent] = ratePercent(cells[percent], rates);
    else {
      const euro = parseAmount(cells[amount] ?? "");
      if (euro !== null && base !== 0) cells[percent] = rateFor(rates, base, euro);
    }
  }
  // A file with a VAT column that leaves it empty charges none
  if (!cells["Concepto - % IVA"] && (hasVat || vat !== null)) cells["Concepto - % IVA"] = "0";
  return base;
}

const WITHHOLDING = "Concepto - % Retención";
const WITHHELD = "Concepto - Cuota Retención";

/** The withholding an invoice's header row states for all its concepts, as a percentage. */
function headerWithholding(header: Record<string, string>, base: Cents): string {
  if (header[WITHHOLDING]) return ratePercent(header[WITHHOLDING], WITHHOLDINGS);
  const amount = parseAmount(header[WITHHELD] ?? "");
  return amount !== null && base !== 0 ? rateFor(WITHHOLDINGS, base, amount) : "";
}

const countryNames = new Map<string, string>();
/** "ES", "Spain", "FRANCE", "Alemania" → the Spanish name contacts use; unknown ones are kept as written. */
export function countryFromText(text: string): string {
  if (countryNames.size === 0) {
    const names = ["en", "es", "fr", "de", "it", "pt"].flatMap((language) =>
      (["long", "short"] as const).map((style) => new Intl.DisplayNames([language], { type: "region", style })),
    );
    for (const [country, code] of Object.entries(COUNTRY_CODES))
      for (const name of [country, code, EU_VAT_PREFIXES[country], ...names.map((n) => n.of(code))])
        if (name) countryNames.set(normalizeHeader(name), country);
  }
  return countryNames.get(normalizeHeader(text)) ?? text.trim();
}

const PARTY: Record<ImportKind, { prefix: string; taxId: string }> = {
  sales: { prefix: "Cliente - ", taxId: "Cliente - NIF" },
  purchases: { prefix: "Proveedor - ", taxId: "Proveedor - NIF" },
  expenses: { prefix: "Proveedor - ", taxId: "NIF" },
};

/** The contacts of the file's own sheets, by tax ID and by name; a name shared by several isn't told apart. */
function contactDirectory(sheets: SpreadsheetSheet[], structures: SheetStructure[], kind: "clients" | "suppliers") {
  const byKey = new Map<string, Record<string, string> | null>();
  const prefix = kind === "clients" ? "Cliente - " : "Proveedor - ";
  for (const { sheet, headerRow, kind: held, columns } of structures) {
    if (held !== kind || headerRow === null) continue;
    for (const row of sheets[sheet]?.rows.slice(headerRow + 1) ?? []) {
      const contact: Record<string, string> = {};
      for (const [column, at] of Object.entries(columns))
        contact[column.slice(prefix.length)] = (row[at!] ?? "").trim();
      const taxId = normalizeTaxId(contact["NIF"] ?? "");
      const name = normalizeHeader(contact["Nombre o Razón Social"] ?? "");
      if (taxId) byKey.set(`id:${taxId}`, contact);
      if (name) byKey.set(`name:${name}`, byKey.has(`name:${name}`) ? null : contact);
    }
  }
  return (taxId: string, name: string) =>
    (taxId ? byKey.get(`id:${normalizeTaxId(taxId)}`) : byKey.get(`name:${normalizeHeader(name)}`)) ?? null;
}

const isTotalLabel = (text: string) => /^(sub)?total(es)?( general)?\s*:?$/.test(normalizeHeader(text));

/**
 * A row that only adds up others: no number or date, and "Total" or the sum of the amounts above it.
 * The label is in the first column, which may be the one of numbers or dates.
 */
function isSummaryRow(cells: Record<string, string>, row: string[], amount: number | null, sum: number, count: number) {
  const own = ["Número", "Número recibo", "Fecha factura", "Fecha"].map((column) => cells[column]);
  if (own.some((text) => text && !isTotalLabel(text))) return false;
  if (row.some(isTotalLabel)) return true;
  return count > 1 && amount !== null && Math.abs(amount - sum) < 0.015;
}

/** The documents of each kind in the workbook, in the file's order. */
export function readDocuments(
  sheets: SpreadsheetSheet[],
  structures: SheetStructure[],
): Record<ImportKind, FileDocument[]> {
  const documents: Record<ImportKind, FileDocument[]> = { sales: [], purchases: [], expenses: [] };
  const clients = contactDirectory(sheets, structures, "clients");
  const suppliers = contactDirectory(sheets, structures, "suppliers");
  for (const structure of structures) {
    const sheet = sheets[structure.sheet];
    if (!sheet || !isReadableSheet(structure)) continue;
    const contacts = structure.kind === "sales" ? clients : suppliers;
    for (const document of sheetDocuments(sheet, structure)) {
      completeDocument(structure, document, contacts);
      documents[structure.kind].push(document);
    }
  }
  return documents;
}

function sheetDocuments(sheet: SpreadsheetSheet, structure: SheetStructure & { kind: ImportKind }): FileDocument[] {
  const { kind, columns, rowKinds } = structure;
  const headerRow = structure.headerRow!;
  const party = PARTY[kind];
  const known = SHEET_COLUMNS[kind].filter((column) => columns[column] !== undefined);
  const body = sheet.rows.map((row, i) => ({ row, line: i + 1 })).slice(headerRow + 1);
  const scaled = new Set(
    known.filter((column) =>
      holdsFractions(
        column,
        body.map((b) => b.row[columns[column]!] ?? ""),
      ),
    ),
  );

  /** The row's cells of the columns this kind of row may fill in. */
  const read = (row: string[], holds: (column: string) => boolean) => {
    const cells: Record<string, string> = {};
    for (const column of known) {
      if (!holds(column)) continue;
      const text = (row[columns[column]!] ?? "").trim();
      const value = scaled.has(column) ? parsePercent(text) : null;
      cells[column] = value === null ? text : written(value * 100);
    }
    return cells;
  };

  const ofLine = (column: string) => column.startsWith("Concepto - ");
  const ofPayment = (column: string) => /^(Cobro|Pago) - /.test(column);
  const roles = new Map<string, "document" | "line" | "payment">();
  if (rowKinds)
    for (const role of ["document", "line", "payment"] as const)
      for (const value of rowKinds[role]) roles.set(normalizeHeader(value), role);

  const documents: FileDocument[] = [];
  const byNumber = new Map<string, FileDocument[]>();
  const start = (row: DocumentRow) => {
    const document = { key: `${structure.sheet}:${row.line}`, sheet: structure.sheet, rows: [row] };
    documents.push(document);
    const number = row.cells["Número"];
    if (number) byNumber.set(number, [...(byNumber.get(number) ?? []), document]);
  };

  const identity = ["Serie", party.taxId, `${party.prefix}Nombre o Razón Social`];
  const plain = (text = "") => normalizeHeader(text).replace(/[^\p{L}\p{N}]/gu, "");
  /**
   * The document a line or payment row belongs to: the one with its number, or the one above when it
   * has none, unless the row says it is of someone else. Numbers repeat among suppliers and series,
   * and a payment isn't given to an invoice that may not be its own.
   */
  const ownerOf = (number: string, said: Record<string, string>, role: "line" | "payment") => {
    const candidates = number ? (byNumber.get(number) ?? []) : documents.slice(-1);
    const alike = candidates.filter((d) =>
      identity.every((column) => {
        const [own, other] = [plain(said[column]), plain(d.rows[0]!.cells[column])];
        return !own || !other || own === other;
      }),
    );
    if (alike.length <= 1) return alike[0];
    // Among several, a line is of the invoice above if the others have theirs: the file isn't grouped by kind of row
    const above = documents.at(-1)!;
    const others = alike.filter((d) => d !== above);
    const follows = others.length < alike.length && others.every((d) => d.rows.length > 1);
    return role === "line" && follows ? above : undefined;
  };

  let sum = 0;
  let count = 0;
  for (const { row, line } of body) {
    if (blankRow(row)) continue;
    if (rowKinds) {
      const role = roles.get(normalizeHeader(row[rowKinds.source] ?? ""));
      if (!role) continue;
      if (role === "document") {
        // What the lines and payments say is read from their own rows, but the withholding may be the invoice's
        const ofInvoice = (column: string) => column === WITHHOLDING || column === WITHHELD || !ofLine(column);
        const holds = (column: string) =>
          !(rowKinds.line.length > 0 && !ofInvoice(column)) && !(rowKinds.payment.length > 0 && ofPayment(column));
        start({ line, cells: read(row, holds) });
        continue;
      }
      const number = columns["Número"] === undefined ? "" : (row[columns["Número"]] ?? "").trim();
      const cells = read(row, role === "line" ? ofLine : ofPayment);
      const said = read(row, (column) => identity.includes(column));
      const owner = ownerOf(number, said, role);
      if (owner) owner.rows.push({ line, cells });
      // Without its invoice it is a document that lacks everything else, which the review asks about
      else start({ line, cells: { ...said, ...cells, Número: number } });
      continue;
    }
    const cells = read(row, () => true);
    const amount = parseAmount(cells["Importe"] || cells[BASE] || cells[UNIT] || "");
    if (isSummaryRow(cells, row, amount, sum, count)) continue;
    sum += amount ?? 0;
    count++;
    const previous = documents.at(-1);
    const first = previous?.rows[0]!.cells;
    /** Whether the row leaves the column empty or says the same as its document. */
    const agrees = (column: string) => !cells[column] || cells[column] === first![column];
    const continues =
      kind !== "expenses" &&
      first !== undefined &&
      ["Serie", "Número", "Fecha factura", party.taxId, `${party.prefix}Nombre o Razón Social`].every(agrees) &&
      // Without numbers, rows alike in everything else may still be different invoices
      columns["Número"] !== undefined &&
      (Boolean(first["Número"]) || !cells["Fecha factura"]);
    if (continues) previous!.rows.push({ line, cells });
    else start({ line, cells });
  }
  return documents;
}

/**
 * Whether a percentage column without one single right reading holds fractions (1 for 100 %).
 * A share of 1 % or a discount of 100 % on every row is not a real file.
 */
function holdsFractions(column: string, texts: string[]): boolean {
  const share = column === "% Imputación" || column === "Imputación a IVA";
  if (!share && column !== "Concepto - % descuento") return false;
  const filledIn = texts.filter((text) => text.trim());
  const values = filledIn.map((text) => (text.includes("%") ? null : parsePercent(text)));
  return (
    values.every((value) => value !== null && value >= 0 && (share ? value <= 1 : value < 1)) &&
    values.some((value) => value! > 0)
  );
}

/** Works out what the import needs and the file says in another way. */
function completeDocument(
  { kind, columns, rowKinds }: SheetStructure & { kind: ImportKind },
  document: FileDocument,
  contacts: (taxId: string, name: string) => Record<string, string> | null,
) {
  const first = document.rows[0]!.cells;
  const party = PARTY[kind];
  const name = `${party.prefix}Nombre o Razón Social`;
  const contact = contacts(first[party.taxId] ?? "", first[name] ?? "");
  for (const [field, value] of Object.entries(contact ?? {})) {
    const column = field === "NIF" ? party.taxId : party.prefix + field;
    if (!first[column]) first[column] = value;
  }
  const country = `${party.prefix}País`;
  first[country] = first[country]
    ? countryFromText(first[country])
    : (countryFromVatPrefix(first[party.taxId] ?? "") ?? "");

  if (kind === "expenses") {
    first["Concepto"] ||= first[name] ?? "";
    return;
  }
  if (kind === "sales") {
    // A series in a column of its own is part of the number: "A" and "12" are invoice "A-12"
    if (first["Serie"] && /^\d+$/.test(first["Número"] ?? "")) first["Número"] = `${first["Serie"]}-${first["Número"]}`;
    // The other app's series aren't ours: only the number tells rectifying invoices apart, as the server asks
    first["Serie"] = first["Número"]?.startsWith("R-") ? "Rectificativa" : "";
  }

  // The total is of the invoice, or of each row when they add up to it
  const concepts = document.rows.filter((row) => row.cells[UNIT] || row.cells[BASE]);
  const hasVat = columns["Concepto - % IVA"] !== undefined || columns["Concepto - Cuota IVA"] !== undefined;
  const total = document.rows.length === 1 && !rowKinds ? parseAmount(first[FILE_TOTAL_COLUMN] ?? "") : null;
  const stated = concepts.some(({ cells }) => cells[WITHHOLDING] || cells[WITHHELD]);
  const base = sumCents(concepts.map(({ cells }) => completeConcept(cells, { hasVat, total })));
  const withholding = stated ? "" : headerWithholding(first, base);
  if (withholding) for (const { cells } of concepts) cells[WITHHOLDING] = withholding;
}

/**
 * What the file says a document adds up to, or null. With several rows, the same total on each
 * is the document's; different ones are each row's part.
 */
export function statedTotal(rows: Record<string, string>[]): number | null {
  const totals = rows.map((cells) => parseAmount(cells[FILE_TOTAL_COLUMN] ?? "")).filter((total) => total !== null);
  if (totals.length === 0) return null;
  return totals.every((total) => total === totals[0]) ? totals[0]! : totals.reduce((sum, total) => sum + total, 0);
}
