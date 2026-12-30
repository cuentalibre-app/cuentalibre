import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { newId, substitutionLines } from "@cuentalibre/core";
import {
  activation,
  censusCheck,
  session,
  outbox as jobs,
  verifactuFlow as flow,
  verifactuRecord as records,
} from "../db/schema";
import { loadEnv } from "../env";
import { RetryLater } from "../outbox/worker";
import { applyCommands, lockOrganization } from "../sync/write";
import { db } from "../test/harness";
import { client, document, issuer, ISSUER_PROFILE, line, workspace } from "../test/sync";
import { AuthorityError, type Authority, type Credential } from "./authority";
import { checkCensus } from "./census";
import { deliveryHandler } from "./worker";
import { dispatch } from "./dispatch";
import { registerCorrection } from "./register";
import { parseResponse } from "./response";
import { namespace, soap, submission } from "./xml";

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
function consultation(record?: { hash: string; installation: string }, system = "CL") {
  return `<s:Envelope xmlns:s="${soap}" xmlns:i="${namespace}SuministroInformacion.xsd"><s:Body>
    <RespuestaConsultaFactuSistemaFacturacion xmlns="${namespace}RespuestaConsultaLR.xsd">
    <Cabecera><i:ObligadoEmision><i:NIF>50123456Q</i:NIF></i:ObligadoEmision></Cabecera>
    <PeriodoImputacion><Ejercicio>2026</Ejercicio><Periodo>10</Periodo></PeriodoImputacion>
    <IndicadorPaginacion>N</IndicadorPaginacion>
    <ResultadoConsulta>${record ? "ConDatos" : "SinDatos"}</ResultadoConsulta>
    ${
      record
        ? `<RegistroRespuestaConsultaFactuSistemaFacturacion>
    <IDFactura><i:IDEmisorFactura>50123456Q</i:IDEmisorFactura><i:NumSerieFactura>2026-0001</i:NumSerieFactura>
    <i:FechaExpedicionFactura>05-10-2026</i:FechaExpedicionFactura></IDFactura>
    <DatosRegistroFacturacion><SistemaInformatico><i:NumeroInstalacion>${record.installation}</i:NumeroInstalacion>
    <i:IdSistemaInformatico>${system}</i:IdSistemaInformatico><i:NIF>B12345674</i:NIF></SistemaInformatico>
    <Huella>${record.hash}</Huella></DatosRegistroFacturacion>
    <EstadoRegistro><EstadoRegistro>Correcto</EstadoRegistro></EstadoRegistro></RegistroRespuestaConsultaFactuSistemaFacturacion>`
        : ""
    }
    </RespuestaConsultaFactuSistemaFacturacion></s:Body></s:Envelope>`;
}
const producer = { name: "Fabricante de prueba", taxId: "B12345674", address: "Calle Mayor 1" };
const period = { validFrom: new Date(0), validUntil: new Date("2100-01-01") };
const sellerId = "50123456Q";

/** A business with a certificate, a declared installation and, unless told otherwise, VERI*FACTU active. */
async function setup({ active = true } = {}) {
  const user = await issuer();
  const id = user.organizationId;
  const buyer = client();
  const declaration = { id: newId(), producer };
  const send = vi.fn<Credential["send"]>().mockResolvedValue(accepted);
  const credential: Credential = { holder: sellerId, environment: "test", send, ...period };
  const certificate = { organizationId: id, credential, fingerprint: "first" };
  const cloud: Authority = {
    deployment: "cloud",
    environment: "test",
    declaration: async () => declaration,
    certificate: async () => certificate,
  };
  const self: Authority = { ...cloud, deployment: "selfHosted" };
  const scope = { organizationId: id, userId: null };
  await applyCommands(db, scope, [{ type: "create", entity: "clients", data: buyer }]);
  const enrolled = {
    revision: newId(),
    issuer: sellerId,
    name: "Martín Sanz Lucía",
    region: "peninsula",
    environment: "test",
    requestedBy: user.email,
    verificationId: newId(),
    activeFrom: new Date(0),
    declarationId: declaration.id,
  };
  if (active) await db.insert(activation).values({ ...enrolled, organizationId: id });
  const enroll = (changes: Partial<typeof activation.$inferInsert>) =>
    db.update(activation).set(changes).where(eq(activation.organizationId, id));
  const suspend = () => enroll({ verificationId: null });
  const restore = () => enroll(enrolled);
  const issue = (data = document(buyer.id), authority: Authority = cloud) =>
    applyCommands(db, { ...scope, authority }, [{ type: "issue", data }]);
  const chain = () => db.select().from(records).where(eq(records.organizationId, id)).orderBy(records.position);
  const receipts = chain;
  const ready = () =>
    db
      .update(flow)
      .set({ nextAt: new Date(0), lockedUntil: new Date(0) })
      .where(eq(flow.organizationId, id));
  return {
    user,
    id,
    buyer,
    declaration,
    enroll,
    suspend,
    restore,
    credential,
    certificate,
    send,
    cloud,
    self,
    scope,
    issue,
    chain,
    receipts,
    ready,
  };
}

it("serializes concurrent issuance, protects registered documents and commits nothing on failure", async () => {
  const { issue, cloud, declaration, user, buyer, chain, receipts, scope } = await setup();
  cloud.declaration = async () => null;
  await expect(issue()).rejects.toThrow("authorization");
  expect((await workspace(user)).salesDocuments).toHaveLength(0);
  cloud.declaration = async () => declaration;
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
  const { id, cloud, issue, send, receipts, user, chain } = await setup();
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
  const record = (await chain())[0]!.data;
  const response = await user.request(`/v1/sales-documents/${record.id}/verifactu-responses`);
  const [download] = (await response.json()) as { xml: string }[];
  expect(download!.xml).not.toContain("2026-0002");
  expect(parseResponse(download!.xml, [record])).toMatchObject({ kind: "reply", results: [{ status: "Correcto" }] });
  expect((await receipts()).map((r) => [r.result?.status, r.csv])).toEqual([
    ["Correcto", "TESTCSV123456789"],
    ["AceptadoConErrores", "TESTCSV123456789"],
  ]);
  await issue();
  expect(await dispatch(db, id, cloud)).toBe("idle");
  expect(send).toHaveBeenCalledTimes(1);
  expect((await db.select().from(flow).where(eq(flow.organizationId, id)))[0]?.waitSeconds).toBe(120);
});

