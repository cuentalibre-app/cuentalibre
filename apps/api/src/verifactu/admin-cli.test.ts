import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { newId, verifactuIdentity } from "@cuentalibre/core";
import { activation, membership } from "../db/schema";
import { db } from "../test/harness";
import { testDatabaseUrl } from "../test/database";
import { issuer, ISSUER_PROFILE } from "../test/sync";
import { verifiedGrant } from "./activation";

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

function cli(tool: "declare" | "review", mode: string, input: unknown, env = config) {
  return spawnSync(process.execPath, [join(dist, "verifactu", tool + "-cli.js"), "--staging", mode], {
    env,
    input: JSON.stringify(input),
    encoding: "utf8",
    timeout: 10000,
  });
}

it("checks staging without writing or printing configuration and rejects other targets", () => {
  for (const tool of ["declare", "review"] as const) {
    const result = cli(tool, "--check", {});
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("Cloud test");
    expect(result.stdout).not.toContain(config.VERIFACTU_PRODUCER_NIF);
  }
  expect(cli("declare", "--unknown", {}).status).toBe(1);
  expect(cli("declare", "--check", {}, { ...config, VERIFACTU_ENV: "production" }).status).toBe(1);
  expect(cli("review", "--check", {}, { ...config, WEB_ORIGIN: "https://app.example.org" }).status).toBe(1);
  expect(cli("declare", "--check", {}, { ...config, STRIPE_SECRET_KEY: "" }).status).toBe(1);
}, 30000);

it("prepares an unsigned declaration and rolls back a complete rehearsal", async () => {
  const { organizationId } = await issuer();
  const prepare = () => cli("declare", "--prepare", { organizationId }).stdout;
  const before = prepare();
  const draft = JSON.parse(before);
  expect(draft.confirm).toBe(false);
  expect(cli("declare", "--apply", draft).status).toBe(1);
  Object.assign(draft.document, { date: "2026-01-01", town: "Madrid", country: "España" });
  const result = cli("declare", "--dry-run", { ...draft, confirm: true });
  expect(result.status, result.stderr).toBe(0);
  expect(prepare()).toBe(before);
}, 30000);

it("commits only an explicit review of the current request and redacts failed input", async () => {
  const { organizationId } = await issuer();
  const [owner] = await db.select().from(membership).where(eq(membership.organizationId, organizationId));
  await db.insert(activation).values({
    organizationId,
    revision: newId(),
    issuer: ISSUER_PROFILE.taxId,
    name: verifactuIdentity(ISSUER_PROFILE).name,
    region: "peninsula",
    environment: "test",
    proxy: config.VERIFACTU_PRODUCER_NIF,
    requestedBy: owner!.userId,
  });
  const draft = JSON.parse(cli("review", "--prepare", { organizationId }).stdout);
  const input = {
    ...draft,
    accountRef: "private-account",
    grantRef: "private-grant",
    validFrom: "2026-01-01T00:00:00Z",
    validUntil: "2099-01-01T00:00:00Z",
  };
  expect(cli("review", "--apply", { ...input, environment: "production" }).status).toBe(1);
  const rehearsal = cli("review", "--dry-run", input);
  expect(rehearsal.status, rehearsal.stderr).toBe(0);
  expect(await verifiedGrant(db, organizationId)).toBeNull();
  expect(cli("review", "--apply", input).status).toBe(0);
  expect(await verifiedGrant(db, organizationId)).toMatchObject({ verified: true, organizationId });
  const stale = cli("review", "--apply", input);
  expect(stale.status).toBe(1);
  expect(stale.stdout + stale.stderr).not.toContain(input.grantRef);
}, 30000);
