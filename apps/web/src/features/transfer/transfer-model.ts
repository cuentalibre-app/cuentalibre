export const EXPORT_PATH = "/configuracion/exportaciones";
export const IMPORT_PATH = "/configuracion/importaciones";

/** The catalog's kinds of import as the import page's `tipo` query. */
export const CATALOG_IMPORT_PARAMS = { products: "productos", productsStock: "productos-con-stock" } as const;
export const CATALOG_IMPORT_PATH = `${IMPORT_PATH}?tipo=${CATALOG_IMPORT_PARAMS.products}`;

export const FORMAT_OPTIONS = [
  { value: "xlsx", label: "Excel 2007 o superior (.xlsx)" },
  { value: "csv", label: "CSV separado por punto y coma (.csv)" },
];