it("retries the frozen record after a lost response, rechecking the certificate and its replacement", async () => {
  const { id, cloud, send, issue, credential, certificate, declaration, chain, ready, receipts } = await setup();
  await issue();
  send.mockRejectedValueOnce(new Error("network"));
  expect(await dispatch(db, id, cloud)).toBe("interrupted");
  await issue(); // Must stay outside the interrupted batch.
  await ready();
  cloud.certificate = async () => null;
  expect(await dispatch(db, id, cloud)).toBe("suspended");
  cloud.certificate = async () => certificate;
  credential.validUntil = new Date(0);
  expect(await dispatch(db, id, cloud)).toBe("suspended");
  credential.validUntil = period.validUntil;
  expect(send).toHaveBeenCalledOnce();
  send.mockResolvedValueOnce(consultation());
  expect(await dispatch(db, id, cloud)).toBe("absent");
  expect(send.mock.calls[1]![0]).toContain("ConsultaFactuSistemaFacturacion");
  const renewed = vi.fn<Credential["send"]>().mockResolvedValue(duplicate);
  certificate.credential = { ...credential, send: renewed };
  certificate.fingerprint = "renewed";
  declaration.producer = { ...producer, name: "New company" };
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
  send.mockResolvedValueOnce(consultation());
  expect(await dispatch(db, id, cloud)).toBe("absent");
  expect(await dispatch(db, id, cloud)).toBe("answered");
  resolveLate(answer("Incorrecto", "1001"));
  expect(await first).toBe("stale");
  expect((await receipts())[0]?.result?.status).toBe("Correcto");
  expect(send.mock.calls[2]![0]).toContain("<sf:Incidencia>S");
});

it("retries a whole-message fault later and lifts it from every pending invoice once it works", async () => {
  const { id, user, cloud, issue, send, ready, receipts } = await setup();
  await issue();
  await issue();
  const pauses = async () => (await workspace(user)).salesDocuments.map((d) => d.verifactu?.pause);
  send.mockResolvedValueOnce(fault);
  expect(await dispatch(db, id, cloud)).toBe("fault");
  expect(await pauses()).toEqual(["fault", "fault"]);
  // Not before the wait
  expect(await dispatch(db, id, cloud)).toBe("idle");
  await ready();
  send.mockResolvedValueOnce(consultation());
  expect(await dispatch(db, id, cloud)).toBe("absent");
  send.mockResolvedValueOnce(consultation().replaceAll("2026-0001", "2026-0002"));
  expect(await dispatch(db, id, cloud)).toBe("absent");
  // Failing again waits longer
  send.mockResolvedValueOnce(fault);
  expect(await dispatch(db, id, cloud)).toBe("fault");
  const [state] = await db.select().from(flow).where(eq(flow.organizationId, id));
  expect(state).toMatchObject({ failures: 2, fault: "Invalid header" });
  expect(state!.nextAt!.getTime()).toBeGreaterThan(Date.now() + 100_000);
  await ready();
  send.mockResolvedValueOnce(consultation()).mockResolvedValueOnce(consultation());
  await dispatch(db, id, cloud);
  await dispatch(db, id, cloud);
  const line = /<tikR:RespuestaLinea>[\s\S]*<\/tikR:RespuestaLinea>/.exec(accepted)![0];
  send.mockResolvedValueOnce(accepted.replace(line, line + line.replace("2026-0001", "2026-0002")));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect((await receipts()).every((r) => r.answeredAt)).toBe(true);
  expect(await pauses()).toEqual([undefined, undefined]);
});

it("never sends one business's records with another's certificate, even with identical issuer NIFs", async () => {
  const a = await setup(),
    b = await setup();
  await a.issue();
  await b.issue();
  b.cloud.certificate = a.cloud.certificate;
  await expect(b.issue()).rejects.toThrow("authorization");
  expect(await dispatch(db, b.id, b.cloud)).toBe("suspended");
  expect(a.send).not.toHaveBeenCalled();
  b.cloud.certificate = async () => b.certificate;
  expect(await dispatch(db, b.id, b.cloud)).toBe("answered");
  expect(b.send).toHaveBeenCalledOnce();
  expect(a.send).not.toHaveBeenCalled();
  expect((await a.receipts())[0]?.answeredAt).toBeNull();
});

it("keeps Cloud and self-hosted chains apart", async () => {
  const { id, issue, self, cloud, send } = await setup();
  await issue(undefined, self);
  await expect(issue()).rejects.toThrow("chain");
  expect(await dispatch(db, id, cloud)).toBe("suspended");
  expect(send).not.toHaveBeenCalled();
  expect(await dispatch(db, id, self)).toBe("answered");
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
  send.mockResolvedValueOnce(answer("Incorrecto", "1193"));
  await dispatch(db, id, cloud);
  await db.transaction(async (tx) => {
    await lockOrganization(tx, id);
    await registerCorrection(tx, cloud, id, {
      type: "correctVerifactu",
      id: first.id,
      revision: 0,
      changes: {
        recipient: { taxId: first.recipient.taxId, name: "Corrected & checked" },
      },
    });
  });
  const rows = await chain();
  expect(rows[1]?.revision).toBe(1);
  expect(rows[1]?.data.previous?.hash).toBe(first.hash);
  expect(submission([rows[1]!.data])).toContain("<sf:RechazoPrevio>X");
  expect(submission([rows[1]!.data])).toContain("Corrected &amp; checked");
});

