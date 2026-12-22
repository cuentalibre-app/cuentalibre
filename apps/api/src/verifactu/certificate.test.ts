import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sendReminders } from "./reminders";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createAuth } from "../auth";
import { createApp } from "../app";
import { accountEmails, db, env, storage, signUp, createOrganization, accountMailer } from "../test/harness";
import { send, ISSUER_PROFILE } from "../test/sync";
import { issuerCertificate } from "../db/schema";
import { certificateConfig, issuerCertificates } from "./certificate";
import { rejectsCertificate } from "./transport";

const cwd = mkdtempSync(join(tmpdir(), "cl-certificate-"));
afterAll(() => rmSync(cwd, { recursive: true, force: true }));
function openssl(...args: string[]) {
  return execFileSync("openssl", args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
}
const settings = {
  ...env,
  WEB_ORIGIN: env.BETTER_AUTH_URL,
  VERIFACTU_CERTIFICATE_KEY: randomBytes(32).toString("base64"),
};
const auth = createAuth(db, settings, accountMailer);
const app = createApp({ db, mailer: null, env: settings, auth, storage });
const path = "/v1/verifactu/certificate";
const headers = { origin: settings.WEB_ORIGIN };
function issue(id: string) {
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

it("accepts Cloud uploads only from a session and with the producer configured", async () => {
  const cloud = { ...settings, STRIPE_SECRET_KEY: "test" };
  const upload = (env: typeof cloud) =>
    createApp({ db, mailer: null, auth, storage, env }).request(path, { method: "PUT", body: "ignored" });
  expect((await upload(cloud)).status).toBe(404);
  const producer = {
    VERIFACTU_PRODUCER_NAME: "Prueba",
    VERIFACTU_PRODUCER_NIF: "12345678Z",
    VERIFACTU_PRODUCER_ADDRESS: "Calle Mayor 1",
  };
  expect((await upload({ ...cloud, ...producer })).status).toBe(401);
});
it("validates the password and holder, isolates tenants and replaces or removes only the enrolled key", async () => {
  const owner = await signUp("Ana", app);
  const a = await createOrganization(owner, "Ana");
  await send(owner, [{ type: "saveSettings", section: "businessProfile", data: ISSUER_PROFILE }]);
  const other = await signUp("Juan", app);
  const b = await createOrganization(other, "Juan");
  const local = issuerCertificates(certificateConfig(settings)!);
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
  const [stored] = await db.select().from(issuerCertificate).where(eq(issuerCertificate.organizationId, a.id));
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
  await db.insert(issuerCertificate).values({ ...stored!, organizationId: b.id });
  await expect(local(db, b.id)).rejects.toThrow();
  await db.delete(issuerCertificate).where(eq(issuerCertificate.organizationId, b.id));
  expect((await other.request(path + "?organizationId=" + a.id, { method: "DELETE", headers })).status).toBe(403);
  await upload(issue(ISSUER_PROFILE.taxId));
  expect((await local(db, a.id))!.fingerprint).not.toBe(first!.fingerprint);
  expect((await owner.request(path + "?organizationId=" + a.id, { method: "DELETE", headers })).status).toBe(200);
  expect(await local(db, a.id)).toBeNull();
});

it("tells a certificate the AEAT rejects from an outage", () => {
  const page = (name: string) => "https://sede.agenciatributaria.gob.es/Sede/errores/" + name;
  expect(rejectsCertificate(403)).toBe(true);
  // What the AEAT's test environment answers to an unknown issuer and to no certificate
  expect(rejectsCertificate(302, page("erro4011.html"))).toBe(true);
  expect(rejectsCertificate(302, page("erro4033.html"))).toBe(true);
  expect(rejectsCertificate(302, page("erro5000.html"))).toBe(false);
  expect(rejectsCertificate(302)).toBe(false);
  expect(rejectsCertificate(503)).toBe(false);
});
