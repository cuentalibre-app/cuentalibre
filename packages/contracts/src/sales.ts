import { verifactuStateSchema } from "./verifactu";
import { z } from "zod";
import {
  claimBalance,
  RECTIFICATION_METHODS,
  RECTIFICATION_REASONS,
  sameSeriesFormat,
  seriesMaskProblem,
} from "@cuentalibre/core";
import { attachmentSchema, cents, id, isoDate, paymentSchema, rentalLocationSchema } from "./common";
import { clientTypeSchema, contactSchema } from "./contacts";
import { invoiceLineSchema, invoiceTotalsSchema, operationTypeSchema, withholdingKindSchema } from "./core";

export const salesKindSchema = z.enum(["invoice", "draft", "quote", "deliveryNote"]);
export type SalesKind = z.infer<typeof salesKindSchema>;

/**
 * Stored status. Invoices are paid once their collections cover the total and
 * pending until then ("partial" and "overdue" are derived from the collections
 * and the due date); quotes and delivery notes follow their own workflow. A
 * voided invoice keeps its number but counts nowhere (see `countsAsInvoice`).
 */
export const salesStatusSchema = z.enum([
  "pending",
  "paid",
  "voided",
  "created",
  "sent",
  "accepted",
  "rejected",
  "invoiced",
]);
export type SalesStatus = z.infer<typeof salesStatusSchema>;

/** Statuses each kind of document can be in. */
export const SALES_STATUSES_BY_KIND: Record<SalesKind, readonly SalesStatus[]> = {
  invoice: ["pending", "paid", "voided"],
  draft: ["pending", "paid"],
  quote: ["created", "sent", "accepted", "rejected", "invoiced"],
  deliveryNote: ["created", "sent", "accepted", "rejected", "invoiced"],
};

/** Whether a document is an issued invoice that counts in the books, taxes and totals. */
export const countsAsInvoice = (doc: { kind: SalesKind; status: SalesStatus }) =>
  doc.kind === "invoice" && doc.status !== "voided";

export const invoiceSeriesSchema = z.enum(["normal", "rectifying"]);
export type InvoiceSeries = z.infer<typeof invoiceSeriesSchema>;

/**
 * A numbering series of invoices. The mask writes the year as AAAA (or AA)
 * and the counter as a run of # as wide as it is: "AAAA-B-####" → "2026-B-0001".
 */
export const invoiceSeriesDefinitionSchema = z.object({
  id,
  type: invoiceSeriesSchema,
  name: z.string().trim().min(1),
  mask: z.string().refine((mask) => seriesMaskProblem(mask) === null, "Not a valid series mask."),
  /** An inactive series takes no new invoices. Absent means active. */
  active: z.boolean().optional(),
});
export type InvoiceSeriesDefinition = z.infer<typeof invoiceSeriesDefinitionSchema>;

/**
 * Series every organization has; their ids are the series types, and
 * documents without a `seriesId` are numbered in them. They can be renamed,
 * given another mask or deactivated (stored under their id), but not removed.
 */
export const BUILT_IN_INVOICE_SERIES: readonly InvoiceSeriesDefinition[] = [
  { id: "normal", type: "normal", name: "Facturas normales", mask: "AAAA-####" },
  { id: "rectifying", type: "rectifying", name: "Facturas rectificativas", mask: "R-AAAA-####" },
];

export const isBuiltInSeries = (seriesId: string) => BUILT_IN_INVOICE_SERIES.some((s) => s.id === seriesId);

/** Every series of an organization from the stored ones: the built-in series, as changed, then the created ones. */
export function invoiceSeriesList(stored: readonly InvoiceSeriesDefinition[] = []): InvoiceSeriesDefinition[] {
  return [
    ...BUILT_IN_INVOICE_SERIES.map((builtIn) => stored.find((s) => s.id === builtIn.id) ?? builtIn),
    ...stored.filter((s) => !isBuiltInSeries(s.id)),
  ];
}