it("blocks premature or suspended issuance, foreign declarations, mismatched credentials and oversized batches", async () => {
  const { issue, enroll, suspend, restore, declaration, cloud, credential, chain, send } = await setup();
  expect(loadEnv({}).VERIFACTU_ENV).toBe("production");
  expect(() => loadEnv({ VERIFACTU_ENV: "off" })).toThrow();
  await enroll({ activeFrom: new Date("2100-01-01") });
  await expect(issue()).rejects.toThrow("authorization");
  await suspend();
  await expect(issue()).rejects.toThrow("authorization");
  await restore();
  cloud.declaration = async () => ({ ...declaration, id: newId() });
  await expect(issue()).rejects.toThrow("authorization");
  cloud.declaration = async () => declaration;
  credential.environment = "production";
  await expect(issue()).rejects.toThrow("authorization");
  credential.environment = "test";
  credential.holder = "89890001K";
  await expect(issue()).rejects.toThrow("authorization");
  credential.holder = sellerId;
  await issue();
  const first = (await chain())[0]!.data;
  expect(first.number).toBe("2026-0001");
  expect(() => submission(Array(1001).fill(first))).toThrow("batch");
  expect(() => submission([first, { ...first, issuer: { ...first.issuer, taxId: "89890002E" } }])).toThrow("batch");
  expect(send).not.toHaveBeenCalled();
});

it("suspends in flight, retains the receipt and reconciles before sending the next invoice", async () => {
  const { id, user, suspend, restore, certificate, send, issue, ready, chain, receipts, cloud } = await setup();
  await issue();
  const first = (await chain())[0]!.data;
  send.mockImplementationOnce(async () => {
    cloud.certificate = async () => null;
    return accepted;
  });
  expect(await dispatch(db, id, cloud)).toBe("suspended");
  expect((await workspace(user)).salesDocuments[0]?.verifactu).toMatchObject({
    status: "pending",
    pause: "authorization",
    csv: "TESTCSV123456789",
    qrUrl: first.qrUrl,
  });
  await ready();
  expect(await dispatch(db, id, cloud)).toBe("suspended");
  cloud.certificate = async () => certificate;
  await suspend();
  expect(await dispatch(db, id, cloud)).toBe("suspended");
  await restore();
  await issue();
  send.mockResolvedValueOnce(consultation(first));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect(send.mock.calls[1]![0]).toContain("ConsultaFactuSistemaFacturacion");
  expect((await receipts())[0]).toMatchObject({ csv: "TESTCSV123456789", result: { status: "Correcto" } });
  expect((await receipts())[1]?.answeredAt).toBeNull();
  const route = `/v1/sales-documents/${first.id}/verifactu-responses`;
  expect(await (await user.request(route)).json()).toMatchObject([{ xml: accepted }, { xml: consultation(first) }]);
  const other = await setup();
  expect((await other.user.request(route)).status).toBe(404);
  send.mockResolvedValueOnce(accepted.replace("2026-0001", "2026-0002"));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect(send.mock.calls[2]![0]).not.toContain("<sf:Incidencia>");
});

it("keeps a duplicate pending until the exact fingerprint is confirmed and preserves CSV", async () => {
  const { id, user, cloud, issue, send, ready, chain, receipts } = await setup();
  await issue();
  send.mockResolvedValueOnce(duplicate);
  await dispatch(db, id, cloud);
  expect((await receipts())[0]?.answeredAt).toBeNull();
  expect((await workspace(user)).salesDocuments[0]?.verifactu?.status).toBe("pending");
  await ready();
  send.mockResolvedValueOnce(consultation());
  expect(await dispatch(db, id, cloud)).toBe("fault");
  expect((await receipts())[0]).toMatchObject({ answeredAt: null, csv: "TESTCSV123456789" });
  expect(await dispatch(db, id, cloud)).toBe("idle");
  await ready();
  send.mockResolvedValueOnce(consultation((await chain())[0]!.data));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect((await receipts())[0]).toMatchObject({ csv: "TESTCSV123456789", result: { status: "Correcto" } });
});

it.each([
  ["another installation", { installation: "other" }, "CL"],
  ["another program", {}, "XX"],
  ["another invoice of this installation", {}, "CL"],
])("rejects an invoice whose number belongs to %s and sends the rest", async (_, changes, system) => {
  const { id, user, cloud, issue, send, ready, chain } = await setup();
  await issue();
  await issue();
  const taken = consultation({ ...(await chain())[0]!.data, hash: "B".repeat(64), ...changes }, system);
  // The first reply is lost, so the invoice is looked up before it goes out again
  send.mockRejectedValueOnce(new Error("network"));
  expect(await dispatch(db, id, cloud)).toBe("interrupted");
  await ready();
  send.mockResolvedValueOnce(taken);
  expect(await dispatch(db, id, cloud)).toBe("absent");
  send.mockResolvedValueOnce(consultation((await chain())[1]!.data).replace("2026-0001", "2026-0002"));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  await ready();
  send.mockResolvedValueOnce(duplicate);
  expect(await dispatch(db, id, cloud)).toBe("answered");
  await ready();
  await issue();
  send.mockResolvedValueOnce(taken);
  expect(await dispatch(db, id, cloud)).toBe("answered");
  const states = (await workspace(user)).salesDocuments.map((d) => [d.number, d.verifactu]);
  expect(Object.fromEntries(states)["2026-0001"]).toMatchObject({ status: "rejected", code: "3000" });
  expect(Object.fromEntries(states)["2026-0001"]).toMatchObject({ correction: { target: "void" } });
  expect(Object.fromEntries(states)["2026-0002"]).toMatchObject({ status: "accepted" });
  await ready();
  send.mockResolvedValueOnce(accepted.replace("2026-0001", "2026-0003"));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect((await chain()).every((r) => r.answeredAt)).toBe(true);
});

