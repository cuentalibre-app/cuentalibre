import { system } from "./record";
import { status, storedActivation, issuance } from "./activation";
import type { Authority } from "./authority";
import { send, ISSUER_PROFILE } from "../test/sync";
import { expect, it, vi } from "vitest";
import { createApp } from "../app";
import { createAuth } from "../auth";
import {
  env,
  db,
  accountMailer,
  storage,
  signUp,
  addOrganization,
  createOrganization,
  clearDeclarations,
} from "../test/harness";
import { currentDeclaration, renew, subscribe, localProfile, template, declarations } from "./declarations";
import { loadEnv } from "../env";
import { user as users } from "../db/schema";
import { eq } from "drizzle-orm";
import type { Declarations } from "@cuentalibre/contracts";
import { verifactuToday } from "@cuentalibre/core";

const producer = { name: "Empresa de prueba", taxId: "B12345674", address: "Calle Mayor 1, 28001 Madrid, España" };
const place = { date: "2026-01-02", town: "Madrid", country: "España" };

it("isolates deployment archives and requires the installation administrator and exact reviewed version", async () => {
  await clearDeclarations();
  const config = env;
  const authority: Authority = {
    deployment: "selfHosted",
    environment: "test",
    producer: localProfile,
    declaration: (tx) => currentDeclaration(tx, "selfHosted", config),
    activation: async () => null,
    certificate: async (_, organizationId) => ({
      organizationId,
      fingerprint: "first",
      credential: {
        environment: "test",
        holder: ISSUER_PROFILE.taxId,
        validFrom: new Date(0),
        validUntil: new Date("2040-01-01"),
        send: async () => "",
      },
    }),
  };
  authority.activation = storedActivation(authority);
  const app = createApp({
    db,
    authority,
    env: config,
    auth: createAuth(db, config, accountMailer),
    storage,
    mailer: null,
  });
  await signUp("Earlier", app);
  const user = await signUp("Admin", app);
  const { id: organizationId } = await createOrganization(user, "First");
  const path = "/v1/verifactu/declarations";
  const read = async () => (await (await user.request(path)).json()) as Declarations;
  const post = (body: unknown, origin = env.WEB_ORIGIN) =>
    user.request(path, { method: "POST", headers: { origin }, body });
  await send(user, [{ type: "saveSettings", section: "businessProfile", data: ISSUER_PROFILE }]);
  const initial = await read();
  expect((await status(db, organizationId, authority)).ready).toBe(false);
  expect(initial.current).toBeNull();
  expect(initial.editable).toBe(false);
  const document = { ...initial.template, ...place, producer };
  const input = { organizationId, revision: null, document, confirm: true as const };
  expect((await post(input)).status).toBe(403);
  // The first account of the installation administers it
  await db
    .update(users)
    .set({ createdAt: new Date(0) })
    .where(eq(users.email, user.email));
  expect((await read()).editable).toBe(true);
  expect((await post(input, "https://wrong.example")).status).toBe(403);
  expect((await post({ ...input, document: { ...document, version: "old" } })).status).toBe(403);
  expect((await post(input)).status).toBe(200);
  expect((await post(input)).status).toBe(403);
  const first = await read();
  expect(first.history[0]?.written).toContain("02/01/2026");
  expect(first.current).toBeTruthy();
  const { issuer, region } = await status(db, organizationId, authority);
  expect(
    (
      await user.request("/v1/verifactu/activation", {
        method: "POST",
        headers: { origin: env.WEB_ORIGIN },
        body: { action: "activate", organizationId, revision: null, issuer, region },
      })
    ).status,
  ).toBe(200);
  expect((await status(db, organizationId, authority)).state).toBe("active");
  const { version } = system;
  const redeclare = async (changes: object) => {
    const { history } = await read();
    const body = { ...input, revision: history[0]!.id, document: { ...document, ...changes } };
    expect((await post(body)).status).toBe(200);
  };
  const state = async () => (await status(db, organizationId, authority)).state;
  try {
    Object.assign(system, { version: "next" });
    expect((await read()).current).toBeNull();
    expect(await state()).toBe("suspended");
    expect((await issuance(db, organizationId, authority)).allowed).toBe(false);
    // Once the producer declares the new version, the business goes on without activating again
    await redeclare(template("selfHosted"));
    expect(await state()).toBe("active");
    expect((await issuance(db, organizationId, authority)).allowed).toBe(true);
  } finally {
    Object.assign(system, { version });
  }
  await redeclare({ producer: { ...producer, address: "Calle Nueva 2, 28001 Madrid, España" } });
  expect(await state()).toBe("active");
  // Another producer is not who the business activated with
  await redeclare({ producer: { ...producer, taxId: "12345678Z" } });
  expect(await state()).toBe("suspended");
  const latest = await read();
  const second = await addOrganization(user, "Second");
  expect((await status(db, second.id, authority)).state).toBe("inactive");
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2028-10-05T21:59:59Z"));
    expect((await issuance(db, second.id, null)).allowed).toBe(true);
    vi.setSystemTime(new Date("2028-10-05T22:00:00Z"));
    expect((await issuance(db, second.id, null)).allowed).toBe(false);
  } finally {
    vi.useRealTimers();
  }
  expect((await declarations(db, "selfHosted", config, second.id, "other")).current).toBe(latest.current);
  expect(
    (
      await post({
        ...input,
        revision: latest.current,
        document: { ...document, producer: { ...producer, name: "Nuevo" } },
      })
    ).status,
  ).toBe(200);
  const next = await read();
  expect(next.current).not.toEqual(latest.current);
  expect(next.history.slice(1)).toEqual(latest.history);
  expect(next.history.at(-1)).toEqual(first.history[0]);
  const cloud = {
    ...env,
    VERIFACTU_PRODUCER_NAME: producer.name,
    VERIFACTU_PRODUCER_NIF: producer.taxId,
    VERIFACTU_PRODUCER_ADDRESS: producer.address,
  };
  expect(loadEnv({ VERIFACTU_PRODUCER_NAME: producer.name }).VERIFACTU_PRODUCER_NAME).toBeUndefined();
  expect((await declarations(db, "cloud", cloud, organizationId, "other")).history).toHaveLength(0);
  const cloudInput = { ...input, document: { ...document, ...template("cloud") } };
  const renewCloud = (config = cloud) => db.transaction((tx) => renew(tx, config));
  expect(await renewCloud()).toBe("none");
  await expect(db.transaction((tx) => subscribe(tx, "cloud", cloud, cloudInput, "owner"))).rejects.toThrow();
  await db.transaction((tx) => subscribe(tx, "cloud", cloud, cloudInput, null));
  expect(await currentDeclaration(db, "cloud", cloud)).toBeTruthy();
  expect(await currentDeclaration(db, "cloud", { ...cloud, VERIFACTU_PRODUCER_ADDRESS: "Otra" })).toBeNull();
  expect(await renewCloud()).toBe("current");
  const archived = async () => (await declarations(db, "cloud", cloud, organizationId, "other")).history;
  try {
    Object.assign(system, { version: "next" });
    expect(await renewCloud({ ...cloud, VERIFACTU_PRODUCER_NIF: "12345678Z" })).toBe("otherProducer");
    expect(await archived()).toHaveLength(1);
    expect(await renewCloud()).toBe("renewed");
    expect(await currentDeclaration(db, "cloud", cloud)).toMatchObject({ version: "next" });
    const [renewed, ...older] = await archived();
    expect(renewed).toMatchObject({ version: "next", producer, town: place.town, country: place.country });
    expect(renewed?.date).toBe(verifactuToday(new Date()));
    expect(older).toHaveLength(1);
  } finally {
    Object.assign(system, { version });
  }
  // Rolling back declares the older version again
  expect(await renewCloud()).toBe("renewed");
  expect(await currentDeclaration(db, "cloud", cloud)).toMatchObject({ version });
});
