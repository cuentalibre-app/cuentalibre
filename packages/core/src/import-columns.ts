/*
 * The columns of the import templates. Another app's spreadsheet is rewritten into
 * them (see import-structure.ts), so both are read by the same import.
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

/** Every column of each template, in the template's order. */
export const IMPORT_COLUMNS: Record<ImportKind, string[]> = {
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
 * What a document adds up to in the file it comes from. Not in the templates: it is
 * only compared with the total worked out from the concepts.
 */
export const FILE_TOTAL_COLUMN = "Total del documento";

/** What a sheet of another app's spreadsheet may hold. Only the first five are read. */
export const SHEET_KINDS = [
  "sales",
  "purchases",
  "expenses",
  "clients",
  "suppliers",
  "assets",
  "quotes",
  "catalog",
  "other",
] as const;
export type SheetKind = (typeof SHEET_KINDS)[number];

/** The columns looked for in each kind of sheet; none in those that aren't imported. */
export const SHEET_COLUMNS: Record<SheetKind, string[]> = {
  sales: [...IMPORT_COLUMNS.sales, FILE_TOTAL_COLUMN],
  purchases: [...IMPORT_COLUMNS.purchases, FILE_TOTAL_COLUMN],
  expenses: IMPORT_COLUMNS.expenses,
  clients: contactColumns("Cliente"),
  suppliers: contactColumns("Proveedor"),
  assets: [],
  quotes: [],
  catalog: [],
  other: [],
};
