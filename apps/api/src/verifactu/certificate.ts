import { spawn } from "node:child_process";
import { createCipheriv, createDecipheriv, createPrivateKey, randomBytes, X509Certificate } from "node:crypto";
import type { Writable } from "node:stream";
import { eq } from "drizzle-orm";
import { certificateWarning, filerTaxId, newId } from "@cuentalibre/core";
import type { CertificateStatus } from "@cuentalibre/contracts";
import type { Tx } from "../db/client";
import { certificateEvent, issuerCertificate as certificates } from "../db/schema";
import type { Env } from "../env";
import { ApiError } from "../errors";
import { readSettings } from "../sync/settings";
import { cloudProducer } from "./declarations";
import { certificateCredential } from "./transport";

/** Both deployments keep each business's certificate encrypted; Cloud also needs its producer. */
export function certificateConfig(env: Env) {
  const { VERIFACTU_CERTIFICATE_KEY: key } = env;
  if (!key || (env.STRIPE_SECRET_KEY && !cloudProducer(env))) return null;
  const url = new URL(env.WEB_ORIGIN);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  // Development against the AEAT's test environment may use a local name such as cuentalibre.local
  const trial = env.NODE_ENV === "development" && env.VERIFACTU_ENV === "test";
  if (url.protocol !== "https:" && !local && !trial) throw new Error("Certificate management requires HTTPS");
  if (key === env.BETTER_AUTH_SECRET) throw new Error("Use a separate certificate encryption key");
  return { key: Buffer.from(key, "base64"), environment: env.VERIFACTU_ENV };
}
type Config = NonNullable<ReturnType<typeof certificateConfig>>;
function invalid(reason: string): never {
  throw new ApiError(400, "certificate_" + reason, "Certificate validation failed.");
}

// No temporary files, command-line secrets, environment credentials or raw OpenSSL errors.
function openssl(args: string[], input: Buffer, password = "") {
  return new Promise<string>((resolve, reject) => {
    const child = spawn("openssl", args, {
      env: { PATH: process.env.PATH },
      stdio: ["pipe", "pipe", "pipe", "pipe"],
      timeout: 5000,
    });
    const fail = () => reject(new ApiError(503, "certificate_service", "Certificate service unavailable."));
    child.on("error", fail);
    child.stdin!.on("error", () => {}).end(input);
    (child.stdio[3] as Writable).on("error", () => {}).end(password + "\n");
    let output = "",
      diagnostic = "";
    child.stdout!.setEncoding("utf8").on("data", (chunk) => {
      output += chunk;
      if (output.length > 1024 * 1024) child.kill();
    });
    child.stderr!.setEncoding("utf8").on("data", (chunk) => {
      if (diagnostic.length < 4096) diagnostic += chunk;
    });
    child.on("close", (code) => {
      if (code === 0) resolve(output);
      else if (code === null) fail();
      else
        reject(
          new ApiError(
            400,
            /mac verify|invalid password|bad decrypt/i.test(diagnostic) ? "certificate_password" : "certificate_file",
            "Certificate validation failed.",
          ),
        );
    });
  });
}

/**
 * Checks what the business can fix: the file, its password, the dates and whose it is. Who issued it
 * is for the AEAT to accept or reject, when activating and on every submission.
 */
