import { WITHHOLDING_RATES, eurosToCents, invoiceTotals } from "@cuentalibre/core";
import type { BusinessProfile, Contact, Expense, OtherPayee, PurchaseInvoice } from "@cuentalibre/contracts";
import { formatEUR } from "@cuentalibre/ui/lib/format";

/*
 * The documents attached to the demo's sample records: the supplier's invoice of a
 * received invoice, and the ticket or bank receipt of an expense. So the demo opens
 * documents like the ones users attach. Plain one-page PDFs written by hand: the
 * demo needs them at once, without loading a PDF library. Each says it is a sample.
 */

const PAGE = { width: 595, height: 842, margin: 56 };
/** An 80 mm till roll. */
const TICKET = { width: 227, margin: 16, size: 8 };
const SAMPLE_NOTE = "Documento de ejemplo de la demo de cuentalibre. Datos ficticios.";
const GREY = "0.42 g";
const INK = "0.1 g";

/** Helvetica widths, per 1000 units, of the characters amounts use. */
const AMOUNT_WIDTHS: Record<string, number> = { ",": 278, ".": 278, " ": 278, "€": 556, "-": 333, "%": 889 };

/** Width in points of an amount set in Helvetica; digits are all 556 units wide. */
const amountWidth = (text: string, size: number) =>
  ([...text].reduce((w, c) => w + (AMOUNT_WIDTHS[c] ?? 556), 0) * size) / 1000;

/** A string for a PDF content stream: WinAnsi bytes, escaped. */
function pdfString(text: string): string {
  const winAnsi = text
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/−/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
  let out = "";
  for (const c of winAnsi) {
    if (c === "€") out += "\\200";
    else if (c === "…") out += "\\205";
    else if (c === "(" || c === ")" || c === "\\") out += `\\${c}`;
    else out += c.charCodeAt(0) <= 0xff ? c : "?";
  }
  return `(${out})`;
}

type TextOptions = { size?: number; bold?: boolean; color?: string; mono?: boolean };

class Page {
  private ops: string[] = [];

  /** Helvetica, or Courier with `mono`. */
  text(x: number, y: number, text: string, { size = 10, bold = false, color = INK, mono = false }: TextOptions = {}) {
    const font = (mono ? 3 : 1) + (bold ? 1 : 0);
    this.ops.push(`BT ${color} /F${font} ${size} Tf ${x} ${y} Td ${pdfString(text)} Tj ET`);
  }

  /** An amount ending at `right`. */
  amount(right: number, y: number, text: string, options: TextOptions = {}) {
    this.text(right - amountWidth(text, options.size ?? 10), y, text, options);
  }

  /** Courier text ending at `right`: every character is 600 units wide. */
  monoRight(right: number, y: number, text: string, options: TextOptions = {}) {
    const size = options.size ?? TICKET.size;
    this.text(right - (text.length * 600 * size) / 1000, y, text, { ...options, size, mono: true });
  }

  /** Courier text centred on `center`. */
  monoCenter(center: number, y: number, text: string, options: TextOptions = {}) {
    const size = options.size ?? TICKET.size;
    this.text(center - (text.length * 300 * size) / 1000, y, text, { ...options, size, mono: true });
  }

