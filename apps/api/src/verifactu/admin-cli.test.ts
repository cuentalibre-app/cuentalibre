import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, onTestFinished } from "vitest";
import { producerProfile, signedDeclaration } from "../db/schema";
import { testDatabaseUrl } from "../test/database";
import { db } from "../test/harness";
import { issuer } from "../test/sync";

// Exercise the exact standalone entry points copied into the Cloud image.
const dist = mkdtempSync(join(tmpdir(), "cl-admin-"));
beforeAll(() => {
  execFileSync(process.execPath, ["build.mjs", dist]);
}, 30000);
afterAll(() => rmSync(dist, { recursive: true, force: true }));

const config = {
  DATABASE_URL: testDatabaseUrl,
  WEB_ORIGIN: "https://app-staging.cuentalibre.es",
  STRIPE_SECRET_KEY: "sk_test_example",
  STRIPE_WEBHOOK_SECRET: "example",
  STRIPE_PRICE_MONTHLY: "monthly",
  STRIPE_PRICE_QUARTERLY: "quarterly",
  STRIPE_PRICE_YEARLY: "yearly",
  VERIFACTU_ENV: "test",
  VERIFACTU_PRODUCER_NAME: "Prueba",
  VERIFACTU_PRODUCER_NIF: "12345678Z",
  VERIFACTU_PRODUCER_ADDRESS: "Calle Mayor 1",
};

function run(name: string, args: string[], input: unknown, env = config) {
  return spawnSync(process.execPath, [join(dist, "verifactu", name), ...args], {
    env,
    input: JSON.stringify(input),
    encoding: "utf8",
    timeout: 10000,
  });
}
const cli = (mode: string, input: unknown, env = config) => run("declare-cli.js", ["--staging", mode], input, env);

it("checks staging without writing or printing configuration and rejects other targets", () => {
  const result = cli("--check", {});
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain("Cloud test");
  expect(result.stdout).not.toContain(config.VERIFACTU_PRODUCER_NIF);
  expect(cli("--unknown", {}).status).toBe(1);
  expect(cli("--check", {}, { ...config, VERIFACTU_ENV: "production" }).status).toBe(1);
  expect(cli("--check", {}, { ...config, WEB_ORIGIN: "https://app.example.org" }).status).toBe(1);
  expect(cli("--check", {}, { ...config, STRIPE_SECRET_KEY: "" }).status).toBe(1);
}, 30000);

it("prepares an unsigned declaration and rolls back a complete rehearsal", async () => {
  const { organizationId } = await issuer();
  const prepare = () => cli("--prepare", { organizationId }).stdout;
  const before = prepare();
  const draft = JSON.parse(before);
  expect(draft.confirm).toBe(false);
  expect(cli("--apply", draft).status).toBe(1);
  Object.assign(draft.document, { date: "2026-01-01", town: "Madrid", country: "España" });
  const result = cli("--dry-run", { ...draft, confirm: true });
  expect(result.status, result.stderr).toBe(0);
  expect(prepare()).toBe(before);
}, 30000);

it("renews on deploy only what an operator subscribed first, without printing the producer", async () => {
  // The declaration covers the whole installation, and other test files share the database
  onTestFinished(async () => {
    await db.delete(producerProfile).where(eq(producerProfile.deployment, "cloud"));
    await db.delete(signedDeclaration).where(eq(signedDeclaration.deployment, "cloud"));
  });
  const { organizationId } = await issuer();
  const renew = (env = config) => run("renew-cli.js", [], {}, env);
  const first = renew();
  expect(first.status, first.stderr).toBe(0);
  expect(first.stdout).toContain("No declaration to renew");
  const draft = JSON.parse(cli("--prepare", { organizationId }).stdout);
  Object.assign(draft.document, { date: "2026-01-01", town: "Madrid", country: "España" });
  expect(cli("--apply", { ...draft, confirm: true }).status).toBe(0);
  expect(renew().stdout).toContain("already subscribed");
  const moved = renew({ ...config, VERIFACTU_PRODUCER_ADDRESS: "Calle Nueva 2" });
  expect(moved.stdout).toMatch(/^Subscribed the declaration of [\d.]+\.\n$/);
  expect(renew({ ...config, VERIFACTU_PRODUCER_NIF: "B12345674" }).status).toBe(1);
  expect(renew({ ...config, STRIPE_SECRET_KEY: "" }).status).toBe(1);
}, 60000);
