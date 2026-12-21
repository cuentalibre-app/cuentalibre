import { checkSpanishTaxId, type VerifactuEnvironment } from "@cuentalibre/core";
import { ApiError } from "../errors";
import type { Tx } from "../db/client";
import { system, type Producer, type Installation } from "./record";

/** A server-side credential handle. No keys or credentials are part of the sync protocol. */
export interface Credential {
  holder: string;
  validFrom: Date;
  validUntil: Date;
  environment: VerifactuEnvironment;
  census?: (xml: string) => Promise<string>;
  send: (xml: string) => Promise<string>;
}

export interface Activation {
  exit?: string | null;
  /** Changes each time the business activates. */
  verificationId: string;
  organizationId: string;
  issuer: string;
  activeFrom: Date;
  suspended: boolean;
  installation: string;
  multiple: boolean;
  declaration: {
    id: string;
    producer: Producer;
    version: string;
    systemId: string;
    systemName: string;
  };
}

type Lookup<T> = (tx: Tx, organizationId: string) => Promise<T | null>;

/** Supplied only by trusted server configuration and the stores of activations, certificates and declarations. */
export interface Authority {
  deployment: Installation["deployment"];
  environment: VerifactuEnvironment;
  activation: Lookup<Activation>;
  declaration?: Lookup<Activation["declaration"]>;
  producer: (tx: Tx) => Promise<Producer | null>;
  /** The business's own certificate. Nothing else may authenticate its requests. */
  certificate: Lookup<{ organizationId: string; credential: Credential; fingerprint: string }>;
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

export async function authorize(tx: Tx, authority: Authority, organizationId: string, issuer: string, at: Date) {
  const active = await authority.activation(tx, organizationId);
  if (
    !active ||
    active.organizationId !== organizationId ||
    active.issuer !== issuer ||
    !active.verificationId ||
    active.suspended ||
    !(active.activeFrom <= at)
  )
    denied();
  const { credential, fingerprint } = await issuerCredential(tx, authority, organizationId, issuer);
  const producer = await authority.producer(tx);
  const d = active.declaration;
  if (
    !producer ||
    !producer.name.trim() ||
    producer.name.length > 120 ||
    !producer.address.trim() ||
    !checkSpanishTaxId(producer.taxId).valid ||
    !active.installation.trim() ||
    active.installation.length > 100 ||
    !d.id ||
    d.systemId !== system.id ||
    d.systemName !== system.name ||
    d.version !== system.version ||
    d.producer.taxId !== producer.taxId ||
    d.producer.name !== producer.name ||
    d.producer.address !== producer.address
  )
    denied();
  const installation: Installation = {
    deployment: authority.deployment,
    installation: active.installation,
    multiple: active.multiple,
    declarationId: d.id,
    producer,
    environment: authority.environment,
  };
  // Replacing the certificate counts as a new verification, so it clears an AEAT denial
  const verificationId = `${active.verificationId}/${fingerprint}`;
  return { installation, credential, verificationId, exit: active.exit };
}
