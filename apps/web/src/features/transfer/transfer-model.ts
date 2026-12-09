export const EXPORT_PATH = "/configuracion/exportaciones";
export const IMPORT_PATH = "/configuracion/importaciones";

/** The catalog's kinds of import as the import page's `tipo` query. */
export const CATALOG_IMPORT_PARAMS = { products: "productos", productsStock: "productos-con-stock" } as const;
export const CATALOG_IMPORT_PATH = `${IMPORT_PATH}?tipo=${CATALOG_IMPORT_PARAMS.products}`;
export const CATALOG_STOCK_IMPORT_PATH = `${IMPORT_PATH}?tipo=${CATALOG_IMPORT_PARAMS.productsStock}`;

/** The invoices and expenses as the import page's `tipo` query. */
export const DOCUMENT_IMPORT_PARAMS = { sales: "emitidas", purchases: "recibidas", expenses: "gastos" } as const;
export const documentImportPath = (kind: keyof typeof DOCUMENT_IMPORT_PARAMS) =>
  `${IMPORT_PATH}?tipo=${DOCUMENT_IMPORT_PARAMS[kind]}`;

/** The catalog section of the export page. */
export const CATALOG_EXPORT_PATH = `${EXPORT_PATH}#catalogo`;

export const FORMAT_OPTIONS = [
  { value: "xlsx", label: "Excel 2007 o superior (.xlsx)" },
  { value: "csv", label: "CSV separado por punto y coma (.csv)" },
];
