import { z } from "zod";
import { attachmentSchema, id } from "./common";
import { withholdingKindSchema } from "./core";

export const contactRoleSchema = z.enum(["client", "supplier"]);
export type ContactRole = z.infer<typeof contactRoleSchema>;

export const bankAccountSchema = z.object({
  id,
  /** Without spaces. */
  iban: z.string().regex(/^[A-Z]{2}[0-9]{2}[A-Z0-9]{1,30}$/),
  bic: z.string().optional(),
  notes: z.string().optional(),
  /** The account used for direct debits and printed on documents. */
  isDefault: z.boolean(),
});
export type BankAccount = z.infer<typeof bankAccountSchema>;

/** Codes of the public body that receives an electronic invoice through FACe (DIR3). */
export const eInvoiceCodesSchema = z.object({
  accountingOffice: z.string().optional(),
  managementBody: z.string().optional(),
  processingUnit: z.string().optional(),
  proposingBody: z.string().optional(),
});
export type EInvoiceCodes = z.infer<typeof eInvoiceCodesSchema>;

/** What VIES answered the last time a contact's VAT number was checked. */
export const viesCheckSchema = z.object({
  /** The VAT number checked, with its country prefix ("IE6388047V"); a check of another number no longer applies. */
  vatNumber: z.string(),
  /** When VIES answered. */
  checkedAt: z.iso.datetime(),
  /** Whether the number is registered for intra-EU operations. */
  valid: z.boolean(),
  /** Name and address on record, when the member state gives them. */
  name: z.string().optional(),
  address: z.string().optional(),
  /** VIES's consultation number: proof of the check for the tax agency. */
  consultationNumber: z.string().optional(),
});
export type ViesCheck = z.infer<typeof viesCheckSchema>;

export const clientTypeSchema = z.enum(["unspecified", "consumer", "business", "publicAdministration"]);
export type ClientType = z.infer<typeof clientTypeSchema>;

export const contactSchema = z.object({
  id,
  /** Name or company name. */
  name: z.string().min(1),
  /** NIF, or VAT number for EU contacts. Required unless `variousClients`. */
  taxId: z.string(),
  /**
   * Clients only: the "Clientes varios" client that groups sales to
   * unidentified clients. The only contact that may have no tax ID.
   */
  variousClients: z.boolean().optional(),
  clientType: clientTypeSchema.optional(),
  defaultNoteIds: z.array(id).optional(),
  address: z.string().optional(),
  postalCode: z.string().optional(),
  /** Town (población). */
  city: z.string().optional(),
  province: z.string().optional(),
  /** Spanish name of the country, as in COUNTRIES; Spain when missing. */
  country: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  mobile: z.string().optional(),
  fax: z.string().optional(),
  website: z.string().optional(),
  /** Registered in the EU VAT information exchange system (VIES), for intra-EU operations. */
  vies: z.boolean().optional(),
  /** The last check of `taxId` against VIES, which sets `vies`. */
  viesCheck: viesCheckSchema.optional(),
  /** Default discount on document lines, as a whole percentage. */
  discount: z.number().min(0).max(100).optional(),
  /** Income-tax withholding applied by default on their documents. */
  withholding: withholdingKindSchema.optional(),
  paymentMethodId: id.optional(),
  /** Clients only: default language and number format of documents; empty uses the document's own. */
  language: z.string().optional(),
  numberFormat: z.string().optional(),
  bankAccounts: z.array(bankAccountSchema).optional(),
  eInvoice: eInvoiceCodesSchema.optional(),
  /** Free fields, named in the contacts settings. */
  custom1: z.string().optional(),
  custom2: z.string().optional(),
  notes: z.string().optional(),
  tags: z.array(id).optional(),
  attachments: z.array(attachmentSchema).optional(),
});
export type Contact = z.infer<typeof contactSchema>;

/** A VAT number to check against VIES, of a contact in another EU member state. */
export const viesCheckRequestSchema = z.object({
  /** With or without its country prefix. */
  taxId: z.string().min(1),
  /** Spanish name of the member state, as in contacts. */
  country: z.string().min(1),
});
export type ViesCheckRequest = z.infer<typeof viesCheckRequestSchema>;