it("voids an invoice whose number another one holds, without asking the AEAT to void that one", async () => {
  const { id, user, cloud, scope, issue, send, ready, chain, buyer } = await setup();
  const actor = { ...scope, authority: cloud };
  const invoice = async (number: string) => (await workspace(user)).salesDocuments.find((d) => d.number === number)!;
  const update = (changes: object) =>
    applyCommands(db, scope, [{ type: "update", entity: "salesDocuments", id: first.id, changes: { ...changes } }]);
  const voidIt = (revision: number) =>
    applyCommands(db, actor, [{ type: "correctVerifactu", id: first.id, revision, changes: { void: true } }]);
  const original = document(buyer.id);
  await issue(original);
  const first = (await chain())[0]!.data;
  await expect(voidIt(0)).rejects.toMatchObject({ code: "verifactu_stale" });
  send.mockResolvedValueOnce(duplicate);
  expect(await dispatch(db, id, cloud)).toBe("answered");
  await ready();
  send.mockResolvedValueOnce(consultation({ hash: "B".repeat(64), installation: "other" }));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect((await invoice("2026-0001")).verifactu).toMatchObject({ status: "rejected", correction: { target: "void" } });

  // Its collections would count without it
  await update({ payments: [{ id: newId(), date: "2026-10-05", amount: 100, paymentMethodId: "transfer" }] });
  await expect(voidIt(0)).rejects.toMatchObject({ code: "invoice_collected" });
  await update({ payments: [] });
  await voidIt(0);
  expect(await invoice("2026-0001")).toMatchObject({ status: "voided", verifactu: { status: "pending", revision: 1 } });
  await expect(
    update({ payments: [{ id: newId(), date: "2026-10-05", amount: 100, paymentMethodId: "transfer" }] }),
  ).rejects.toThrow("voided");
  await update({ privateNotes: "Repetida" });
  expect((await invoice("2026-0001")).status).toBe("voided");
  await expect(issue(document(buyer.id, { series: "rectifying", rectifiesId: original.id }))).rejects.toThrow(
    "rectifiesId",
  );
  // The number stays taken, and the chain goes on from the record that voids
  await issue();
  const rows = await chain();
  expect(rows.map((r) => [r.data.number, r.data.voids])).toEqual([
    ["2026-0001", undefined],
    ["2026-0001", true],
    ["2026-0002", undefined],
  ]);
  expect(rows[1]!.data.previous?.hash).toBe(first.hash);
  expect(rows[2]!.data.previous?.hash).toBe(rows[1]!.data.hash);

  // The first attempt is lost: it goes out again as it was, with nothing to look up
  send.mockRejectedValueOnce(new Error("network"));
  await ready();
  expect(await dispatch(db, id, cloud)).toBe("interrupted");
  await ready();
  send.mockResolvedValueOnce(consultation().replaceAll("2026-0001", "2026-0002"));
  expect(await dispatch(db, id, cloud)).toBe("absent");
  const line = /<tikR:RespuestaLinea>[\s\S]*<\/tikR:RespuestaLinea>/;
  const refused = duplicate.replace(">Alta<", ">Anulacion<");
  const reply = refused.replace(line, (own) => own + line.exec(accepted)![0].replace("2026-0001", "2026-0002"));
  expect(() => parseResponse(duplicate, [rows[1]!.data])).toThrow();
  send.mockResolvedValueOnce(reply);
  expect(await dispatch(db, id, cloud)).toBe("answered");
  const sent = send.mock.lastCall![0];
  expect(sent).toMatch(
    /<sf:RegistroAnulacion>[\s\S]*<sf:NumSerieFacturaAnulada>2026-0001<[\s\S]*<sf:SinRegistroPrevio>S<[\s\S]*<\/sf:RegistroAnulacion>/,
  );
  expect((await chain()).every((r) => r.answeredAt)).toBe(true);
  expect(await invoice("2026-0001")).toMatchObject({ status: "voided", verifactu: { status: "voided" } });
  expect((await invoice("2026-0001")).verifactu).not.toHaveProperty("correction.target");
  expect((await invoice("2026-0002")).verifactu).toMatchObject({ status: "accepted" });
  await expect(voidIt(1)).rejects.toMatchObject({ code: "verifactu_correction" });
});

it("does not retry a denied request under the same verification, even after the clock advances", async () => {
  const { id, cloud, issue, send, ready, enroll, chain } = await setup();
  await issue();
  send.mockResolvedValueOnce(fault.replace("Invalid header", "[4112]"));
  expect(await dispatch(db, id, cloud)).toBe("suspended");
  await ready();
  expect(await dispatch(db, id, cloud)).toBe("suspended");
  expect(send).toHaveBeenCalledOnce();
  await expect(issue()).rejects.toThrow("authorization");
  await enroll({ verificationId: newId() });
  send.mockResolvedValueOnce(consultation((await chain())[0]!.data));
  expect(await dispatch(db, id, cloud)).toBe("answered");
});

it("keeps the organization's work without a session during deletion grace, including long outages", async () => {
  const { id, cloud, issue, send, ready, chain, receipts, certificate } = await setup();
  await issue();
  // #36 revokes sessions at the start of grace. Retained work needs independent authority.
  await db.delete(session).where(eq(session.activeOrganizationId, id));
  const run = deliveryHandler(db, cloud);
  const [job] = await db.select().from(jobs).where(eq(jobs.organizationId, id));
  for (let n = 0; n < 14; n++) {
    send.mockRejectedValueOnce(new Error("network"));
    await expect(run(job!)).rejects.toBeInstanceOf(RetryLater);
    const [state] = await db.select().from(flow).where(eq(flow.organizationId, id));
    expect(state?.failures).toBe(n + 1);
    expect(state!.nextAt!.getTime() - Date.now()).toBeGreaterThan(Math.min(3600, 60 * 2 ** n) * 1000 - 5000);
    await ready();
  }
  cloud.certificate = async () => null;
  await expect(run(job!)).rejects.toBeInstanceOf(RetryLater);
  expect(send).toHaveBeenCalledTimes(14);
  expect((await receipts())[0]?.answeredAt).toBeNull();
  cloud.certificate = async () => certificate;
  send.mockResolvedValueOnce(consultation((await chain())[0]!.data));
  await run(job!);
  expect((await db.select().from(jobs).where(eq(jobs.organizationId, id)))[0]?.doneAt).toBeTruthy();
  expect((await receipts())[0]?.result?.status).toBe("Correcto");
});

