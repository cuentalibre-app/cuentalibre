import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { newId, substitutionLines } from "@cuentalibre/core";
import { verifactuFlow as flow, verifactuOutbox as outbox, verifactuRecord as records } from "../db/schema";
import { loadEnv } from "../env";
import { applyCommands, lockOrganization } from "../sync/write";
import { db } from "../test/harness";
import { client, document, issuer, line, workspace } from "../test/sync";
import type { Authority, Credential } from "./authority";
import { dispatch } from "./dispatch";
import { system } from "./record";
import { recordWriter, registerCorrection } from "./register";
import { parseResponse } from "./response";
import { submission } from "./xml";

const accepted = readFileSync(new URL("./fixtures/accepted.xml", import.meta.url), "utf8");
const fault =
  '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>Invalid header</faultstring></s:Fault></s:Body></s:Envelope>';
const answer = (status: string, code: string, detail = "") =>
  accepted
    .replace(
      ">Correcto</tikR:EstadoEnvio>",
      status === "Incorrecto" ? ">Incorrecto</tikR:EstadoEnvio>" : ">ParcialmenteCorrecto</tikR:EstadoEnvio>",
    )
    .replace(
      "<tikR:EstadoRegistro>Correcto</tikR:EstadoRegistro>",
      `<tikR:EstadoRegistro>${status}</tikR:EstadoRegistro><tikR:CodigoErrorRegistro>${code}</tikR:CodigoErrorRegistro>${detail}`,
    );
const duplicate = answer(
  "Incorrecto",
  "3000",
  `<tikR:RegistroDuplicado><tik:IdPeticionRegistroDuplicado>ABC</tik:IdPeticionRegistroDuplicado><tik:EstadoRegistroDuplicado>Correcta</tik:EstadoRegistroDuplicado></tikR:RegistroDuplicado>`,
);
const producer = { name: "Fabricante de prueba", taxId: "B12345674", address: "Calle Mayor 1" };
const period = { validFrom: new Date(0), validUntil: new Date("2100-01-01") };
const sellerId = "50123456Q";

async function setup() {
  const user = await issuer();
  const id = user.organizationId;
  const buyer = client();
  const activation = {
    organizationId: id,
    issuer: sellerId,
    activeFrom: new Date(0),
    suspended: false,
    installation: id,
    multiple: true,
    declaration: {
      id: newId(),
      producer,
      systemId: system.id,
      systemName: system.name,
      version: String(system.version),
    },
  };
  const send = vi.fn<Credential["send"]>().mockResolvedValue(accepted);
  const grant = { organizationId: id, issuer: sellerId, proxy: "89890001K", power: "IZ860", revoked: false, ...period };
  const operator: Credential = { holder: grant.proxy, environment: "test", send, ...period };
  const env = loadEnv({
    VERIFACTU_ENV: "test",
    VERIFACTU_PRODUCER_NAME: producer.name,
    VERIFACTU_PRODUCER_NIF: producer.taxId,
    VERIFACTU_PRODUCER_ADDRESS: producer.address,
  });
  const cloud: Authority = {
    deployment: "cloud",
    proxy: grant.proxy,
    env,
    operator: async () => operator,
    activation: async () => activation,
    grant: async () => grant,
  };
  const local = { organizationId: id, credential: { ...operator, holder: sellerId } };
  const self: Authority = {
    deployment: "selfHosted",
    environment: "test",
    activation: async () => activation,
    profile: async () => producer,
    local: async () => local,
  };
  const scope = { organizationId: id, userId: null };
  await applyCommands(db, scope, [{ type: "create", entity: "clients", data: buyer }]);
  const issue = (data = document(buyer.id), authority: Authority = cloud) =>
    applyCommands(db, { ...scope, registerVerifactu: recordWriter(authority) }, [{ type: "issue", data }]);
  const chain = () => db.select().from(records).where(eq(records.organizationId, id)).orderBy(records.position);
  const receipts = () => db.select().from(outbox).where(eq(outbox.organizationId, id)).orderBy(outbox.position);
  const ready = () =>
    db
      .update(flow)
      .set({ nextAt: new Date(0), lockedUntil: new Date(0) })
      .where(eq(flow.organizationId, id));
  return {
    user,
    id,
    buyer,
    activation,
    grant,
    operator,
    send,
    env,
    cloud,
    self,
    local,
    scope,
    issue,
    chain,
    receipts,
    ready,
  };
}