export async function prepareCertificate(file: File, password: string, config: Config) {
  if (!/\.(p12|pfx)$/i.test(file.name) || !file.size || file.size > 512 * 1024) invalid("file");
  if (/[\r\n\0]/.test(password) || Buffer.byteLength(password) > 512) invalid("password");
  const input = Buffer.from(await file.arrayBuffer());
  let pem: string;
  try {
    pem = await openssl(["pkcs12", "-noenc", "-passin", "fd:3"], input, password);
  } catch (error) {
    // Older PKCS#12 exports can use RC2 for the certificate bag.
    if (!(error instanceof ApiError) || error.code !== "certificate_file") throw error;
    pem = await openssl(["pkcs12", "-legacy", "-noenc", "-passin", "fd:3"], input, password);
  }
  const keys = pem.match(/-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----/g);
  if (keys?.length !== 1) invalid("key");
  const key = keys[0]!;
  const privateKey = createPrivateKey(key);
  const leaves = (pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [])
    .map((c) => new X509Certificate(c))
    .filter((c) => c.checkPrivateKey(privateKey));
  if (leaves.length !== 1) invalid("key");
  const leaf = leaves[0]!;
  const now = new Date();
  if (leaf.validFromDate > now) invalid("future");
  if (leaf.validToDate <= now) invalid("expired");
  const subject = leaf.toLegacyObject().subject;
  const holder = subject.CN;
  if (typeof holder !== "string" || !holder.trim()) invalid("holder");
  const cert = leaf.toString();
  const fingerprint = leaf.fingerprint256;
  let taxId: string;
  try {
    taxId = certificateCredential(config.environment, Buffer.from(cert), Buffer.from(key), fingerprint).holder;
  } catch {
    invalid("holder");
  }
  return { holder, taxId, fingerprint, expires: leaf.validToDate, cert, key };
}

export async function storeCertificate(
  tx: Tx,
  { organizationId, userId }: { organizationId: string; userId: string | null },
  config: Config,
  prepared: Awaited<ReturnType<typeof prepareCertificate>> | null,
) {
  const tenant = eq(certificates.organizationId, organizationId);
  const log = (action: "installed" | "replaced" | "removed", fingerprint: string) =>
    tx.insert(certificateEvent).values({ id: newId(), organizationId, action, fingerprint, userId });
  if (!prepared) {
    const [removed] = await tx.delete(certificates).where(tenant).returning({ fingerprint: certificates.fingerprint });
    if (removed) await log("removed", removed.fingerprint);
    return;
  }
  const { key, cert, ...metadata } = prepared;
  if (filerTaxId((await readSettings(tx, organizationId)).businessProfile.taxId) !== metadata.taxId) invalid("holder");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", config.key, iv);
  cipher.setAAD(Buffer.from(organizationId));
  const sealed = Buffer.concat([iv, cipher.update(cert + key), cipher.final(), cipher.getAuthTag()]).toString("base64");
  const values = { ...metadata, sealed, notified: null };
  const [previous] = await tx.select({ taxId: certificates.taxId }).from(certificates).where(tenant);
  await tx
    .insert(certificates)
    .values({ organizationId, ...values })
    .onConflictDoUpdate({ target: certificates.organizationId, set: values });
  await log(previous ? "replaced" : "installed", metadata.fingerprint);
}

export async function certificateStatus(tx: Tx, organizationId: string): Promise<CertificateStatus> {
  const [row] = await tx
    .select({ holder: certificates.holder, taxId: certificates.taxId, expires: certificates.expires })
    .from(certificates)
    .where(eq(certificates.organizationId, organizationId));
  return {
    organizationId,
    certificate: row
      ? { ...row, expires: row.expires.toISOString(), warning: certificateWarning(row.expires, new Date()) }
      : null,
  };
}

export function issuerCertificates(config: Config) {
  return async (tx: Tx, organizationId: string) => {
    const [row] = await tx.select().from(certificates).where(eq(certificates.organizationId, organizationId));
    if (!row || row.expires <= new Date()) return null;
    const bytes = Buffer.from(row.sealed, "base64");
    const decipher = createDecipheriv("aes-256-gcm", config.key, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(organizationId));
    decipher.setAuthTag(bytes.subarray(-16));
    const pem = Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
    const leaf = new X509Certificate(pem);
    const key = pem.subarray(pem.indexOf("-----BEGIN PRIVATE KEY-----"));
    const credential = certificateCredential(config.environment, Buffer.from(leaf.toString()), key, row.fingerprint);
    return { organizationId, credential, fingerprint: row.fingerprint };
  };
}