it("only accepts identity changes matching the latest warning and leaves the issued invoice unchanged", async () => {
  const { id, cloud, scope, issue, send, chain, receipts, user } = await setup();
  await issue();
  const first = (await chain())[0]!.data;
  send.mockResolvedValueOnce(answer("AceptadoConErrores", "2001"));
  await dispatch(db, id, cloud);
  const before = await workspace(user);
  const command = {
    type: "correctVerifactu",
    id: first.id,
    revision: 0,
    changes: { recipient: { taxId: first.recipient.taxId, name: "Nombre fiscal" } },
  } as const;
  const actor = { ...scope, authority: cloud };
  await expect(applyCommands(db, actor, [{ ...command, changes: { issuerName: "Otro" } }])).rejects.toMatchObject({
    code: "verifactu_correction",
  });
  await expect(
    applyCommands(db, actor, [{ ...command, changes: { recipient: { taxId: "123", name: "Otro" } } }]),
  ).rejects.toMatchObject({ code: "verifactu_correction" });
  await applyCommands(db, actor, [command]);
  await expect(applyCommands(db, actor, [command])).rejects.toMatchObject({ code: "verifactu_stale" });
  expect((await chain())[1]!.data).toMatchObject({
    correction: "N",
    previous: { hash: first.hash },
    recipient: command.changes.recipient,
  });
  expect((await receipts())[0]?.result?.code).toBe("2001");
  const after = (await workspace(user)).salesDocuments[0]!;
  // The invoice names the recipient the AEAT now holds
  expect(after.issued).toEqual({
    ...before.salesDocuments[0]?.issued,
    client: { ...before.salesDocuments[0]?.issued?.client, ...command.changes.recipient },
  });
  expect(after.verifactu).toMatchObject({ revision: 1, status: "pending" });
});

it("resends the same invoice after a late record and refuses it for other errors", async () => {
  const { id, cloud, scope, issue, send, ready, chain, user } = await setup();
  const actor = { ...scope, authority: cloud };
  const resend = (revision: number) =>
    applyCommands(db, actor, [{ type: "correctVerifactu", id: first.id, revision, changes: { resend: true } }]);
  await issue();
  const first = (await chain())[0]!.data;
  send.mockResolvedValueOnce(answer("AceptadoConErrores", "2004"));
  await dispatch(db, id, cloud);
  const before = (await workspace(user)).salesDocuments[0]!;
  expect(before.verifactu).toMatchObject({ status: "warnings", correction: { target: "resend" } });
  await resend(0);
  const { generatedAt, ...second } = (await chain())[1]!.data;
  expect(second).toMatchObject({
    number: first.number,
    issuedOn: first.issuedOn,
    issuer: first.issuer,
    recipient: first.recipient,
    total: first.total,
    correction: "N",
    previous: { hash: first.hash },
  });
  expect(Date.parse(generatedAt)).toBeGreaterThanOrEqual(Date.parse(first.generatedAt));
  await ready();
  send.mockResolvedValueOnce(answer("AceptadoConErrores", "2005"));
  await dispatch(db, id, cloud);
  const after = (await workspace(user)).salesDocuments[0]!;
  expect(after.issued).toEqual(before.issued);
  expect(after.verifactu).toMatchObject({ revision: 1, status: "warnings", code: "2005" });
  expect(after.verifactu?.correction).toBeUndefined();
  await expect(resend(1)).rejects.toMatchObject({ code: "verifactu_correction" });
});

it("corrects a foreign client's VAT number and keeps its country", async () => {
  const { id, cloud, scope, issue, send, chain, user } = await setup();
  const german = client({ name: "Nordlicht GmbH", taxId: "DE123456789", country: "Alemania" });
  await applyCommands(db, scope, [{ type: "create", entity: "clients", data: german }]);
  await issue(document(german.id, { operationType: "intraEu", lines: [line({ vatRate: 0 })] }));
  const first = (await chain())[0]!.data;
  send.mockResolvedValueOnce(answer("Incorrecto", "1103"));
  await dispatch(db, id, cloud);
  const other = { country: "DE", type: "02" };
  expect((await workspace(user)).salesDocuments[0]?.verifactu?.correction).toEqual({
    target: "recipient",
    name: "Nordlicht GmbH",
    taxId: "DE123456789",
    other,
  });
  const correct = (taxId: string) =>
    applyCommands(db, { ...scope, authority: cloud }, [
      {
        type: "correctVerifactu",
        id: first.id,
        revision: 0,
        changes: { recipient: { name: "Nordlicht GmbH", taxId } },
      },
    ]);
  await expect(correct("123456789")).rejects.toMatchObject({ code: "verifactu_correction" });
  await correct("987 654 321");
  expect((await chain())[1]!.data).toMatchObject({
    correction: "X",
    recipient: { name: "Nordlicht GmbH", taxId: "DE987654321", other },
  });
  expect((await workspace(user)).salesDocuments[0]?.issued?.client?.taxId).toBe("DE987654321");
});

it("checks sender credentials and caches pairs per organization, refreshing misses after a day", async () => {
  const a = await setup(),
    b = await setup();
  const pairs = [
    { name: "Norte & Sur", taxId: "B12345674" },
    { name: "Norte", taxId: "50123456Q" },
  ];
  const census = vi.fn(async (xml: string) =>
    xml.replaceAll("VNifV2Ent", "VNifV2Sal").replaceAll("</Nombre>", "</Nombre><Resultado>No identificado</Resultado>"),
  );
  a.credential.census = census;
  b.credential.census = census;
  a.credential.validUntil = new Date(0);
  await expect(checkCensus(db, a.id, a.cloud, pairs)).rejects.toThrow("authorization");
  expect(census).not.toHaveBeenCalled();
  a.credential.validUntil = period.validUntil;
  expect(await checkCensus(db, a.id, a.self, pairs)).toEqual(["unknown", "unknown"]);
  expect(census.mock.calls[0]![0]).toContain("Norte &amp; Sur");
  await checkCensus(db, a.id, a.self, pairs);
  expect(census).toHaveBeenCalledOnce();
  await checkCensus(db, b.id, b.self, pairs);
  await checkCensus(db, a.id, a.self, [{ ...pairs[0]!, name: "Norte SL" }]);
  expect(census).toHaveBeenCalledTimes(3);
  await db
    .update(censusCheck)
    .set({ checkedAt: new Date(0) })
    .where(eq(censusCheck.organizationId, a.id));
  await checkCensus(db, a.id, a.self, pairs);
  expect(census).toHaveBeenCalledTimes(4);
  a.credential.validUntil = new Date(0);
  await expect(checkCensus(db, a.id, a.self, pairs)).rejects.toThrow("authorization");
});