/** Stored series: ids are unique, built-in ones keep their type, and no two series share a format. */
export const storedInvoiceSeriesSchema = z.array(invoiceSeriesDefinitionSchema).superRefine((list, ctx) => {
  list.forEach((series, i) => {
    if (list.slice(0, i).some((other) => other.id === series.id))
      ctx.addIssue({ code: "custom", path: [i, "id"], message: "Duplicate series id." });
    const builtIn = BUILT_IN_INVOICE_SERIES.find((s) => s.id === series.id);
    if (builtIn && builtIn.type !== series.type)
      ctx.addIssue({ code: "custom", path: [i, "type"], message: "A built-in series keeps its type." });
  });
  const all = invoiceSeriesList(list);
  all.forEach((series, i) => {
    if (all.slice(0, i).some((other) => sameSeriesFormat(other.mask, series.mask)))
      ctx.addIssue({ code: "custom", path: [], message: `Another series already numbers with ${series.mask}.` });
  });
});

/** The series a document is numbered in: its own `seriesId`, or the built-in one of its type. */
export function invoiceSeriesOf(
  doc: { series: InvoiceSeries; seriesId?: string },
  stored: readonly InvoiceSeriesDefinition[] = [],
): InvoiceSeriesDefinition | undefined {
  return invoiceSeriesList(stored).find((series) => series.id === (doc.seriesId ?? doc.series));
}

/**
 * Why and how a rectifying invoice corrects the original. One by substitution
 * keeps its lines as the change too: the original's reversed, then the
 * corrected ones (`substitutionLines`).
 */
export const rectificationSchema = z.object({
  reason: z.enum(RECTIFICATION_REASONS),
  method: z.enum(RECTIFICATION_METHODS),
});
export type RectificationData = z.infer<typeof rectificationSchema>;

/** Income account in the Spanish chart of accounts (PGC), group 7. */
export const incomeTypeSchema = z.enum(["700", "705", "7098", "7099", "740", "746", "747", "752", "769"]);
export type IncomeType = z.infer<typeof incomeTypeSchema>;

const deliveryNoteUnitsSchema = z.object({ productId: id, quantity: z.number() });
export type DeliveryNoteUnits = z.infer<typeof deliveryNoteUnitsSchema>;

export const salesLineSchema = invoiceLineSchema.extend({
  id,
  concept: z.string(),
  /** Longer description printed under the concept. */
  detail: z.string().optional(),
  /** Service period. */
  serviceFrom: isoDate.optional(),
  serviceTo: isoDate.optional(),
  /** Catalog product it was made from; moves its stock when the catalog settings say so. */
  productId: id.optional(),
  /** Unit of measure of that product, printed next to the quantity. */
  unit: z.string().optional(),
  /** Products of a delivery note that one of this line stands for, when it groups several of the note's lines. */
  deliveryNoteUnits: z.array(deliveryNoteUnitsSchema).max(1000).optional(),
});
export type SalesLine = z.infer<typeof salesLineSchema>;

/**
 * What an invoice froze when it was issued: the client's fiscal data and the
 * totals. Editing the contact, or changing how core rounds, never alters an
 * issued invoice. Set by the server; the app never sends it.
 */
export const issuedSnapshotSchema = z.object({
  client: contactSchema.pick({
    name: true,
    taxId: true,
    address: true,
    postalCode: true,
    city: true,
    province: true,
    country: true,
  }),
  totals: invoiceTotalsSchema,
  /** When it was issued, which orders the invoices of the same day. Absent until the server answers. */
  issuedAt: z.iso.datetime().optional(),
});
export type IssuedSnapshot = z.infer<typeof issuedSnapshotSchema>;

/** Stable IDs shared by the client defaults, template overrides and document snapshots. */
export const BUILT_IN_NOTE_IDS = [
  "builtin-privacy",
  "builtin-late-payment",
  "builtin-copyright",
  "builtin-ownership",
  "builtin-transfer",
  "builtin-eu-goods",
  "builtin-reverse-charge",
] as const;
export function isBuiltInNote(id: string) {
  return BUILT_IN_NOTE_IDS.some((key) => key === id);
}

export const noteTemplateSchema = z.object({
  id,
  title: z.string(),
  text: z.string(),
});
export type NoteTemplate = z.infer<typeof noteTemplateSchema>;

export const noteBlockSchema = noteTemplateSchema.extend({
  /** Untouched client defaults are replaced when changing clients. */
  fromClient: z.literal(true).optional(),
});
export type NoteBlock = z.infer<typeof noteBlockSchema>;

