import { DEFAULT_ORGANIZATION_SETTINGS, type Contact, type SalesDocument } from "@cuentalibre/contracts";
import { describe, expect, it } from "vitest";
import { viesRegister, type Client } from "./test/harness";
import { viesService } from "./vies";
import { client, document, errorCode, issuer, line, send, workspace } from "./test/sync";

let sequence = 100000000;
/** A French VAT number nobody else in these tests uses. */
const frenchNumber = () => `FR${++sequence}00`;

const requestsFor = (vatNumber: string) =>
  viesRegister.requests.filter((r) => `${r.countryCode}${r.vatNumber}` === vatNumber);

async function check(user: Client, body: { taxId: string; country: string }) {
  return user.request("/v1/vies-checks", { method: "POST", body });
}

/** A seller with a French client, and the client's VAT number. */
async function sellerToFrance(registered: boolean) {
  const ana = await issuer();
  const vatNumber = frenchNumber();
  if (registered) viesRegister.numbers.set(vatNumber, { name: "ATELIER LUMIÈRE SARL" });
  const lumiere = client({ name: "Atelier Lumière", taxId: vatNumber, country: "Francia", vies: true });
  expect((await send(ana, [{ type: "create", entity: "clients", data: lumiere }])).status).toBe(200);
  return Object.assign(ana, { lumiere, vatNumber });
}

const intraEu = (clientId: string, fields: Partial<SalesDocument> = {}) =>
  document(clientId, { operationType: "intraEu", lines: [line({ vatRate: 0 })], ...fields });

const issue = (user: Client, data: SalesDocument, number?: string) =>
  send(user, [{ type: "issue", data, ...(number && { number }) }]);

async function clientOf(user: Client, id: string) {
  return (await workspace(user)).clients.find((c) => c.id === id) as Contact;
}

describe("VAT number checks", () => {
  it("answers what VIES says, with the organization as the requester", async () => {
    const ana = await issuer();
    const vatNumber = frenchNumber();
    viesRegister.numbers.set(vatNumber, { name: "ATELIER LUMIÈRE SARL", address: "12 RUE DES ARTS\n75001 PARIS" });

    const response = await check(ana, { taxId: vatNumber.slice(2), country: "Francia" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      vatNumber,
      checkedAt: expect.any(String),
      valid: true,
      name: "ATELIER LUMIÈRE SARL",
      address: "12 RUE DES ARTS, 75001 PARIS",
      consultationNumber: "WAPIAAAAtest",
    });
    expect(requestsFor(vatNumber)).toEqual([
      {
        countryCode: "FR",
        vatNumber: vatNumber.slice(2),
        requesterMemberStateCode: "ES",
        requesterNumber: "50123456Q",
      },
    ]);
  });

  it("says when a number isn't registered", async () => {
    const ana = await issuer();
    const response = await check(ana, { taxId: frenchNumber(), country: "Francia" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ valid: false });
  });

  it("only checks numbers of other member states", async () => {
    const ana = await issuer();
    for (const country of ["España", "Estados Unidos"]) {
      const response = await check(ana, { taxId: "B12345674", country });
      expect(response.status).toBe(400);
      expect(await errorCode(response)).toBe("not_eu_vat_number");
    }
  });

  it("answers 503 when VIES doesn't", async () => {
    const ana = await issuer();
    viesRegister.down = true;
    try {
      const response = await check(ana, { taxId: frenchNumber(), country: "Francia" });
      expect(response.status).toBe(503);
      expect(await errorCode(response)).toBe("vies_unavailable");
    } finally {
      viesRegister.down = false;
    }
  });

  it("drops a contact's check once its tax ID changes", async () => {
    const { lumiere, vatNumber, ...ana } = await sellerToFrance(true);
    const viesCheck = { vatNumber, checkedAt: "2026-10-02T09:00:00.000Z", valid: true };
    await send(ana, [{ type: "update", entity: "clients", id: lumiere.id, changes: { viesCheck } }]);
    expect((await clientOf(ana, lumiere.id)).viesCheck).toEqual(viesCheck);

    await send(ana, [{ type: "update", entity: "clients", id: lumiere.id, changes: { taxId: frenchNumber() } }]);
    expect((await clientOf(ana, lumiere.id)).viesCheck).toBeUndefined();
  });
});