it("serializes concurrent issuance, protects registered documents and commits nothing on failure", async () => {
  const { issue, activation, user, buyer, chain, receipts, scope } = await setup();
  activation.declaration.version = "older";
  await expect(issue()).rejects.toThrow("authorization");
  expect((await workspace(user)).salesDocuments).toHaveLength(0);
  activation.declaration.version = system.version;
  await Promise.all([issue(), issue(), issue()]);
  const rows = await chain();
  expect(rows.map((r) => [r.position, r.data.number, r.data.previous?.hash])).toEqual([
    [1, "2026-0001", undefined],
    [2, "2026-0002", rows[0]!.data.hash],
    [3, "2026-0003", rows[1]!.data.hash],
  ]);
  expect(await receipts()).toHaveLength(3);
  const id = rows[2]!.invoiceId;
  await expect(applyCommands(db, scope, [{ type: "delete", entity: "salesDocuments", id }])).rejects.toThrow(
    "rectified",
  );
  await expect(
    applyCommands(db, scope, [{ type: "update", entity: "salesDocuments", id, changes: { lines: [line()] } }]),
  ).rejects.toThrow("rectified");
  await applyCommands(db, scope, [{ type: "issue", data: document(buyer.id), number: "2026-0004" }]);
  expect(await chain()).toHaveLength(3);
});

it("uses the corrected invoice for a substitution and keeps the original amounts separately", async () => {
  const { issue, chain, buyer } = await setup();
  const original = document(buyer.id);
  await issue(original);
  await issue(
    document(buyer.id, {
      series: "rectifying",
      rectifiesId: original.id,
      rectification: { reason: "R4", method: "substitution" },
      lines: substitutionLines(original.lines, [line({ unitPrice: 200 })]),
    }),
  );
  const data = (await chain()).map((r) => r.data);
  expect(data[1]).toMatchObject({
    invoiceType: "R4",
    rectified: { number: "2026-0001", base: 100000, vat: 21000, method: "S" },
    total: 24200,
  });
  expect(submission(data)).toContain("<sf:BaseRectificada>1000.00</sf:BaseRectificada>");
});

it("matches reordered replies by fiscal ID, saves each result and honors flow control", async () => {
  const { id, cloud, issue, send, receipts } = await setup();
  await issue();
  await issue();
  const second = answer("AceptadoConErrores", "2000")
    .match(/<tikR:RespuestaLinea>[\s\S]*?<\/tikR:RespuestaLinea>/)![0]
    .replace("2026-0001", "2026-0002");
  send.mockResolvedValueOnce(
    accepted
      .replace(">Correcto</tikR:EstadoEnvio>", ">ParcialmenteCorrecto</tikR:EstadoEnvio>")
      .replace("<tikR:RespuestaLinea>", second + "<tikR:RespuestaLinea>")
      .replace(">60<", ">120<"),
  );
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect((await receipts()).map((r) => [r.result?.status, r.csv])).toEqual([
    ["Correcto", "TESTCSV123456789"],
    ["AceptadoConErrores", "TESTCSV123456789"],
  ]);
  await issue();
  expect(await dispatch(db, id, cloud)).toBe("idle");
  expect(send).toHaveBeenCalledTimes(1);
  expect((await db.select().from(flow).where(eq(flow.organizationId, id)))[0]?.waitSeconds).toBe(120);
});

it("retries the frozen record after a lost response, rechecking revocation and credential rotation", async () => {
  const { id, cloud, send, issue, grant, operator, env, activation, chain, ready, receipts } = await setup();
  await issue();
  send.mockRejectedValueOnce(new Error("network"));
  expect(await dispatch(db, id, cloud)).toBe("interrupted");
  await issue(); // Must stay outside the interrupted batch.
  await ready();
  grant.revoked = true;
  await expect(dispatch(db, id, cloud)).rejects.toThrow("authorization");
  grant.revoked = false;
  operator.validUntil = new Date(0);
  await expect(dispatch(db, id, cloud)).rejects.toThrow("authorization");
  operator.validUntil = period.validUntil;
  expect(await dispatch(db, id, cloud)).toBe("reconcile");
  expect(send).toHaveBeenCalledOnce();
  cloud.confirmedAbsent = async (_tx, org, attempt, positions) =>
    org === id && !!attempt && positions.length === 1 && positions[0] === 1;
  const renewed = vi.fn<Credential["send"]>().mockResolvedValue(duplicate);
  operator.send = renewed;
  env.VERIFACTU_PRODUCER_NAME = "New company";
  activation.declaration.producer = { ...producer, name: "New company" };
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect(renewed.mock.calls[0]![0]).toContain("<sf:Incidencia>S</sf:Incidencia>");
  expect(renewed.mock.calls[0]![0]).toContain(producer.name);
  expect(renewed.mock.calls[0]![0]).not.toContain("2026-0002");
  expect(renewed.mock.calls[0]![0]).toContain((await chain())[0]!.data.hash);
  expect((await receipts())[0]?.result).toMatchObject({
    status: "Incorrecto",
    code: "3000",
    duplicate: { status: "Correcta", requestId: "ABC" },
  });
});

