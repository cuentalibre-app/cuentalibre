import { z } from "zod";

export const censusPairSchema = z.strictObject({
  taxId: z.string().trim().toUpperCase().length(9),
  name: z.string().trim().min(1).max(120),
});
export type CensusPair = z.infer<typeof censusPairSchema>;
export const censusResultSchema = z.enum(["identified", "unknown", "similar", "revoked", "inactive", "unprocessed"]);
export type CensusResult = z.infer<typeof censusResultSchema>;

export const verifactuStateSchema = z.object({
  revision: z.int().nonnegative(),
  generatedAt: z.string(),
  /** The AEAT checker link the invoice's QR code encodes, fixed when the record was generated. */
  qrUrl: z.string(),
  hasResponse: z.boolean(),
  status: z.enum(["pending", "accepted", "warnings", "rejected", "voided"]),
  pause: z.enum(["authorization", "fault", "reconciling"]).optional(),
  code: z.string().optional(),
  description: z.string().optional(),
  csv: z.string().optional(),
  correction: z
    .discriminatedUnion("target", [
      z.object({ target: z.literal("issuer"), name: z.string() }),
      z.object({
        target: z.literal("recipient"),
        name: z.string(),
        taxId: z.string(),
        /** Only for foreign clients: country code and AEAT kind of ID, which a correction keeps. */
        other: z.object({ country: z.string(), type: z.string() }).optional(),
      }),
      z.object({ target: z.literal("resend") }),
      /** The AEAT holds another invoice with this number and date, so this one can only be voided. */
      z.object({ target: z.literal("void") }),
    ])
    .optional(),
});
export type VerifactuState = z.infer<typeof verifactuStateSchema>;

export const correctVerifactuSchema = z.strictObject({
  type: z.literal("correctVerifactu"),
  id: z.uuid(),
  revision: z.int().nonnegative(),
  changes: z.union([
    z.strictObject({ issuerName: z.string().trim().min(1).max(120) }),
    z.strictObject({
      recipient: z.strictObject({
        taxId: z.string().trim().min(1).max(30),
        name: z.string().trim().min(1).max(120),
      }),
    }),
    /** The same data in a new record, for errors that don't come from the invoice. */
    z.strictObject({ resend: z.literal(true) }),
    z.strictObject({ void: z.literal(true) }),
  ]),
});
export type CorrectVerifactu = z.infer<typeof correctVerifactuSchema>;

export const certificateStatusSchema = z.strictObject({
  organizationId: z.uuid(),
  certificate: z
    .strictObject({
      holder: z.string(),
      taxId: z.string(),
      expires: z.iso.datetime(),
      warning: z.enum(["month", "week", "expired"]).nullable(),
    })
    .nullable(),
});
export type CertificateStatus = z.infer<typeof certificateStatusSchema>;

export const activationActionSchema = z.strictObject({
  organizationId: z.uuid(),
  action: z.enum(["activate", "exit"]),
  revision: z.uuid().nullable(),
  issuer: censusPairSchema,
  region: z.string(),
});
export type ActivationAction = z.infer<typeof activationActionSchema>;
/**
 * What keeps the business from sending: its fiscal data, the producer's declaration, a valid
 * certificate, the AEAT refusing that certificate, or only confirming the activation.
 */
export const activationBlockerSchema = z.enum(["issuer", "declaration", "certificate", "rejected", "activation"]);
export type ActivationBlocker = z.infer<typeof activationBlockerSchema>;
export const issuanceSchema = z.object({
  allowed: z.boolean(),
  verifactu: z.boolean(),
  /** Null when it can issue. */
  reason: activationBlockerSchema.nullable(),
});
export type Issuance = z.infer<typeof issuanceSchema>;
export const activationStatusSchema = z.object({
  organizationId: z.uuid(),
  revision: z.uuid().nullable(),
  issuer: z.object({ taxId: z.string(), name: z.string() }),
  region: z.string(),
  state: z.enum(["inactive", "active", "suspended", "scheduled"]),
  /** Null while the business sends. */
  reason: activationBlockerSchema.nullable(),
  exit: z.string().nullable(),
  notified: z.boolean(),
  test: z.boolean(),
});
export type ActivationStatus = z.infer<typeof activationStatusSchema>;

const written = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u);
export const producerSchema = z.strictObject({
  name: written(120),
  taxId: written(9).length(9),
  address: written(400),
});
export type Producer = z.infer<typeof producerSchema>;
export const declarationPlaceSchema = z.strictObject({
  date: z.iso.date(),
  town: written(100),
  country: written(100),
});
export const declarationSchema = z.strictObject({
  systemName: z.string(),
  systemId: z.string(),
  version: z.string(),
  text: z.string(),
  annex: z.string(),
  producer: producerSchema,
  ...declarationPlaceSchema.shape,
});
export type Declaration = z.infer<typeof declarationSchema>;
export const declarationActionSchema = z.strictObject({
  organizationId: z.string(),
  revision: z.uuid().nullable(),
  document: declarationSchema,
  confirm: z.literal(true),
});
export type DeclarationAction = z.infer<typeof declarationActionSchema>;
export const declarationsSchema = z.object({
  organizationId: z.string(),
  editable: z.boolean(),
  template: declarationSchema.omit({ producer: true, date: true, town: true, country: true }),
  producer: producerSchema.nullable(),
  current: z.uuid().nullable(),
  history: z.array(declarationSchema.extend({ id: z.uuid(), written: z.string() })),
});
export type Declarations = z.infer<typeof declarationsSchema>;

/** Preserve the exact written form, including labels, across releases. */
export function declarationText(d: Declaration) {
  return [
    d.text,
    "h) Nombre o razón social del productor: " + d.producer.name,
    "i) NIF español del productor: " + d.producer.taxId,
    "j) Dirección postal completa de contacto: " + d.producer.address,
    "k) El productor declara que el sistema en la versión indicada cumple el artículo 29.2.j) de la Ley 58/2003, General Tributaria, el Reglamento aprobado por el Real Decreto 1007/2023, la Orden HAC/1177/2024 y las especificaciones complementarias de la sede electrónica de la AEAT.",
    "l) Fecha y lugar de suscripción: " + d.date.split("-").reverse().join("/") + " · " + d.town + ", " + d.country,
    d.annex,
  ].join("\n\n");
}
