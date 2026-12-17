import { checkSpanishTaxId, type VerifactuEnvironment } from "@cuentalibre/core";
import type { Tx } from "../db/client";
import type { Env } from "../env";
import { system, type Producer, type Installation } from "./record";

/** A server-side credential handle. No keys or credentials are part of the sync protocol. */
export interface Credential {
  holder: string;
  validFrom: Date;
  validUntil: Date;
  environment: VerifactuEnvironment;
  send: (xml: string) => Promise<string>;
}

interface Activation {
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

interface Grant {
  organizationId: string;
  issuer: string;
  proxy: string;
  power: string;
  validFrom: Date;
  validUntil: Date;
  revoked: boolean;
}

type Lookup<T> = (tx: Tx, organizationId: string) => Promise<T | null>;

/** Supplied only by trusted server configuration and the verified activation store (#264, #265, #269). */
export type Authority = {
  activation: Lookup<Activation>;
  /** Read verified absence evidence for this exact interrupted attempt (#266). Never do network I/O here. */
  confirmedAbsent?: (tx: Tx, organizationId: string, attempt: string, positions: number[]) => Promise<boolean>;
} & (
  | {
      deployment: "cloud";
      env: Pick<
        Env,
        "VERIFACTU_ENV" | "VERIFACTU_PRODUCER_NAME" | "VERIFACTU_PRODUCER_NIF" | "VERIFACTU_PRODUCER_ADDRESS"
      >;
      proxy: string;
      operator: () => Promise<Credential | null>;
      grant: Lookup<Grant>;
    }
  | {
      deployment: "selfHosted";
      environment: VerifactuEnvironment;
      profile: (tx: Tx) => Promise<Producer | null>;
      local: Lookup<{ organizationId: string; credential: Credential }>;
    }
);

function denied(): never {
  throw new Error("VERI*FACTU authorization unavailable");
}

export async function authorize(tx: Tx, authority: Authority, organizationId: string, issuer: string, at: Date) {
  const active = await authority.activation(tx, organizationId);
  if (
    !active ||
    active.organizationId !== organizationId ||
    active.issuer !== issuer ||
    active.suspended ||
    !(active.activeFrom <= at)
  )
    denied();
  let credential: Credential | null;
  let producer: Producer | null;
  let environment: VerifactuEnvironment;
  let sender: string;
  if (authority.deployment === "cloud") {
    const env = authority.env;
    environment = env.VERIFACTU_ENV;
    producer = {
      name: env.VERIFACTU_PRODUCER_NAME ?? "",
      taxId: env.VERIFACTU_PRODUCER_NIF ?? "",
      address: env.VERIFACTU_PRODUCER_ADDRESS ?? "",
    };
    sender = authority.proxy;
    credential = await authority.operator();
    const grant = await authority.grant(tx, organizationId);
    const now = new Date();
    if (
      !grant ||
      grant.organizationId !== organizationId ||
      grant.issuer !== issuer ||
      grant.proxy !== sender ||
      grant.power !== "IZ860" ||
      grant.revoked ||
      !(grant.validFrom <= now && now < grant.validUntil)
    )
      denied();
  } else {
    environment = authority.environment;
    producer = await authority.profile(tx);
    sender = issuer;
    const local = await authority.local(tx, organizationId);
    if (!local || local.organizationId !== organizationId) denied();
    credential = local.credential;
  }
  const now = new Date();
  if (
    !credential ||
    credential.environment !== environment ||
    credential.holder !== sender ||
    !(credential.validFrom <= now && now < credential.validUntil)
  )
    denied();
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
    sender,
    installation: active.installation,
    multiple: active.multiple,
    declarationId: d.id,
    producer,
    environment,
  };
  return { installation, credential };
}
