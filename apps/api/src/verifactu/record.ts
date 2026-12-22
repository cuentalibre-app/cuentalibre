import type { Producer } from "@cuentalibre/contracts";
import {
  chainVerifactuInvoice,
  verifactuQrUrl,
  type VerifactuEnvironment,
  type VerifactuInvoice,
  type VerifactuLink,
} from "@cuentalibre/core";

/**
 * The version each release is published as: promoting reads it from here (.github/scripts/next-version.sh).
 * Changing it, `template` or its annex changes what the producer declares, so review them together.
 */
export const system = { name: "cuentalibre", id: "CL", version: "1.5.0" } as const;

export type { Producer };

export interface Installation {
  producer: Producer;
  installation: string;
  multiple: boolean;
  environment: VerifactuEnvironment;
  deployment: "cloud" | "selfHosted";
  declarationId: string;
}

export async function makeRecord(
  invoice: VerifactuInvoice,
  installation: Installation,
  previous: VerifactuLink | null,
  correction?: "X" | "S" | "N",
  /** A record that voids the invoice (RegistroAnulacion) instead of registering it. */
  voids?: true,
) {
  const { issuedAt, ...fields } = invoice;
  return {
    ...fields,
    ...installation,
    system,
    correction,
    voids,
    ...(await chainVerifactuInvoice(invoice, previous, voids)),
    qrUrl: verifactuQrUrl(invoice, installation.environment),
  };
}
export type RecordData = Awaited<ReturnType<typeof makeRecord>>;
