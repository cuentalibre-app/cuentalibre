import { t } from "@/i18n";
export const EXPORT_PATH = "/configuracion/exportaciones";
export const IMPORT_PATH = "/configuracion/importaciones";
/** A document of the file under review, in its form. */
export const IMPORT_DOCUMENT_PATH = `${IMPORT_PATH}/documento`;
export const importDocumentPath = (key: string) => `${IMPORT_DOCUMENT_PATH}?fila=${encodeURIComponent(key)}`;

/** The catalog's kinds of import as the import page's `tipo` query. */
export const CATALOG_IMPORT_PARAMS = { products: "productos", productsStock: "productos-con-stock" } as const;
export const CATALOG_IMPORT_PATH = `${IMPORT_PATH}?tipo=${CATALOG_IMPORT_PARAMS.products}`;
export const CATALOG_STOCK_IMPORT_PATH = `${IMPORT_PATH}?tipo=${CATALOG_IMPORT_PARAMS.productsStock}`;

/** The catalog section of the export page. */
export const CATALOG_EXPORT_PATH = `${EXPORT_PATH}#catalogo`;

export const FORMAT_OPTIONS = [
  {
    value: "xlsx",
    get label() {
      return t("transfer.transfer.formatOptions.xlsxLabel");
    },
  },
  {
    value: "csv",
    get label() {
      return t("transfer.transfer.formatOptions.csvLabel");
    },
  },
];