it("marks the outage backlog without flagging later invoices or replaying confirmed lines", async () => {
  const { id, cloud, issue, send, ready, chain, receipts } = await setup();
  await issue();
  await issue();
  send.mockRejectedValueOnce(new Error("network"));
  await dispatch(db, id, cloud);
  await issue();
  await ready();
  send.mockResolvedValueOnce(consultation((await chain())[0]!.data)).mockResolvedValueOnce(consultation());
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect(await dispatch(db, id, cloud)).toBe("absent");
  send.mockResolvedValueOnce(accepted.replace("2026-0001", "2026-0002"));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect(send.mock.calls[3]![0]).not.toContain("2026-0003");
  await issue();
  await ready();
  send.mockResolvedValueOnce(accepted.replace("2026-0001", "2026-0003"));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect(send.mock.calls[4]![0]).toContain("<sf:Incidencia>S");
  expect(send.mock.calls[4]![0]).not.toContain("2026-0004");
  await ready();
  send.mockResolvedValueOnce(accepted.replace("2026-0001", "2026-0004"));
  expect(await dispatch(db, id, cloud)).toBe("answered");
  expect(send.mock.calls[5]![0]).not.toContain("<sf:Incidencia>");
  expect((await receipts()).every((r) => r.answeredAt)).toBe(true);
});

it("blocks issuer changes outside an issuer rejection and never changes the chain's tax ID", async () => {
  const { id, cloud, scope, issue, send, chain, user, buyer } = await setup();
  await issue();
  await expect(applyCommands(db, scope, [{ type: "issue", data: document(buyer.id) }])).rejects.toThrow(
    "authorization",
  );
  send.mockResolvedValueOnce(
    answer("Incorrecto", "1109", "<tikR:DescripcionErrorRegistro>NIF del emisor</tikR:DescripcionErrorRegistro>"),
  );
  await dispatch(db, id, cloud);
  const original = (await chain())[0]!;
  expect((await workspace(user)).salesDocuments[0]?.verifactu?.correction?.target).toBe("issuer");
  await applyCommands(db, { ...scope, authority: cloud }, [
    { type: "correctVerifactu", id: original.invoiceId, revision: 0, changes: { issuerName: "Nombre fiscal" } },
  ]);
  expect((await chain())[1]!.data).toMatchObject({
    issuer: { taxId: sellerId, name: "Nombre fiscal" },
    recipient: original.data.recipient,
    correction: "X",
  });
});

it("checks the census before activation and rechecks the certificate on cache hits", async () => {
  const { cloud, id, credential, buyer } = await setup({ active: false });
  const census = vi.fn(async (xml: string) =>
    xml.replaceAll("VNifV2Ent", "VNifV2Sal").replace("</Nombre>", "</Nombre><Resultado>Identificado</Resultado>"),
  );
  credential.census = census;
  expect(await checkCensus(db, id, cloud, [buyer])).toEqual(["identified"]);
  credential.holder = "89890001K";
  await expect(checkCensus(db, id, cloud, [buyer])).rejects.toThrow("authorization");
  expect(census).toHaveBeenCalledOnce();
});

it.each(["cloud", "self"] as const)(
  "pauses issuance and pending deliveries until the certificate is renewed (%s)",
  async (deployment) => {
    const a = await setup();
    const authority = a[deployment];
    await a.issue(undefined, authority);
    const original = (await a.chain())[0]!.data;
    a.credential.validUntil = new Date(0);
    await expect(a.issue(undefined, authority)).rejects.toThrow("authorization");
    expect(await dispatch(db, a.id, authority)).toBe("suspended");
    authority.certificate = async () => null;
    expect(await dispatch(db, a.id, authority)).toBe("suspended");
    expect(a.send).not.toHaveBeenCalled();
    const renewed = vi.fn<Credential["send"]>().mockResolvedValue(accepted);
    authority.certificate = async () => ({
      organizationId: a.id,
      credential: { ...a.credential, ...period, send: renewed },
      fingerprint: "renewed",
    });
    expect(await dispatch(db, a.id, authority)).toBe("answered");
    expect(a.send).not.toHaveBeenCalled();
    expect(renewed).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(original.hash));
    expect(await a.chain()).toMatchObject([{ data: original, result: { status: "Correcto" } }]);
  },
);

it("suspends an activated business on an AEAT denial until its certificate is replaced", async () => {
  const { status, changeActivation, issuance } = await import("./activation");
  const a = await setup({ active: false });
  const authority = a.cloud;
  authority.declaration = async () => null;
  const state = () => status(db, a.id, authority);
  const change = async (action: "activate" | "exit") => {
    const { issuer, region, organizationId, revision } = await state();
    await applyCommands(
      db,
      {
        ...a.scope,
        activationChange: (tx) =>
          changeActivation(tx, authority, { issuer, region, organizationId, revision, action }, "owner"),
      },
      [],
    );
  };
  expect(await state()).toMatchObject({ state: "inactive", reason: "declaration" });
  await expect(change("activate")).rejects.toThrow("authorization");
  authority.declaration = async () => a.declaration;
  authority.certificate = async () => null;
  expect(await state()).toMatchObject({ reason: "certificate" });
  await expect(change("activate")).rejects.toThrow("authorization");
  authority.certificate = async () => a.certificate;
  // Installing the certificate alone never starts submissions
  expect(await state()).toMatchObject({ state: "inactive", reason: "activation" });
  await change("activate");
  expect(await state()).toMatchObject({ state: "active", reason: null });
  await applyCommands(db, { ...a.scope, authority }, [{ type: "issue", data: document(a.buyer.id) }]);
  await expect(change("exit")).rejects.toMatchObject({ code: "verifactu_pending" });
  a.send.mockResolvedValueOnce(fault.replace("Invalid header", "[4112]"));
  expect(await dispatch(db, a.id, authority)).toBe("suspended");
  expect(await state()).toMatchObject({ state: "suspended", reason: "rejected" });
  expect(await issuance(db, a.id, authority)).toEqual({ allowed: false, verifactu: false, reason: "rejected" });
  await expect(change("activate")).rejects.toThrow("authorization");
  await a.ready();
  expect(await dispatch(db, a.id, authority)).toBe("suspended");
  expect(a.send).toHaveBeenCalledOnce();
  a.certificate.fingerprint = "renewed";
  expect((await state()).state).toBe("active");
  a.send.mockResolvedValueOnce(consultation((await a.chain())[0]!.data));
  expect(await dispatch(db, a.id, authority)).toBe("answered");
  expect(a.send.mock.calls[1]![0]).toContain("ConsultaFactuSistemaFacturacion");
  // A business that activated with one NIF can't go on with another
  const businessProfile = { ...ISSUER_PROFILE, taxId: "12345678Z" };
  await applyCommands(db, a.scope, [{ type: "saveSettings", section: "businessProfile", data: businessProfile }]);
  expect(await state()).toMatchObject({ state: "suspended", reason: "issuer" });
});

