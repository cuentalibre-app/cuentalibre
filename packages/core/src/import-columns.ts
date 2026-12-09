import { INVOICE_VAT_RATES, SURCHARGE_RATES, WITHHOLDING_RATES } from "./invoices";
import { applyRate, eurosToCents, type Cents } from "./money";
import { parseAmount, parsePercent } from "./transfer";

/*
 * The columns of the import templates, and turning a spreadsheet exported by another
 * app into them. Another app's file is read through a column map (which of its
 * columns holds each of ours) that the user confirms; the amounts are then read by
 * the import itself, and the rates another app leaves out are worked out from the
 * amounts it does give.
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
] as const;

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

/** Every column of each template, in the template's order. */
export const IMPORT_COLUMNS: Record<ImportKind, readonly string[]> = {
  sales: [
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
  purchases: [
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
  expenses: [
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
};

/**
 * Columns a file must have to be imported. A column map may give "Concepto - Total
 * base imponible" instead of the unit base, which is then worked out from it.
 */
export const REQUIRED_IMPORT_COLUMNS: Record<ImportKind, readonly string[]> = {
  sales: ["Número", "Fecha factura", "Concepto - Base imponible unitaria"],
  purchases: ["Número", "Fecha factura", "Concepto - Base imponible unitaria"],
  expenses: ["Fecha", "Importe", "Concepto"],
};

/** Which column of the file (by position) holds each template column; the rest are left empty. */
export type ColumnMap = Partial<Record<string, number>>;

/** Header text compared without accents, case or extra spaces. */
export const normalizeHeader = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const blankRow = (row: string[]) => row.every((c) => !c.trim());

/** Rows searched for the header: exports may start with a title, a date range or blank rows. */
const HEADER_SEARCH_ROWS = 20;

const filled = (row: string[]) => row.filter((c) => c.trim()).length;

/**
 * The rows that may hold the file's header: its first rows with any text. The user
 * picks another one of them when the guess (`spreadsheetHeader`) is wrong.
 */
export function headerCandidates(table: string[][]): number[] {
  return table
    .slice(0, HEADER_SEARCH_ROWS)
    .map((row, i) => (blankRow(row) ? -1 : i))
    .filter((i) => i >= 0);
}

/**
 * The file's header and its index, or null when the file is empty. Of its first rows,
 * the first with at least half as many cells filled in as the fullest one: that skips
 * a report's title or date range above it, but not a header with a few names missing
 * over rows that fill every cell.
 */
export function spreadsheetHeader(table: string[][], index?: number): { header: string[]; index: number } | null {
  if (index !== undefined) return table[index] && !blankRow(table[index]) ? { header: table[index], index } : null;
  const candidates = headerCandidates(table);
  const most = Math.max(0, ...candidates.map((i) => filled(table[i]!)));
  const found = candidates.find((i) => filled(table[i]!) * 2 >= most);
  return found === undefined ? null : { header: table[found]!, index: found };
}

/**
 * Whether the header is the template's own: every named column is one of the template's,
 * and those the import needs are there. Such a file is imported as it is; any other goes
 * through a column map, even when it shares some names with the template.
 */
export function isTemplateHeader(kind: ImportKind, header: string[]): boolean {
  const known = new Set(IMPORT_COLUMNS[kind].map(normalizeHeader));
  for (const aliases of Object.values(HEADER_ALIASES))
    for (const alias of aliases ?? []) known.add(normalizeHeader(alias));
  const names = header.map(normalizeHeader).filter(Boolean);
  return (
    names.every((name) => known.has(name)) &&
    REQUIRED_IMPORT_COLUMNS[kind].every((column) => names.includes(normalizeHeader(column)))
  );
}

/** Other names the import accepts for a template column: expense files call the phone either way. */
const HEADER_ALIASES: Partial<Record<string, string[]>> = {
  "Cliente - Teléfono": ["Proveedor - Teléfono", "Proveedor - Telf"],
};

/** The template columns whose name (or an alias) the file's header already has, as a map. */
export function matchingColumns(kind: ImportKind, header: string[]): ColumnMap {
  const positions = new Map(header.map((h, i) => [normalizeHeader(h), i] as const).reverse());
  const map: ColumnMap = {};
  for (const column of IMPORT_COLUMNS[kind]) {
    const at = [column, ...(HEADER_ALIASES[column] ?? [])]
      .map((name) => positions.get(normalizeHeader(name)))
      .find((i) => i !== undefined);
    if (at !== undefined) map[column] = at;
  }
  return map;
}

/** Whether the file can be imported with the map: every required column is in it, or can be worked out. */
export function missingColumns(kind: ImportKind, map: ColumnMap): string[] {
  return REQUIRED_IMPORT_COLUMNS[kind].filter(
    (column) =>
      map[column] === undefined &&
      !(column === "Concepto - Base imponible unitaria" && map["Concepto - Total base imponible"] !== undefined),
  );
}

/** A number written for the import, with a decimal comma and no more decimals than it needs. */
const written = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");

/**
 * Whether a tax amount written in a file is the rate applied to the base, to the cent
 * (`tolerance` allows for files that round each line differently). Signs are ignored:
 * withholdings are often written as negative amounts.
 */
export function amountMatchesRate(base: Cents, rate: number, amount: number, tolerance = 0): boolean {
  return Math.abs(Math.abs(applyRate(base, rate)) - Math.abs(eurosToCents(amount))) <= tolerance;
}

/**
 * The rate of a list that gives the amount on the base, to the cent; the nearest one
 * when two do (small bases). With none, the bare ratio, which the import then refuses
 * or flags, as it doesn't reproduce the amount.
 */
function rateFor(rates: readonly number[], base: Cents, amount: number): string {
  const percent = Math.abs(eurosToCents(amount) / base) * 100;
  const exact = rates
    .filter((r) => amountMatchesRate(base, r, amount))
    .sort((a, b) => Math.abs(a * 100 - percent) - Math.abs(b * 100 - percent));
  return written(exact.length ? exact[0]! * 100 : percent);
}

const WITHHOLDING_FRACTIONS = [...new Set(Object.values(WITHHOLDING_RATES))];

/**
 * Fills a concept row's cells another app's file leaves out but gives the amounts for:
 * the unit base from the line's base, and the VAT, surcharge and withholding rates
 * from their amounts over the base. A rate the file gives is kept as it is.
 */
function deriveConcept(cell: Map<string, string>) {
  const total = cell.get("Concepto - Total base imponible") ?? "";
  if (!cell.get("Concepto - Base imponible unitaria") && total) {
    cell.set("Concepto - Base imponible unitaria", total);
    cell.set("Concepto - Cantidad", "1");
    cell.set("Concepto - % descuento", "");
  }
  const unit = parseAmount(cell.get("Concepto - Base imponible unitaria") ?? "");
  const quantity = parseAmount(cell.get("Concepto - Cantidad") || "1");
  const discount = parsePercent(cell.get("Concepto - % descuento") || "0");
  const euros =
    parseAmount(total) ?? (unit !== null && quantity !== null ? unit * quantity * (1 - (discount ?? 0) / 100) : null);
  if (!euros) return;
  const base = eurosToCents(euros);
  const rates: [percent: string, amount: string, rates: readonly number[]][] = [
    ["Concepto - % IVA", "Concepto - Cuota IVA", INVOICE_VAT_RATES],
    ["Concepto - % RE", "Concepto - Cuota RE", SURCHARGE_RATES],
    ["Concepto - % Retención", "Concepto - Cuota Retención", WITHHOLDING_FRACTIONS],
  ];
  for (const [percentColumn, amountColumn, list] of rates) {
    const amount = parseAmount(cell.get(amountColumn) ?? "");
    if (cell.get(percentColumn) || amount === null) continue;
    cell.set(percentColumn, rateFor(list, base, amount));
  }
}

/**
 * Rewrites a spreadsheet as the import template of `kind`: the template's header,
 * then each row with the cells the map points to. Rows above the header (the one at
 * `headerIndex`, or the one found) are left blank, so every row keeps its number in the file.
 */
export function applyColumnMap(kind: ImportKind, table: string[][], map: ColumnMap, headerIndex?: number): string[][] {
  const columns = IMPORT_COLUMNS[kind];
  const found = spreadsheetHeader(table, headerIndex);
  if (!found) return [];
  const rows = table.slice(found.index + 1).map((row) => {
    const cell = new Map<string, string>();
    for (const column of columns) {
      const at = map[column];
      cell.set(column, at === undefined ? "" : (row[at] ?? "").trim());
    }
    if (kind !== "expenses" && !blankRow(row)) deriveConcept(cell);
    return columns.map((c) => cell.get(c) ?? "");
  });
  return [...table.slice(0, found.index).map(() => []), [...columns], ...rows];
}
