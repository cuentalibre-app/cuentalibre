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
  hasResponse: z.boolean(),
  status: z.enum(["pending", "accepted", "warnings", "rejected"]),
  pause: z.enum(["authorization", "fault", "reconciling"]).optional(),
  code: z.string().optional(),
  description: z.string().optional(),
  csv: z.string().optional(),
  correction: z
    .discriminatedUnion("target", [
      z.object({ target: z.literal("issuer"), name: z.string() }),
      z.object({ target: z.literal("recipient"), name: z.string(), taxId: z.string() }),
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
    z.strictObject({ recipient: censusPairSchema }),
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
  action: z.enum(["request", "activate", "exit"]),
  revision: z.uuid().nullable(),
  issuer: censusPairSchema,
  region: z.string(),
});
export type ActivationAction = z.infer<typeof activationActionSchema>;
export const activationStatusSchema = z.object({
  organizationId: z.uuid(),
  revision: z.uuid().nullable(),
  issuer: z.object({ taxId: z.string(), name: z.string() }),
  region: z.string(),
  proxy: censusPairSchema.nullable(),
  state: z.enum(["inactive", "pending", "active", "suspended", "scheduled", "outside"]),
  ready: z.boolean(),
  reviewed: z.boolean(),
  declared: z.boolean(),
  exit: z.string().nullable(),
  notified: z.boolean(),
  test: z.boolean(),
});
export type ActivationStatus = z.infer<typeof activationStatusSchema>;
