import { WITHHOLDING_RATES, eurosToCents, invoiceTotals } from "@cuentalibre/core";
import type { BusinessProfile, Contact, PurchaseInvoice } from "@cuentalibre/contracts";
import { formatEUR } from "@cuentalibre/ui/lib/format";

/*
 * The supplier's PDF of a sample received invoice, so the demo's invoices open a
 * document like the ones users attach. A plain one-page PDF written by hand: the
 * demo needs it at once, without loading a PDF library. It says it is a sample.
 */

const PAGE = { width: 595, height: 842, margin: 56 };
const GREY = "0.42 g";
const INK = "0.1 g";

/** Helvetica widths, per 1000 units, of the characters amounts use. */
const AMOUNT_WIDTHS: Record<string, number> = { ",": 278, ".": 278, " ": 278, "€": 556, "-": 333, "%": 889 };

/** Width in points of an amount set in Helvetica; digits are all 556 units wide. */
const amountWidth = (text: string, size: number) =>
  ([...text].reduce((w, c) => w + (AMOUNT_WIDTHS[c] ?? 556), 0) * size) / 1000;

/** A string for a PDF content stream: WinAnsi bytes, escaped. */
function pdfString(text: string): string {
  const winAnsi = text.replace(/[  ]/g, " ").replace(/−/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  let out = "";
  for (const c of winAnsi) {
    if (c === "€") out += "\\200";
    else if (c === "…") out += "\\205";
    else if (c === "(" || c === ")" || c === "\\") out += `\\${c}`;
    else out += c.charCodeAt(0) <= 0xff ? c : "?";
  }
  return `(${out})`;
}

class Page {
  private ops: string[] = [];

  text(x: number, y: number, text: string, { size = 10, bold = false, color = INK } = {}) {
    this.ops.push(`BT ${color} /${bold ? "F2" : "F1"} ${size} Tf ${x} ${y} Td ${pdfString(text)} Tj ET`);
  }

  /** An amount ending at `right`. */
  amount(right: number, y: number, text: string, options: { size?: number; bold?: boolean; color?: string } = {}) {
    this.text(right - amountWidth(text, options.size ?? 10), y, text, options);
  }

  rule(y: number, x1 = PAGE.margin, x2 = PAGE.width - PAGE.margin) {
    this.ops.push(`0.85 G 0.6 w ${x1} ${y} m ${x2} ${y} l S`);
  }

  get stream() {
    return this.ops.join("\n");
  }
}

const date = (iso: string) => iso.split("-").reverse().join("/");
const percent = (rate: number) => `${String(Math.round(rate * 1000) / 10).replace(".", ",")} %`;

function addressLines(c: { address?: string; postalCode?: string; city?: string; country?: string }): string[] {
  const place = [c.postalCode, c.city].filter(Boolean).join(" ");
  return [c.address, place, c.country && c.country !== "España" ? c.country : undefined].filter((l): l is string =>
    Boolean(l),
  );
}

function drawInvoice(doc: PurchaseInvoice, supplier: Contact, client: BusinessProfile): string {
  const page = new Page();
  const left = PAGE.margin;
  const right = PAGE.width - PAGE.margin;
  const meta = 360;
  let y = PAGE.height - PAGE.margin - 14;

  // Supplier, and the invoice's number and dates
  page.text(left, y, supplier.name, { size: 15, bold: true });
  page.text(meta, y, "Factura", { size: 15, bold: true });
  const supplierLines = [
    supplier.taxId ? `NIF ${supplier.taxId}` : "",
    ...addressLines(supplier),
    supplier.email ?? "",
  ];
  const metaLines: [string, string][] = [
    ["Número", doc.number],
    ["Fecha", date(doc.issuedOn)],
    ...(doc.dueOn ? [["Vencimiento", date(doc.dueOn)] as [string, string]] : []),
  ];
  let ys = y - 20;
  for (const line of supplierLines.filter(Boolean)) {
    page.text(left, ys, line, { size: 9, color: GREY });
    ys -= 13;
  }
  let ym = y - 20;
  for (const [label, value] of metaLines) {
    page.text(meta, ym, label, { size: 9, color: GREY });
    page.text(meta + 72, ym, value, { size: 9 });
    ym -= 13;
  }
  y = Math.min(ys, ym) - 22;

  // Client: the demo's business
  page.text(left, y, "Cliente", { size: 9, color: GREY });
  y -= 15;
  const clientName = client.legalName || [client.firstName, client.lastName, client.secondLastName].join(" ");
  page.text(left, y, clientName, { bold: true });
  for (const line of [`NIF ${client.taxId}`, ...addressLines(client)]) {
    y -= 13;
    page.text(left, y, line, { size: 9, color: GREY });
  }
  y -= 34;

  // Lines
  const cols = { quantity: 330, price: 400, vat: 450, amount: right };
  page.text(left, y, "Concepto", { size: 9, color: GREY });
  page.amount(cols.quantity, y, "Cant.", { size: 9, color: GREY });
  page.amount(cols.price, y, "Precio", { size: 9, color: GREY });
  page.amount(cols.vat, y, "IVA", { size: 9, color: GREY });
  page.amount(cols.amount, y, "Importe", { size: 9, color: GREY });
  y -= 8;
  page.rule(y);
  for (const line of doc.lines) {
    y -= 18;
    const amount = eurosToCents(line.unitPrice * line.quantity * (1 - line.discount));
    page.text(left, y, line.concept.length > 48 ? `${line.concept.slice(0, 47)}…` : line.concept);
    page.amount(cols.quantity, y, String(line.quantity).replace(".", ","));
    page.amount(cols.price, y, formatEUR(eurosToCents(line.unitPrice)));
    page.amount(cols.vat, y, percent(line.vatRate));
    page.amount(cols.amount, y, formatEUR(amount));
  }
  y -= 12;
  page.rule(y);

  // Totals
  const totals = invoiceTotals(doc.lines, WITHHOLDING_RATES[doc.withholding]);
  const rows: [string, string][] = [
    ["Base imponible", formatEUR(totals.base)],
    ...totals.vatBreakdown.map((r): [string, string] => [`IVA ${percent(r.rate)}`, formatEUR(r.vat)]),
    ...(totals.withholding ? [["Retención IRPF", `−${formatEUR(totals.withholding)}`] as [string, string]] : []),
  ];
  const label = 360;
  for (const [name, value] of rows) {
    y -= 17;
    page.text(label, y, name, { size: 9, color: GREY });
    page.amount(right, y, value);
  }
  y -= 10;
  page.rule(y, label);
  y -= 20;
  page.text(label, y, "Total", { size: 12, bold: true });
  page.amount(right, y, formatEUR(totals.total), { size: 12, bold: true });

  if (doc.operationType === "reverseCharge" || doc.operationType === "intraEu") {
    y -= 40;
    page.text(left, y, "Operación con inversión del sujeto pasivo.", { size: 9, color: GREY });
  }

  page.text(left, PAGE.margin, "Documento de ejemplo de la demo de cuentalibre. Datos ficticios.", {
    size: 8,
    color: GREY,
  });
  return page.stream;
}

/** A complete one-page PDF around a content stream, with Helvetica and Helvetica Bold. */
function pdfDocument(stream: string): Uint8Array {
  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    font("Helvetica"),
    font("Helvetica-Bold"),
  ];
  // Every character is one byte, so string offsets are byte offsets
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}

/** The sample invoice's PDF. */
export function sampleInvoicePdf(doc: PurchaseInvoice, supplier: Contact, client: BusinessProfile): Uint8Array {
  return pdfDocument(drawInvoice(doc, supplier, client));
}
