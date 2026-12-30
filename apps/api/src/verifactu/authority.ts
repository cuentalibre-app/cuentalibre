import type { VerifactuEnvironment } from "@cuentalibre/core";
import { ApiError } from "../errors";
import type { Tx } from "../db/client";
import type { Producer, Installation } from "./record";

/** A server-side credential handle. No keys or credentials are part of the sync protocol. */
export interface Credential {
  holder: string;
  validFrom: Date;
  validUntil: Date;
  environment: VerifactuEnvironment;
  census?: (xml: string) => Promise<string>;
  send: (xml: string) => Promise<string>;
}

/** The installation's signed declaration for the running version. */
export interface Declaration {
  id: string;
  producer: Producer;
}

/** Supplied only by trusted server configuration and the stores of certificates and declarations. */
export interface Authority {
  deployment: Installation["deployment"];
  environment: VerifactuEnvironment;
  /** Null until the producer signs the running version with its current details. */
  declaration: (tx: Tx) => Promise<Declaration | null>;
  /** The business's own certificate. Nothing else may authenticate its requests. */
  certificate: (
    tx: Tx,
    organizationId: string,
  ) => Promise<{ organizationId: string; credential: Credential; fingerprint: string } | null>;
}

export class AuthorityError extends ApiError {
  constructor() {
    super(403, "verifactu_unauthorized", "VERI*FACTU authorization unavailable");
  }
}

export function denied(): never {
  throw new AuthorityError();
}

/** Reads the certificate on every use, so a removed, expired or foreign one never sends. */
export async function issuerCredential(tx: Tx, authority: Authority, organizationId: string, issuer: string) {
  const stored = await authority.certificate(tx, organizationId).catch(denied);
  const now = new Date();
  if (
    !stored ||
    stored.organizationId !== organizationId ||
    stored.credential.environment !== authority.environment ||
    stored.credential.holder !== issuer ||
    !(stored.credential.validFrom <= now && now < stored.credential.validUntil)
  )
    denied();
  return stored;
}