it("recovers a dead sender's lease and ignores a late reply from the old attempt", async () => {
  const { id, cloud, send, issue, ready, receipts } = await setup();
  await issue();
  let resolveLate!: (response: string) => void;
  send.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveLate = resolve;
      }),
  );
  const first = dispatch(db, id, cloud);
  await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
  expect(await dispatch(db, id, cloud)).toBe("idle");
  await ready();
  expect(await dispatch(db, id, cloud)).toBe("reconcile");
  cloud.confirmedAbsent = async () => true;
  expect(await dispatch(db, id, cloud)).toBe("answered");
  resolveLate(answer("Incorrecto", "1001"));
  expect(await first).toBe("stale");
  expect((await receipts())[0]?.result?.status).toBe("Correcto");
  expect(send.mock.calls[1]![0]).toContain("<sf:Incidencia>S");
});

it("stops a whole-message fault without consuming records", async () => {
  const { id, cloud, issue, send, receipts } = await setup();
  await issue();
  send.mockResolvedValueOnce(fault);
  expect(await dispatch(db, id, cloud)).toBe("fault");
  expect((await receipts())[0]?.answeredAt).toBeNull();
  expect(await dispatch(db, id, cloud)).toBe("idle");
});

it("isolates grants and local credentials even with identical issuer NIFs", async () => {
  const a = await setup(),
    b = await setup();
  b.cloud.operator = a.cloud.operator;
  b.cloud.grant = a.cloud.grant;
  await a.issue();
  await expect(b.issue()).rejects.toThrow("authorization");
  a.grant.proxy = sellerId;
  await expect(dispatch(db, a.id, a.cloud)).rejects.toThrow("authorization");
  b.local.organizationId = a.id;
  await expect(b.issue(undefined, b.self)).rejects.toThrow("authorization");
  b.local.organizationId = b.id;
  await b.issue(undefined, b.self);
  await expect(dispatch(db, b.id, b.cloud)).rejects.toThrow();
  expect(await dispatch(db, b.id, b.self)).toBe("answered");
  expect((await a.receipts())[0]?.answeredAt).toBeNull();
  expect(a.send).not.toHaveBeenCalled();
});

it("rejects foreign, incomplete or malformed receipts and chains corrections as new records", async () => {
  const { id, cloud, issue, chain, send } = await setup();
  await issue();
  const first = (await chain())[0]!.data;
  for (const xml of [
    accepted.replace("2026-0001", "2026-0002"),
    accepted.slice(0, -50),
    "<html/>",
    "<!DOCTYPE a><a/>",
  ]) {
    expect(() => parseResponse(xml, [first])).toThrow();
  }
  send.mockResolvedValueOnce(answer("Incorrecto", "1001"));
  await dispatch(db, id, cloud);
  await db.transaction(async (tx) => {
    await lockOrganization(tx, id);
    await registerCorrection(tx, cloud, id, first.id, {
      recipient: { ...first.recipient, name: "Corrected & checked" },
    });
  });
  const rows = await chain();
  expect(rows[1]?.revision).toBe(1);
  expect(rows[1]?.data.previous?.hash).toBe(first.hash);
  expect(submission([rows[1]!.data])).toContain("<sf:RechazoPrevio>X");
  expect(submission([rows[1]!.data])).toContain("Corrected &amp; checked");
});

it("blocks premature or suspended issuance, missing producers, mismatched credentials and oversized batches", async () => {
  const { issue, activation, env, operator, chain, send } = await setup();
  expect(loadEnv({}).VERIFACTU_ENV).toBe("production");
  expect(() => loadEnv({ VERIFACTU_ENV: "off" })).toThrow();
  activation.activeFrom = new Date("2100-01-01");
  await expect(issue()).rejects.toThrow("authorization");
  activation.activeFrom = new Date(0);
  activation.suspended = true;
  await expect(issue()).rejects.toThrow("authorization");
  activation.suspended = false;
  env.VERIFACTU_PRODUCER_NIF = "";
  await expect(issue()).rejects.toThrow("authorization");
  env.VERIFACTU_PRODUCER_NIF = producer.taxId;
  operator.environment = "production";
  await expect(issue()).rejects.toThrow("authorization");
  operator.environment = "test";
  operator.holder = sellerId;
  await expect(issue()).rejects.toThrow("authorization");
  operator.holder = "89890001K";
  await issue();
  const first = (await chain())[0]!.data;
  expect(first.number).toBe("2026-0001");
  expect(() => submission(Array(1001).fill(first))).toThrow("batch");
  expect(() => submission([first, { ...first, issuer: { ...first.issuer, taxId: "89890002E" } }])).toThrow("batch");
  expect(send).not.toHaveBeenCalled();
});
