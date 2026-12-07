import { INVOICE_VAT_RATES, SURCHARGE_RATES, WITHHOLDING_RATES } from "./invoices";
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

/**
 * The file's header and its index, or null when the file is empty: of its first rows,
 * the first with the most cells filled in, which skips a report's title above it.
 */
export function spreadsheetHeader(table: string[][]): { header: string[]; index: number } | null {
  const filled = (row: string[]) => row.filter((c) => c.trim()).length;
  let index = -1;
  table.slice(0, HEADER_SEARCH_ROWS).forEach((row, i) => {
    if (filled(row) > (index < 0 ? 0 : filled(table[index]!))) index = i;
  });
  return index < 0 ? null : { header: table[index]!, index };
}

/** The template columns whose name the file's header already has, as a map. */
export function matchingColumns(kind: ImportKind, header: string[]): ColumnMap {
  const positions = new Map(header.map((h, i) => [normalizeHeader(h), i] as const).reverse());
  const map: ColumnMap = {};
  for (const column of IMPORT_COLUMNS[kind]) {
    const at = positions.get(normalizeHeader(column));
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

/** The rate of a list closest to `percent`, within half a point (amounts are rounded to the cent). */
function snapRate(rates: readonly number[], percent: number): string {
  const best = rates.reduce((a, b) => (Math.abs(b * 100 - percent) < Math.abs(a * 100 - percent) ? b : a));
  return written(Math.abs(best * 100 - percent) <= 0.5 ? best * 100 : percent);
}

const WITHHOLDING_PERCENTS = [...new Set(Object.values(WITHHOLDING_RATES))];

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
  const base =
    parseAmount(total) ?? (unit !== null && quantity !== null ? unit * quantity * (1 - (discount ?? 0) / 100) : null);
  if (!base) return;
  const rates: [percent: string, amount: string, rates: readonly number[]][] = [
    ["Concepto - % IVA", "Concepto - Cuota IVA", INVOICE_VAT_RATES],
    ["Concepto - % RE", "Concepto - Cuota RE", SURCHARGE_RATES],
    ["Concepto - % Retención", "Concepto - Cuota Retención", WITHHOLDING_PERCENTS],
  ];
  for (const [percentColumn, amountColumn, list] of rates) {
    const amount = parseAmount(cell.get(amountColumn) ?? "");
    if (cell.get(percentColumn) || amount === null) continue;
    // Withholdings are often written as negative amounts
    cell.set(percentColumn, snapRate(list, Math.abs((amount / base) * 100)));
  }
}

/**
 * Rewrites a spreadsheet as the import template of `kind`: the template's header,
 * then each row with the cells the map points to. Rows above the header are left
 * blank, so every row keeps its number in the file.
 */
export function applyColumnMap(kind: ImportKind, table: string[][], map: ColumnMap): string[][] {
  const columns = IMPORT_COLUMNS[kind];
  const found = spreadsheetHeader(table);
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
