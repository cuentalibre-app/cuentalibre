import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  unlinkSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sendReminders } from "./reminders";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createAuth } from "../auth";
import { createApp } from "../app";
import { accountEmails, db, env, storage, signUp, createOrganization, accountMailer } from "../test/harness";
import { send, ISSUER_PROFILE } from "../test/sync";
import { localCertificate } from "../db/schema";
import { loadEnv } from "../env";
import { operatorCredentials } from "./operator";
import { certificateConfig, localCredentials } from "./certificate";

const cwd = mkdtempSync(join(tmpdir(), "cl-certificate-"));
afterAll(() => rmSync(cwd, { recursive: true, force: true }));
function openssl(...args: string[]) {
  return execFileSync("openssl", args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
}
const policy = "1.2.3.4";
const settings = {
  ...env,
  WEB_ORIGIN: env.BETTER_AUTH_URL,
  VERIFACTU_CERTIFICATE_KEY: randomBytes(32).toString("base64"),
  VERIFACTU_TRUSTED_ISSUERS: join(cwd, "ca.pem"),
  VERIFACTU_QUALIFIED_POLICIES: policy,
};
const auth = createAuth(db, settings, accountMailer);
const app = createApp({ db, mailer: null, env: settings, auth, storage });
const path = "/v1/verifactu/certificate";
const headers = { origin: settings.WEB_ORIGIN };
function issue(id: string, oid = policy) {
  openssl(
    "req",
    "-new",
    "-newkey",
    "ec",
    "-pkeyopt",
    "ec_paramgen_curve:prime256v1",
    "-nodes",
    "-subj",
    "/CN=Prueba/serialNumber=IDCES-" + id,
    "-keyout",
    "key",
    "-out",
    "csr",
  );
  writeFileSync(
    join(cwd, "ext"),
    "basicConstraints=CA:FALSE\ncertificatePolicies=" + oid + "\nextendedKeyUsage=clientAuth\n",
  );
  openssl(
    "x509",
    "-req",
    "-in",
    "csr",
    "-CA",
    "ca.pem",
    "-CAkey",
    "ca.key",
    "-CAcreateserial",
    "-extfile",
    "ext",
    "-days",
    "40",
    "-out",
    "leaf",
  );
  return openssl("pkcs12", "-export", "-inkey", "key", "-in", "leaf", "-passout", "pass:synthetic");
}
beforeAll(() => {
  openssl(
    "req",
    "-new",
    "-x509",
    "-newkey",
    "ec",
    "-pkeyopt",
    "ec_paramgen_curve:prime256v1",
    "-nodes",
    "-subj",
    "/CN=Synthetic CA",
    "-addext",
    "basicConstraints=critical,CA:TRUE",
    "-keyout",
    "ca.key",
    "-out",
    "ca.pem",
  );
});

it("rejects Cloud uploads before handling a file", async () => {
  const cloud = createApp({ db, mailer: null, auth, storage, env: { ...settings, STRIPE_SECRET_KEY: "test" } });
  expect((await cloud.request(path, { method: "PUT", body: "ignored" })).status).toBe(404);
});
it("validates the key, policy and issuer, isolates tenants and replaces or removes only the enrolled key", async () => {
  const owner = await signUp("Ana", app);
  const a = await createOrganization(owner, "Ana");
  await send(owner, [{ type: "saveSettings", section: "businessProfile", data: ISSUER_PROFILE }]);
  const other = await signUp("Juan", app);
  const b = await createOrganization(other, "Juan");
  const local = localCredentials(certificateConfig(settings)!);
  async function upload(data: Buffer, password = "synthetic") {
    const form = new FormData();
    form.set("organizationId", a.id);
    form.set("password", password);
    form.set("file", new File([new Uint8Array(data)], "test.pfx"));
    const response = await owner.request(path, { method: "PUT", form, headers });
    return await response.json();
  }
  const bytes = issue(ISSUER_PROFILE.taxId);
  expect(await upload(bytes, "wrong")).toMatchObject({ error: { code: "certificate_password" } });
  expect(await upload(issue("12345678Z"))).toMatchObject({ error: { code: "certificate_holder" } });
  expect(await upload(issue(ISSUER_PROFILE.taxId, "1.2.3.5"))).toMatchObject({
    error: { code: "certificate_qualification" },
  });
  const representative = await upload(issue("12345678Z/organizationIdentifier=VATES-" + ISSUER_PROFILE.taxId));
  expect(representative).toMatchObject({ certificate: { taxId: ISSUER_PROFILE.taxId } });
  const result = await upload(bytes);
  expect(result).toMatchObject({ certificate: { taxId: ISSUER_PROFILE.taxId, holder: "Prueba" } });
  expect(Object.keys((result as { certificate: object }).certificate).sort()).toEqual([
    "expires",
    "holder",
    "taxId",
    "warning",
  ]);
  const [stored] = await db.select().from(localCertificate).where(eq(localCertificate.organizationId, a.id));
  expect(Buffer.from(stored!.sealed, "base64").toString()).not.toContain("PRIVATE KEY");
  const remind = (days: number) =>
    sendReminders(db, accountMailer, new Date(stored!.expires.getTime() - days * 86400000));
  const notices = () => accountEmails.filter((m) => m.to.includes(owner.email) && m.subject.includes("VERI*FACTU"));
  await remind(31);
  expect(notices()).toHaveLength(0);
  await Promise.all([remind(30), remind(30)]);
  expect(notices()).toHaveLength(1);
  await remind(7);
  await remind(1);
  expect(notices()).toHaveLength(2);
  const first = await local(db, a.id);
  expect(first?.credential.holder).toBe(ISSUER_PROFILE.taxId);
  expect(await local(db, b.id)).toBeNull();
  await db.insert(localCertificate).values({ ...stored!, organizationId: b.id });
  await expect(local(db, b.id)).rejects.toThrow();
  await db.delete(localCertificate).where(eq(localCertificate.organizationId, b.id));
  expect((await other.request(path + "?organizationId=" + a.id, { method: "DELETE", headers })).status).toBe(403);
  await upload(issue(ISSUER_PROFILE.taxId));
  expect((await local(db, a.id))!.fingerprint).not.toBe(first!.fingerprint);
  expect((await owner.request(path + "?organizationId=" + a.id, { method: "DELETE", headers })).status).toBe(200);
  expect(await local(db, a.id)).toBeNull();
});

it("loads only the Cloud proxy for the selected environment and drops stale keys on rotation", async () => {
  const proxy = "12345678Z";
  const cloud = {
    ...env,
    STRIPE_SECRET_KEY: "test",
    VERIFACTU_ENV: "test" as const,
    VERIFACTU_PRODUCER_NIF: proxy,
    VERIFACTU_OPERATOR_DIR: cwd,
    VERIFACTU_QUALIFIED_POLICIES: policy,
  };
  const operator = operatorCredentials(cloud);
  expect(await operator()).toBeNull();
  const dir = join(cwd, "test");
  mkdirSync(dir);
  const password = join(dir, "password");
  const file = join(dir, "operator.p12");
  const replace = (bytes: Buffer) => {
    writeFileSync(file + ".next", bytes, { mode: 0o600 });
    renameSync(file + ".next", file);
  };
  copyFileSync(settings.VERIFACTU_TRUSTED_ISSUERS, join(dir, "issuers.pem"));
  chmodSync(join(dir, "issuers.pem"), 0o644);
  writeFileSync(password, "synthetic\n", { mode: 0o600 });
  replace(issue(proxy));
  const first = await operator();
  expect(first).toMatchObject({ holder: proxy, environment: "test" });
  expect(first?.census).toBeUndefined();
  expect(await operatorCredentials({ ...cloud, VERIFACTU_ENV: "production" })()).toBeNull();
  expect(await operatorCredentials({ ...cloud, STRIPE_SECRET_KEY: undefined })()).toBeNull();
  expect(loadEnv({ VERIFACTU_OPERATOR_DIR: cwd }).VERIFACTU_OPERATOR_DIR).toBeUndefined();

  chmodSync(password, 0o644);
  expect(await operator()).toBeNull();
  chmodSync(password, 0o600);
  replace(issue(ISSUER_PROFILE.taxId));
  expect(await operator()).toBeNull();
  replace(issue(proxy, "1.2.3.5"));
  expect(await operator()).toBeNull();
  replace(issue(proxy));
  writeFileSync(password, "wrong");
  expect(await operator()).toBeNull();
  writeFileSync(password, "synthetic");
  const renewed = await operator();
  expect(renewed?.holder).toBe(proxy);
  expect(renewed?.send).not.toBe(first?.send);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(renewed!.validUntil);
    expect(await operator()).toBeNull();
  } finally {
    vi.useRealTimers();
  }
  replace(issue(proxy));
  expect((await operator())?.holder).toBe(proxy);
  unlinkSync(file);
  expect(await operator()).toBeNull();
});
