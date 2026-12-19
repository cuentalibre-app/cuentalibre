import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { checkSpanishTaxId } from "@cuentalibre/core";
import type { Env } from "../env";
import type { Credential } from "./authority";
import { prepareCertificate } from "./certificate";
import { certificateCredential } from "./transport";

/** Only Cloud mounts this directory. The credential is shared, but IZ860 is checked
 * independently for each organization and never cached here. */
export function operatorCredentials(env: Env): () => Promise<Credential | null> {
  const {
    VERIFACTU_OPERATOR_DIR: root,
    VERIFACTU_ENV: environment,
    VERIFACTU_QUALIFIED_POLICIES: policies,
    VERIFACTU_PRODUCER_NIF: proxy,
  } = env;
  if (!env.STRIPE_SECRET_KEY || !root || !policies || !proxy) return async () => null;

  const identity = checkSpanishTaxId(proxy);
  if (!identity.valid || identity.kind === "cif") return async () => null;

  const dir = join(root, environment);
  const file = join(dir, "operator.p12");
  const password = join(dir, "password");
  const issuers = join(dir, "issuers.pem");
  const validation = { issuers, policies: policies.split(","), environment };
  let cached: { revision: string; until: number; credential: Credential | null } | undefined;

  async function revision() {
    const files = await Promise.all([file, password, issuers].map((path) => lstat(path, { bigint: true })));
    const [bundle, secret] = files;
    // Allow owner and read-only group access. The CA bundle may be public.
    if (
      files.some((f) => !f.isFile() || f.mode & 0o022n) ||
      !bundle ||
      !secret ||
      (bundle.mode | secret.mode) & 0o007n ||
      bundle.size > 512n * 1024n ||
      secret.size > 514n
    )
      return null;
    return files.map((f) => [f.dev, f.ino, f.ctimeNs].join(":")).join("/");
  }

  async function load() {
    // Check replacements and removals on every use. Recheck CA validity at least once a minute.
    const current = await revision();
    if (!current) return null;
    const now = Date.now();
    if (cached?.revision === current && now < cached.until) return cached.credential;

    const credential = await read().catch(() => null);
    if (current !== (await revision())) return null;
    cached = {
      revision: current,
      until: Math.min(now + 60000, credential?.validUntil.getTime() ?? Infinity),
      credential,
    };
    return credential;
  }

  async function read() {
    const bytes = await readFile(file);
    const secret = (await readFile(password, "utf8")).replace(/\r?\n$/, "");
    const prepared = await prepareCertificate(new File([bytes], "operator.p12"), secret, validation);
    if (prepared.taxId !== proxy) return null;
    return certificateCredential(
      environment,
      Buffer.from(prepared.cert),
      Buffer.from(prepared.key),
      prepared.fingerprint,
    );
  }

  // Share validation across concurrent requests. Never fall back to an old key on failure.
  let pending: Promise<Credential | null> | undefined;
  return () =>
    (pending ??= load()
      .catch(() => null)
      .finally(() => {
        pending = undefined;
      }));
}