  rule(y: number, x1 = PAGE.margin, x2 = PAGE.width - PAGE.margin, dashed = false) {
    this.ops.push(`${dashed ? "0.5" : "0.85"} G 0.6 w ${dashed ? "[2 2] 0 d" : "[] 0 d"} ${x1} ${y} m ${x2} ${y} l S`);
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

  page.text(left, PAGE.margin, SAMPLE_NOTE, { size: 8, color: GREY });
  return page.stream;
}

/** Splits text into lines of at most `width` characters, at spaces. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  return line ? [...lines, line] : lines;
}

/** Who issued an expense's ticket, and how it was paid. */
export interface TicketParty {
  payee?: Pick<OtherPayee, "name" | "taxId"> & { address?: string; city?: string };
  /** The payment method's name; none while it is unpaid. */
  paidWith?: string;
}

/**
 * An expense's document on a till roll: the ticket or simplified invoice of a
 * payment, or, for a direct debit, the bank's receipt of the charge.
 */
function drawTicket(
  expense: Expense,
  { payee, paidWith }: TicketParty,
  bank?: OtherPayee,
): { stream: string; height: number } {
  const page = new Page();
  const { width, margin, size } = TICKET;
  const center = width / 2;
  const right = width - margin;
  const chars = Math.floor(((right - margin) * 1000) / (600 * size));
  const issuer = bank ?? payee;
  // Drawn down from 0: the roll is cut where the ticket ends
  let y = -margin - 10;
  const line = (text: string, options: TextOptions = {}) => {
    page.text(margin, y, text, { size, mono: true, ...options });
    y -= size + 4;
  };

  if (issuer) {
    for (const part of wrap(issuer.name.toUpperCase(), chars)) {
      page.monoCenter(center, y, part, { bold: true });
      y -= size + 4;
    }
    if (issuer.taxId) {
      page.monoCenter(center, y, `NIF ${issuer.taxId}`);
      y -= size + 4;
    }
    const place = !bank && payee ? [payee.address, payee.city].filter(Boolean).join(", ") : "";
    for (const part of wrap(place, chars)) {
      page.monoCenter(center, y, part);
      y -= size + 4;
    }
    y -= 6;
  }
  const title = bank ? "RECIBO DOMICILIADO" : expense.number ? "FACTURA SIMPLIFICADA" : "TICKET";
  page.monoCenter(center, y, title, { bold: true });
  y -= size + 8;
  if (expense.number) line(`Nº ${expense.number}`);
  line(`Fecha ${date(expense.payment?.date ?? expense.date)}`);
  if (bank && payee && payee.name !== bank.name) for (const part of wrap(`Emisor: ${payee.name}`, chars)) line(part);
  y -= 2;
  page.rule(y, margin, right, true);
  y -= size + 8;

  const concepts = wrap(expense.concept, chars - 12);
  concepts.forEach((part, i) => {
    page.text(margin, y, part, { size, mono: true });
    if (i === concepts.length - 1) page.monoRight(right, y, formatEUR(expense.amount));
    y -= size + 4;
  });
  y -= 2;
  page.rule(y, margin, right, true);
  y -= size + 10;
  page.text(margin, y, "TOTAL", { size: size + 2, mono: true, bold: true });
  page.monoRight(right, y, formatEUR(expense.amount), { size: size + 2, bold: true });
  y -= size + 8;
  if (!bank) line("IVA incluido");
  if (paidWith) line(bank ? `Cargo en ${paidWith}` : `Pagado: ${paidWith}`);
  y -= 10;
  for (const part of wrap(SAMPLE_NOTE, chars)) {
    page.monoCenter(center, y, part, { color: GREY, size: 6.5 });
    y -= 9;
  }
  const height = Math.ceil(margin - y);
  return { stream: `1 0 0 1 0 ${height} cm\n${page.stream}`, height };
}

/** A complete one-page PDF around a content stream, with Helvetica and Courier, regular and bold. */
function pdfDocument(stream: string, { width, height }: { width: number; height: number }): Uint8Array {
  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R /F4 8 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    font("Helvetica"),
    font("Helvetica-Bold"),
    font("Courier"),
    font("Courier-Bold"),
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
  return pdfDocument(drawInvoice(doc, supplier, client), PAGE);
}

/** The sample expense's ticket, or its bank's receipt when it was charged by direct debit (`bank`). */
export function sampleTicketPdf(expense: Expense, party: TicketParty, bank?: OtherPayee): Uint8Array {
  const { stream, height } = drawTicket(expense, party, bank);
  return pdfDocument(stream, { width: TICKET.width, height });
}
