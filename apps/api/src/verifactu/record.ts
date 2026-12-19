import type { Producer } from "@cuentalibre/contracts";
import {
  chainVerifactuInvoice,
  verifactuQrUrl,
  type VerifactuEnvironment,
  type VerifactuInvoice,
  type VerifactuLink,
} from "@cuentalibre/core";

export const system = { name: "cuentalibre", id: "CL", version: "1.5.0" } as const;

export type { Producer };

export interface Installation {
  producer: Producer;
  sender: string;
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
) {
  const { issuedAt, ...fields } = invoice;
  return {
    ...fields,
    ...installation,
    system,
    correction,
    ...(await chainVerifactuInvoice(invoice, previous)),
    qrUrl: verifactuQrUrl(invoice, installation.environment),
  };
}
export type RecordData = Awaited<ReturnType<typeof makeRecord>>;