describe("issuing intra-EU invoices", () => {
  it("checks the client first and stores the answer", async () => {
    const ana = await sellerToFrance(true);
    expect((await issue(ana, intraEu(ana.lumiere.id))).status).toBe(200);
    expect(await clientOf(ana, ana.lumiere.id)).toMatchObject({
      vies: true,
      viesCheck: { vatNumber: ana.vatNumber, valid: true, consultationNumber: "WAPIAAAAtest" },
    });
  });

  it("asks VIES itself rather than trust a check the caller stored", async () => {
    const ana = await sellerToFrance(true);
    const viesCheck = { vatNumber: ana.vatNumber, checkedAt: new Date().toISOString(), valid: true };
    await send(ana, [{ type: "update", entity: "clients", id: ana.lumiere.id, changes: { viesCheck } }]);
    viesRegister.numbers.delete(ana.vatNumber);

    const response = await issue(ana, intraEu(ana.lumiere.id));
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("vies_invalid");
    expect(await clientOf(ana, ana.lumiere.id)).toMatchObject({ viesCheck: { valid: false } });
    expect((await clientOf(ana, ana.lumiere.id)).vies).toBeUndefined();
  });

  it("checks the number the batch leaves the client with", async () => {
    const ana = await sellerToFrance(true);
    const unregistered = frenchNumber();
    const newcomer = client({ name: "Nouveau", taxId: unregistered, country: "Francia" });
    const viesCheck = { vatNumber: unregistered, checkedAt: new Date().toISOString(), valid: true };
    const changed = await send(ana, [
      { type: "update", entity: "clients", id: ana.lumiere.id, changes: { taxId: unregistered, viesCheck } },
      { type: "issue", data: intraEu(ana.lumiere.id) },
    ]);
    expect(await errorCode(changed)).toBe("vies_invalid");
    const created = await send(ana, [
      { type: "create", entity: "clients", data: { ...newcomer, viesCheck } },
      { type: "issue", data: intraEu(newcomer.id) },
    ]);
    expect(await errorCode(created)).toBe("vies_invalid");
    expect(requestsFor(unregistered)).toHaveLength(2);
  });

  it("checks when the batch turns the setting on before issuing", async () => {
    const ana = await sellerToFrance(false);
    const settings = DEFAULT_ORGANIZATION_SETTINGS.invoiceSettings;
    await send(ana, [{ type: "saveSettings", section: "invoiceSettings", data: { ...settings, validateVies: false } }]);
    const response = await send(ana, [
      { type: "saveSettings", section: "invoiceSettings", data: settings },
      { type: "issue", data: intraEu(ana.lumiere.id) },
    ]);
    expect(await errorCode(response)).toBe("vies_invalid");

    // Settings that aren't an object are still the transaction's to refuse
    const broken = await send(ana, [
      { type: "saveSettings", section: "invoiceSettings", data: null },
      { type: "issue", data: intraEu(ana.lumiere.id) },
    ]);
    expect(await errorCode(broken)).toBe("invalid_settings");
  });

  it("takes invoice settings saved without validateVies as on", async () => {
    const ana = await sellerToFrance(false);
    const { validateVies: _, ...older } = DEFAULT_ORGANIZATION_SETTINGS.invoiceSettings;
    const response = await send(ana, [
      { type: "saveSettings", section: "invoiceSettings", data: { ...older } },
      { type: "issue", data: intraEu(ana.lumiere.id) },
    ]);
    expect(await errorCode(response)).toBe("vies_invalid");
    const saved = await send(ana, [{ type: "saveSettings", section: "invoiceSettings", data: older }]);
    expect(saved.status).toBe(200);
  });

  it("refuses an intra-EU invoice to a client VIES can't check", async () => {
    const ana = await issuer();
    const swiss = client({ name: "Zürich AG", taxId: "CHE123456789", country: "Suiza" });
    const response = await send(ana, [
      { type: "create", entity: "clients", data: swiss },
      { type: "issue", data: intraEu(swiss.id) },
    ]);
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain("VAT number of another EU member state");
  });

  it("keeps a check older than the invoice's quarter from deciding", async () => {
    const ana = await sellerToFrance(true);
    const viesCheck = { vatNumber: ana.vatNumber, checkedAt: "2026-09-30T09:00:00.000Z", valid: true };
    await send(ana, [{ type: "update", entity: "clients", id: ana.lumiere.id, changes: { viesCheck } }]);
    viesRegister.numbers.delete(ana.vatNumber);

    const response = await issue(ana, intraEu(ana.lumiere.id));
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("vies_invalid");
    expect(await clientOf(ana, ana.lumiere.id)).toMatchObject({ viesCheck: { valid: false } });
    expect((await clientOf(ana, ana.lumiere.id)).vies).toBeUndefined();
  });

  it("refuses a number VIES says isn't registered, but not with Spanish VAT", async () => {
    const ana = await sellerToFrance(false);
    const refused = await issue(ana, intraEu(ana.lumiere.id));
    expect(refused.status).toBe(409);
    expect(await errorCode(refused)).toBe("vies_invalid");
    expect((await workspace(ana)).salesDocuments).toEqual([]);

    expect((await issue(ana, document(ana.lumiere.id))).status).toBe(200);
  });

  it("issues with the last known result while VIES is down", async () => {
    const ana = await sellerToFrance(false);
    viesRegister.down = true;
    try {
      expect((await issue(ana, intraEu(ana.lumiere.id))).status).toBe(200);
    } finally {
      viesRegister.down = false;
    }
    expect((await clientOf(ana, ana.lumiere.id)).viesCheck).toBeUndefined();
  });

  it("keeps an old negative result while VIES is down", async () => {
    const ana = await sellerToFrance(false);
    const viesCheck = { vatNumber: ana.vatNumber, checkedAt: "2026-09-30T09:00:00.000Z", valid: false };
    await send(ana, [{ type: "update", entity: "clients", id: ana.lumiere.id, changes: { viesCheck } }]);
    viesRegister.down = true;
    try {
      expect(await errorCode(await issue(ana, intraEu(ana.lumiere.id)))).toBe("vies_invalid");
    } finally {
      viesRegister.down = false;
    }
  });

  it("doesn't take a number VIES didn't answer about as changed", async () => {
    const ana = await sellerToFrance(true);
    const other = frenchNumber();
    viesRegister.unavailable.add(other);
    const response = await send(ana, [
      { type: "issue", data: intraEu(ana.lumiere.id) },
      { type: "update", entity: "clients", id: ana.lumiere.id, changes: { taxId: other } },
      { type: "issue", data: intraEu(ana.lumiere.id, { issuedOn: "2026-10-06" }) },
    ]);
    expect(response.status).toBe(200);
  });

  it("refuses an invoice whose client changed after VIES answered, whatever else VIES missed", async () => {
    const ana = await sellerToFrance(true);
    const unanswered = frenchNumber();
    viesRegister.unavailable.add(unanswered);
    // Another request changes the client's number while VIES is asked about the first invoice
    viesRegister.whileAsked = async () => {
      viesRegister.whileAsked = undefined;
      await send(ana, [{ type: "update", entity: "clients", id: ana.lumiere.id, changes: { taxId: frenchNumber() } }]);
    };
    const response = await send(ana, [
      { type: "issue", data: intraEu(ana.lumiere.id) },
      { type: "update", entity: "clients", id: ana.lumiere.id, changes: { taxId: unanswered } },
      { type: "issue", data: intraEu(ana.lumiere.id, { issuedOn: "2026-10-06" }) },
    ]);
    expect(await errorCode(response)).toBe("vies_stale");
  });

  it("issues a stored draft as it is once VIES answers", async () => {
    const ana = await sellerToFrance(true);
    const draft = intraEu(ana.lumiere.id);
    await send(ana, [{ type: "create", entity: "salesDocuments", data: { ...draft, kind: "draft" } }]);
    const repriced = [line({ vatRate: 0, unitPrice: 2000 })];
    viesRegister.whileAsked = async () => {
      viesRegister.whileAsked = undefined;
      await send(ana, [{ type: "update", entity: "salesDocuments", id: draft.id, changes: { lines: repriced } }]);
    };
    const response = await ana.request(`/v1/sales-documents/${draft.id}/issue`, { method: "POST" });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ lines: [{ unitPrice: 2000 }] });
  });

  it("doesn't check with the setting off, nor imported invoices", async () => {
    const ana = await sellerToFrance(false);
    expect((await issue(ana, intraEu(ana.lumiere.id), "F-2025-0007")).status).toBe(200);
    expect(requestsFor(ana.vatNumber)).toEqual([]);

    const settings = { ...DEFAULT_ORGANIZATION_SETTINGS.invoiceSettings, validateVies: false };
    await send(ana, [{ type: "saveSettings", section: "invoiceSettings", data: settings }]);
    expect((await issue(ana, intraEu(ana.lumiere.id, { issuedOn: "2026-10-06" }))).status).toBe(200);
    expect(requestsFor(ana.vatNumber)).toEqual([]);
  });

  it("checks invoices issued through the public API too", async () => {
    const ana = await sellerToFrance(false);
    const { id: _, ...invoice } = intraEu(ana.lumiere.id);
    const response = await ana.request("/v1/invoices", { method: "POST", body: invoice });
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("vies_invalid");
  });
});

describe("VIES's REST service", () => {
  it("takes a number VIES finds malformed as not registered, not as VIES down", async () => {
    const malformed = async () =>
      Response.json({ actionSucceed: false, errorWrappers: [{ error: "VOW-ERR-2600" }] }, { status: 400 });
    const answer = await viesService(malformed).check({ countryCode: "IE", number: "AB+*" }, null);
    expect(answer).toMatchObject({ status: "checked", check: { vatNumber: "IEAB+*", valid: false } });
  });
});