it("keeps the exit date and incident in a single voluntary submission header", async () => {
  const a = await setup();
  await a.issue();
  const xml = submission([(await a.chain())[0]!.data], true, "31-12-2028");
  expect(xml).toContain(
    "<sf:RemisionVoluntaria><sf:FechaFinVeriFactu>31-12-2028</sf:FechaFinVeriFactu><sf:Incidencia>S</sf:Incidencia></sf:RemisionVoluntaria>",
  );
});

it("enforces the session, origin, tenant and saved identity on local activation and trial exit", async () => {
  const { createApp } = await import("../app");
  const { createAuth } = await import("../auth");
  const { signUp, createOrganization, storage, env, accountMailer } = await import("../test/harness");
  const { send, ISSUER_PROFILE } = await import("../test/sync");
  const a = await setup({ active: false });
  const authority = a.self;
  const app = createApp({ db, env, authority, auth: createAuth(db, env, accountMailer), storage, mailer: null });
  const user = await signUp("Test", app);
  const org = await createOrganization(user, "Local");
  a.certificate.organizationId = org.id;
  await send(user, [{ type: "saveSettings", section: "businessProfile", data: ISSUER_PROFILE }]);
  const url = "/v1/verifactu/activation";
  const post = (body: unknown, origin = env.WEB_ORIGIN) =>
    user.request(url, { method: "POST", headers: { origin }, body });
  const read = async () =>
    (await (await user.request(url)).json()) as import("@cuentalibre/contracts").ActivationStatus;
  const { issuer, region, organizationId, revision } = await read();
  const body = { issuer, region, organizationId, revision, action: "activate" };
  expect((await post(body, "https://wrong.example")).status).toBe(403);
  expect((await post({ ...body, organizationId: a.id })).status).toBe(403);
  expect((await post({ ...body, verified: true })).status).toBe(400);
  expect((await post(body)).status).toBe(200);
  expect((await read()).state).toBe("active");
  expect((await post(body)).status).toBe(403);
  const exit = { ...body, action: "exit", revision: (await read()).revision };
  expect((await post(exit)).status).toBe(200);
  expect((await read()).state).toBe("inactive");
  expect((await post({ ...body, revision: (await read()).revision })).status).toBe(200);
  await send(user, [
    { type: "saveSettings", section: "businessProfile", data: { ...ISSUER_PROFILE, lastName: "Otro" } },
  ]);
  expect((await read()).state).toBe("suspended");
  expect(await (await user.request("/v1/verifactu/issuance")).json()).toEqual({
    allowed: false,
    verifactu: false,
    reason: "activation",
  });
});

it("checks issuer identity with production VNifV2 only and refuses unidentified issuers", async () => {
  const { verifyIssuer } = await import("./census");
  const { cloud, id, credential } = await setup();
  const seller = { taxId: sellerId, name: "Martín Sanz Lucía" };
  const census = vi.fn(async (xml: string) =>
    xml.replaceAll("VNifV2Ent", "VNifV2Sal").replace("</Nombre>", "</Nombre><Resultado>No identificado</Resultado>"),
  );
  credential.census = census;
  await verifyIssuer(db, id, cloud, seller);
  expect(census).not.toHaveBeenCalled();
  cloud.environment = "production";
  credential.environment = "production";
  await expect(verifyIssuer(db, id, cloud, seller)).rejects.toMatchObject({ code: "issuer_unidentified" });
  expect(census).toHaveBeenCalledOnce();
  census.mockRejectedValueOnce(new AuthorityError());
  await expect(verifyIssuer(db, id, cloud, seller)).rejects.toMatchObject({ code: "certificate_rejected" });
});