const nonnegative = cents.refine((value) => value >= 0);
const claimAmounts = { interest: nonnegative, recovery: nonnegative };
const claimEntry = z.object({ id, date: isoDate, ...claimAmounts });
export const lateClaimSchema = z
  .object({
    agreedRate: z.string().max(12),
    revisions: z
      .array(
        z.object({
          asOf: isoDate,
          ...claimAmounts,
          balance: nonnegative,
          segments: z
            .array(
              z.object({
                start: isoDate,
                end: isoDate,
                days: z.int().positive(),
                yearDays: z.int().positive(),
                principal: nonnegative,
                bps: z.int().positive(),
                interest: nonnegative,
              }),
            )
            .min(1)
            .max(1024),
        }),
      )
      .min(1)
      .max(256),
    entries: z
      .array(
        z.discriminatedUnion("kind", [
          claimEntry.extend({ kind: z.literal("collection"), paymentMethodId: id, agreedOn: isoDate.optional() }),
          claimEntry.extend({ kind: z.literal("waiver") }),
        ]),
      )
      .min(1)
      .max(1000),
  })
  .refine((c) => {
    if (!c.revisions.length) return false;
    const b = claimBalance(c);
    return (
      Math.min(b.interest, b.recovery) >= 0 &&
      new Set(c.entries.map((e) => e.id)).size === c.entries.length &&
      c.entries.every((e) => e.interest + e.recovery > 0)
    );
  });
export type LateClaim = z.infer<typeof lateClaimSchema>;

export const salesDocumentSchema = z.object({
  /** Derived from the most recent record, never writable as invoice data. */
  verifactu: verifactuStateSchema.optional(),
  id,
  kind: salesKindSchema,
  /** Drafts are numbered in their own series (BOR-); issuing one gives it an invoice number. Null on older drafts. */
  number: z.string().nullable(),
  series: invoiceSeriesSchema,
  /** Custom series (`invoiceSettings.series`) of an invoice or draft; absent means the built-in series of `series`. */
  seriesId: id.optional(),
  /** Empty on drafts and quotes saved without a client. */
  clientId: id.or(z.literal("")),
  /** Transaction-specific. Omit to inherit on issue, use unspecified to opt out. */
  clientType: clientTypeSchema.optional(),
  issuedOn: isoDate,
  /** Due date for invoices; "valid until" for quotes. */
  dueOn: isoDate.nullable(),
  incomeType: incomeTypeSchema,
  withholding: withholdingKindSchema,
  operationType: operationTypeSchema,
  /** Date of the supply when it differs from the issue date. */
  operationOn: isoDate.nullable(),
  /** VAT cash accounting (criterio de caja). */
  cashBasis: z.boolean(),
  /** Property rental, reported in form 115/180. */
  rental: z.boolean(),
  rentalLocation: rentalLocationSchema.optional(),
  cadastralRef: z.string().optional(),
  /** Invoice a rectifying invoice corrects. */
  rectifiesId: id.optional(),
  /** Rectifying invoices only; absent on older ones, which were R1 by differences. */
  rectification: rectificationSchema.optional(),
  /** Delivery note an invoice was made from, which may have taken the stock already. */
  deliveryNoteId: id.optional(),
  lines: z.array(salesLineSchema),
  /** Expenses paid on the client's behalf (suplidos), outside the taxable base. */
  supplies: cents.optional(),
  /** Collections of an invoice, oldest first. A rectifying invoice's refunds are negative. */
  lateClaim: lateClaimSchema.optional(),
  payments: z.array(paymentSchema).optional(),
  tags: z.array(id).optional(),
  /** Document language and number format; empty means the client's default. */
  language: z.string().optional(),
  numberFormat: z.string().optional(),
  status: salesStatusSchema,
  /** Printed on the document. */
  publicNotes: z.string(),
  noteBlocks: z
    .array(noteBlockSchema)
    .refine((blocks) => new Set(blocks.map((b) => b.id)).size === blocks.length)
    .optional(),
  /** Only visible in cuentalibre. */
  privateNotes: z.string(),
  /** Supporting files (contracts, delivery proofs…). */
  attachments: z.array(attachmentSchema).optional(),
  /** Issued invoices only. */
  issued: issuedSnapshotSchema.optional(),
});
export type SalesDocument = z.infer<typeof salesDocumentSchema>;
