import { SHEET_COLUMNS } from "./import-columns";
import { normalizeHeader, spreadsheetHeader, type SpreadsheetSheet } from "./import-structure";
import { parseAmount, parseDate } from "./transfer";

/*
 * What an AI model is shown of a spreadsheet to tell its structure: the headers and a
 * few rows, with the personal data in them masked. Headers are masked too: a sheet may
 * have none, and then its first row is somebody's data. Words of the trade ("Cobrada",
 * "Línea", "Transferencia") stay, as they tell what a column or a row is; any other
 * text keeps only its shape.
 */

/** Most sheets, rows per sheet, columns and characters per cell sent to the model. */
export const SAMPLE_MAX_SHEETS = 30;
export const SAMPLE_MAX_ROWS = 24;
export const SAMPLE_MAX_COLUMNS = 120;
export const SAMPLE_MAX_CELL = 120;

/** Rows shown from the header on, before those that show other kinds of row. */
const FIRST_ROWS = 7;
/** A column with more different values than this doesn't tell kinds of row apart. */
const MAX_ROW_KINDS = 8;

export interface SheetSample {
  name: string;
  /** Rows by their position in the sheet, from 0. */
  rows: { row: number; cells: string[] }[];
}

const KNOWN_WORDS = new Set([
  ...`a abonada abonado abono activo albaran albaranes amortizacion anulada anulado articulo autonomos banco base bien bienes
  borrador cabecera caja cancelada cantidad cargo cif cliente clientes cobrada cobrado cobro cobros codigo compra compras
  comision con concepto conceptos contado corriente cuenta cuota de del descuento detalle devolucion dia documento domiciliacion
  efectivo ejercicio el emitida emitidas en enviada espana exenta expedida expedidas exportacion factura facturas familia fecha
  fin forma gasto gastos giro general hoja honorarios id importacion importe impuesto impuestos imponible informe ingreso
  ingresos inicio intracomunitaria inversion irpf iva la las libro linea lineas listado los material metodo moneda movimiento
  n nacional neto nif no normal numero o operacion ordinaria pagada pagado pago pagos pais parcial parcialmente pendiente
  periodo por precio presupuesto presupuestos prestacion producto productos proveedor proveedores recargo recibida recibidas
  recibo rectificativa rectificativas registro resumen retencion saldada seguridad serie servicio servicios si simplificada social
  subtotal suministros sujeto pasivo tarjeta telefono ticket tickets tipo total totales transferencia trimestre unidad unidades
  vencida vencido vencimiento venta ventas y invoice invoices line item payment paid pending sale sales purchase purchases
  expense expenses customer supplier date amount tax vat total draft sent overdue
  num nº fra fras ref referencia observaciones comentarios domicilio localidad ciudad cp movil correo electronico web iban
  cta contable subcuenta apellidos contacto empresa titular destinatario emisor receptor fiscal identificacion dni nie
  impte imp dto uds ud pvp unitario valor saldo categoria categorias subcategoria grupo etiqueta etiquetas proyecto
  actividad epigrafe deducible afectacion soportado repercutido devengado devengo equivalencia tasa suplidos bruto liquido
  mes ano asiento diario clave regimen rectificada creacion modificacion emision recepcion medio plazo archivo divisa
  cambio eur euros exento sujeta
  name address city country postcode zip code phone description notes price unit units quantity qty discount rate net gross
  status type method reference currency due issue issued company category account bank year month quarter`.split(/\s+/),
  ...Object.values(SHEET_COLUMNS)
    .flat()
    .flatMap((column) => normalizeHeader(column).match(/\p{L}+/gu) ?? []),
]);

/** "Ana Ruiz, 3º B" → "Xxx Xxxx, 0º X": the text's shape, without what it says. Rates ("Base 21 %") are kept. */
export function maskText(text: string): string {
  return text.replace(/((?<!\d)\d{1,2}(?:[.,]\d)?(?=\s?%))|[\p{L}\p{M}]+|\d/gu, (part, rate?: string) => {
    if (rate) return part;
    if (/\d/.test(part)) return "0";
    if (KNOWN_WORDS.has(normalizeHeader(part))) return part;
    return part.replace(/\p{Lu}/gu, "X").replace(/[^X]/gu, "x");
  });
}

/** A cell without personal data: dates, amounts and words of the trade are kept. */
export function maskCell(text: string): string {
  const cell = text.trim();
  // A date may have a time after it, but no other text
  if (parseDate(cell) && !/\p{L}{2}|\d{5}/u.test(cell)) return cell;
  // Long runs of digits and millions ("612 345 678") are phones, accounts or ID numbers rather than amounts
  const amount = parseAmount(cell.replace("%", ""));
  if (amount !== null && Math.abs(amount) < 1_000_000 && !/\d{5}/.test(cell)) return cell;
  return maskText(cell);
}

/** A short code in capitals or digits, as those that tell kinds of row apart: "FAC", "L", "2". */
const isCode = (text: string) => /^([A-Z]{1,3}|\d{1,2})$/.test(text);

/** The rows of each sheet that tell its structure, masked, ready to be sent to the model. */
export function sampleSheets(sheets: SpreadsheetSheet[]): SheetSample[] {
  return sheets.slice(0, SAMPLE_MAX_SHEETS).map(({ name, rows }) => {
    const header = spreadsheetHeader(rows);
    if (!header) return { name: maskText(name).slice(0, SAMPLE_MAX_CELL), rows: [] };
    const width = Math.min(SAMPLE_MAX_COLUMNS, Math.max(...rows.slice(0, 200).map((row) => row.length)));
    const body = rows
      .map((row, i) => ({ row, i }))
      .filter(({ row, i }) => i > header.index && row.some((c) => c.trim()));

    // Columns with few values may tell kinds of row apart: a row of each is shown
    const kindRows = new Set<number>();
    const codeColumns = new Set<number>();
    for (let column = 0; column < width; column++) {
      const first = new Map<string, number>();
      for (const { row, i } of body) {
        const value = (row[column] ?? "").trim();
        if (value && !first.has(value)) first.set(value, i);
        if (first.size > MAX_ROW_KINDS) break;
      }
      if (first.size < 2 || first.size > MAX_ROW_KINDS) continue;
      if ([...first.keys()].every(isCode)) codeColumns.add(column);
      if ([...first.keys()].some((value) => isCode(value) || parseAmount(value) === null))
        for (const i of first.values()) kindRows.add(i);
    }

    const shown = new Set<number>();
    for (let i = Math.max(0, header.index - 4); i < header.index; i++) shown.add(i);
    shown.add(header.index);
    for (const { i } of body.slice(0, FIRST_ROWS)) shown.add(i);
    for (const i of kindRows) if (shown.size < SAMPLE_MAX_ROWS) shown.add(i);
    return {
      name: maskText(name).slice(0, SAMPLE_MAX_CELL),
      rows: [...shown]
        .sort((a, b) => a - b)
        .filter((i) => rows[i]?.some((c) => c.trim()))
        .map((i) => ({
          row: i,
          cells: Array.from({ length: width }, (_, column) => {
            const cell = (rows[i]![column] ?? "").trim();
            const clear = codeColumns.has(column) && isCode(cell);
            return (clear ? cell : maskCell(cell)).slice(0, SAMPLE_MAX_CELL);
          }),
        })),
    };
  });
}