it("only applies the scheduled exit after a real submission carries the year-end date", async () => {
  const { status, changeActivation, issuance } = await import("./activation");
  const a = await setup({ active: false });
  const authority = a.self;
  const state = () => status(db, a.id, authority);
  const change = async (action: "activate" | "exit") => {
    const { issuer, region, organizationId, revision } = await state();
    await applyCommands(
      db,
      {
        ...a.scope,
        activationChange: (tx) =>
          changeActivation(tx, authority, { issuer, region, organizationId, revision, action }, a.id),
      },
      [],
    );
  };
  await change("activate");
  await applyCommands(db, { ...a.scope, authority }, [{ type: "issue", data: document(a.buyer.id) }]);
  try {
    vi.setSystemTime(new Date("2028-12-30T12:00Z"));
    await change("exit");
    expect(await state()).toMatchObject({ state: "scheduled", notified: false, exit: "2028-12-31" });
    expect(a.send).not.toHaveBeenCalled();
    expect(await dispatch(db, a.id, authority)).toBe("answered");
    expect(a.send.mock.calls[0]?.[0]).toContain("<sf:FechaFinVeriFactu>31-12-2028</sf:FechaFinVeriFactu>");
    expect((await state()).notified).toBe(true);
    vi.setSystemTime(new Date("2028-12-31T23:00Z"));
    expect((await issuance(db, a.id, authority)).allowed).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it("flags records sent past the AEAT's margin behind a crashed batch or a suspension, but not recent ones", async () => {
  const a = await setup();
  const now = Date.now();
  const at = (seconds: number) => vi.setSystemTime(new Date(now + seconds * 1000));
  const sent = (call: number) => a.send.mock.calls[call]![0];
  try {
    vi.useFakeTimers({ toFake: ["Date"], now });
    await a.issue();
    // The API dies with the batch claimed: its records stay uncertain and the reply never arrives
    a.send.mockImplementationOnce(() => new Promise(() => {}));
    void dispatch(db, a.id, a.cloud);
    await vi.waitFor(() => expect(a.send).toHaveBeenCalledOnce());
    at(10);
    await a.issue();
    at(300);
    await a.issue();
    a.send.mockResolvedValueOnce(consultation());
    expect(await dispatch(db, a.id, a.cloud)).toBe("absent");
    expect(await dispatch(db, a.id, a.cloud)).toBe("answered");
    expect(sent(2)).toContain("<sf:Incidencia>S");
    await a.ready();
    a.send.mockResolvedValueOnce(accepted.replace("2026-0001", "2026-0002"));
    expect(await dispatch(db, a.id, a.cloud)).toBe("answered");
    expect(sent(3)).toContain("<sf:Incidencia>S");
    expect(sent(3)).not.toContain("2026-0003");
    await a.ready();
    a.send.mockResolvedValueOnce(accepted.replace("2026-0001", "2026-0003"));
    expect(await dispatch(db, a.id, a.cloud)).toBe("answered");
    expect(sent(4)).not.toContain("<sf:Incidencia>");

    await a.issue();
    await a.ready();
    await a.suspend();
    expect(await dispatch(db, a.id, a.cloud)).toBe("suspended");
    await a.restore();
    at(600);
    a.send.mockResolvedValueOnce(accepted.replace("2026-0001", "2026-0004"));
    expect(await dispatch(db, a.id, a.cloud)).toBe("answered");
    expect(sent(5)).toContain("<sf:Incidencia>S");
  } finally {
    vi.useRealTimers();
  }
});

it("resumes pending deliveries as soon as the business reactivates", async () => {
  const { status, changeActivation } = await import("./activation");
  const a = await setup({ active: false });
  const authority = a.cloud;
  const activate = async () => {
    const { issuer, region, organizationId, revision } = await status(db, a.id, authority);
    const input = { issuer, region, organizationId, revision, action: "activate" as const };
    await applyCommands(
      db,
      { ...a.scope, activationChange: (tx) => changeActivation(tx, authority, input, "owner") },
      [],
    );
  };
  const job = async () => (await db.select().from(jobs).where(eq(jobs.organizationId, a.id)))[0]!;
  const pause = async () => (await workspace(a.user)).salesDocuments[0]?.verifactu?.pause;
  await activate();
  await applyCommands(db, { ...a.scope, authority }, [{ type: "issue", data: document(a.buyer.id) }]);
  const profile = (lastName: string) =>
    applyCommands(db, a.scope, [
      { type: "saveSettings", section: "businessProfile", data: { ...ISSUER_PROFILE, lastName } },
    ]);
  await profile("Otro");
  const run = deliveryHandler(db, authority);
  const retry = await run(await job()).catch((error: unknown) => error);
  expect(retry).toBeInstanceOf(RetryLater);
  await db
    .update(jobs)
    .set({ runAfter: (retry as RetryLater).at })
    .where(eq(jobs.organizationId, a.id));
  expect((await job()).runAfter.getTime()).toBeGreaterThan(Date.now() + 200_000);
  expect(await pause()).toBe("authorization");
  await activate();
  expect((await job()).runAfter.getTime()).toBeLessThanOrEqual(Date.now());
  expect(await pause()).toBeUndefined();
  await run(await job());
  expect(a.send).toHaveBeenCalledOnce();
});

it("uses the assigned number, server identities and VAT frozen from the stored precision", async () => {
  const { id, user, buyer, issue, chain } = await setup();
  // At six decimals the stored unit price becomes 1.005 and rounds to 101 cents.
  const data = document(buyer.id, { lines: [line({ unitPrice: 1.0049999 })] });
  await issue(data);
  const [invoice] = (await workspace(user)).salesDocuments;
  const { totals, issuedAt } = invoice!.issued!;
  expect(totals.base).toBe(101);
  const [record] = await chain();
  expect(Math.floor(Date.parse(record!.data.generatedAt) / 1000)).toBe(Math.floor(Date.parse(issuedAt!) / 1000));
  expect(record!.data).toMatchObject({
    id: data.id,
    number: "2026-0001",
    issuer: { name: "Martín Sanz Lucía", taxId: sellerId },
    recipient: { name: buyer.name, taxId: buyer.taxId },
    installation: id,
    multiple: true,
    deployment: "cloud",
    environment: "test",
    producer,
    invoiceType: "F1",
    breakdown: totals.vatBreakdown,
    totalTax: totals.vat,
    total: 122,
  });
});

it("records the rental of business premises under its own regime key", async () => {
  const { buyer, issue, chain } = await setup();
  await issue(document(buyer.id, { rental: true, rentalLocation: "spain", cadastralRef: "9872023VH5797S0001WX" }));
  const [record] = await chain();
  const xml = submission([record!.data]);
  expect(xml).toContain("<sf:ClaveRegimen>11</sf:ClaveRegimen>");
  expect(xml).toContain("<sf:TipoImpositivo>21.00</sf:TipoImpositivo>");
});

it("leaves drafts and imports alone and rolls back a failed registration without a gap", async () => {
  const { user, buyer, scope, cloud, declaration, issue, chain } = await setup();
  const draft = document(buyer.id);
  await applyCommands(db, { ...scope, authority: cloud }, [
    { type: "create", entity: "salesDocuments", data: draft },
    { type: "issue", data: document(buyer.id, { cashBasis: true }), number: "2026-0005" },
  ]);
  const before = await workspace(user);
  await expect(issue({ ...draft, rental: true, rentalLocation: "abroad" })).rejects.toMatchObject({
    code: "invalid_document",
    message: expect.stringContaining("rental"),
  });
  cloud.declaration = async () => {
    throw new Error("record write failed");
  };
  await expect(issue(draft)).rejects.toThrow("record write failed");
  expect(await workspace(user)).toEqual(before);
  expect(await chain()).toHaveLength(0);
  cloud.declaration = async () => declaration;
  await issue(draft);
  expect((await chain()).map((r) => r.data.number)).toEqual(["2026-0006"]);
});
