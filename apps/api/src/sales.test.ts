import { DEFAULT_ORGANIZATION_SETTINGS, type SalesDocument } from "@cuentalibre/contracts";
import { assessmentAt, cents, claimRevision, lateInterest, newId, type Cents } from "@cuentalibre/core";
import { describe, expect, it, vi } from "vitest";
import type { Client } from "./test/harness";
import {
  changes,
  client,
  document,
  errorCode,
  issuer,
  ISSUER_PROFILE,
  line,
  member,
  send,
  workspace,
} from "./test/sync";

/** A member with one client, ready to invoice. */
async function seller() {
  const ana = await issuer();
  const norte = client({ address: "Calle Mayor 1", city: "Bilbao" });
  expect((await send(ana, [{ type: "create", entity: "clients", data: norte }])).status).toBe(200);
  return Object.assign(ana, { norte });
}

async function issue(user: Client, data: SalesDocument, number?: string) {
  return send(user, [{ type: "issue", data, ...(number && { number }) }]);
}

async function issued(user: Client, data: SalesDocument) {
  const response = await issue(user, data);
  expect(response.status).toBe(200);
  const { changes } = (await response.json()) as { changes: { data: SalesDocument }[] };
  return changes[0]!.data;
}

async function salesDocuments(user: Client) {
  return (await workspace(user)).salesDocuments;
}

describe("sales documents", () => {
  it("stores note snapshots independently from the client's future defaults", async () => {
    const user = await seller();
    const noteBlocks = [
      { id: "a", title: "Terms", text: "First", fromClient: true as const },
      { id: "b", title: "Payment", text: "Second" },
    ];
    const invoice = document(user.norte.id, { noteBlocks, publicNotes: "Free text" });
    await issued(user, invoice);
    expect(
      (await send(user, [{ type: "update", entity: "clients", id: user.norte.id, changes: { defaultNoteIds: ["b"] } }]))
        .status,
    ).toBe(200);
    expect(await salesDocuments(user)).toMatchObject([{ noteBlocks, publicNotes: "Free text" }]);
  });

  it("freezes the client default or the transaction override and never infers it for imports", async () => {
    const user = await seller();
    const id = user.norte.id;
    const first = document(id);
    const personal = document(id, { clientType: "consumer" });
    const unknown = document(id, { clientType: "unspecified" });
    const imported = document(id);
    const response = await send(user, [
      { type: "update", entity: "clients", id, changes: { clientType: "business" } },
      { type: "issue", data: first },
      { type: "issue", data: personal },
      { type: "issue", data: unknown },
      { type: "issue", data: imported, number: "2026-0999" },
      { type: "update", entity: "clients", id, changes: { clientType: "publicAdministration" } },
    ]);
    expect(response.status).toBe(200);
    const docs = await salesDocuments(user);
    expect(docs).toHaveLength(4);
    const types = new Map(docs.map((doc) => [doc.id, doc.clientType]));
    expect(types.get(first.id)).toBe("business");
    expect(types.get(personal.id)).toBe("consumer");
    expect(types.get(unknown.id)).toBe("unspecified");
    expect(types.get(imported.id)).toBeUndefined();
    const update = await send(user, [
      { type: "update", entity: "salesDocuments", id: first.id, changes: { clientType: "publicAdministration" } },
    ]);
    expect(update.status).toBe(400);
  });

  it("creates, updates and deletes drafts, quotes and delivery notes", async () => {
    const ana = await seller();
    const quote = document(ana.norte.id, { kind: "quote", number: "P-2026-0001", status: "created" });
    expect((await send(ana, [{ type: "create", entity: "salesDocuments", data: quote }])).status).toBe(200);
    expect(await salesDocuments(ana)).toEqual([quote]);

    const lines = [line({ concept: "Logo", unitPrice: 300.125, quantity: 2, discount: 0.075 }), line()];
    const updated = await send(ana, [
      { type: "update", entity: "salesDocuments", id: quote.id, changes: { status: "sent", lines } },
    ]);
    expect(updated.status).toBe(200);
    expect(await salesDocuments(ana)).toEqual([{ ...quote, status: "sent", lines }]);

    expect((await send(ana, [{ type: "delete", entity: "salesDocuments", id: quote.id }])).status).toBe(200);
    expect(await salesDocuments(ana)).toEqual([]);
  });

  it("keeps drafts without a client", async () => {
    const ana = await seller();
    const draft = document("");
    expect((await send(ana, [{ type: "create", entity: "salesDocuments", data: draft }])).status).toBe(200);
    expect(await salesDocuments(ana)).toEqual([draft]);
  });

  it("remembers the delivery note an invoice was made from, also through its draft", async () => {
    const ana = await seller();
    const deliveryNoteId = crypto.randomUUID();
    const draft = document(ana.norte.id, {
      deliveryNoteId,
      deliveryNoteUnits: [{ productId: crypto.randomUUID(), quantity: 2 }],
    });
    await send(ana, [{ type: "create", entity: "salesDocuments", data: draft }]);
    expect(await salesDocuments(ana)).toEqual([draft]);
    const issued = await send(ana, [{ type: "issue", data: { ...draft, kind: "invoice" } }]);
    expect(issued.status).toBe(200);
    expect(await salesDocuments(ana)).toMatchObject([
      { kind: "invoice", deliveryNoteId, deliveryNoteUnits: draft.deliveryNoteUnits },
    ]);
  });

  it("clears an optional field with null and keeps null in a nullable one", async () => {
    const ana = await seller();
    const draft = document(ana.norte.id, { cadastralRef: "1234" });
    await send(ana, [{ type: "create", entity: "salesDocuments", data: draft }]);
    const response = await send(ana, [
      { type: "update", entity: "salesDocuments", id: draft.id, changes: { dueOn: null, cadastralRef: null } },
    ]);
    expect(response.status).toBe(200);
    const { cadastralRef: _, ...rest } = draft;
    expect(await salesDocuments(ana)).toEqual([{ ...rest, dueOn: null }]);
  });

  it("only takes the organization's own clients", async () => {
    const ana = await seller();
    const luis = await seller();
    const response = await send(ana, [{ type: "create", entity: "salesDocuments", data: document(luis.norte.id) }]);
    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe("invalid_document");
  });

  it("only takes a status of the document's kind", async () => {
    const ana = await seller();
    const quote = document(ana.norte.id, { kind: "quote", number: "P-2026-0001", status: "paid" });
    const created = await send(ana, [{ type: "create", entity: "salesDocuments", data: quote }]);
    expect(created.status).toBe(400);
    expect(await created.json()).toEqual({
      error: {
        code: "invalid_document",
        message: "status: a quote can only be created, sent, accepted, rejected, invoiced.",
      },
    });

    const draft = document(ana.norte.id);
    await send(ana, [{ type: "create", entity: "salesDocuments", data: draft }]);
    const updated = await send(ana, [
      { type: "update", entity: "salesDocuments", id: draft.id, changes: { status: "accepted" } },
    ]);
    expect(updated.status).toBe(400);
    expect(await errorCode(updated)).toBe("invalid_document");
    expect(await salesDocuments(ana)).toEqual([draft]);
  });

  it("won't store lines that share an ID", async () => {
    const ana = await seller();
    const draft = document(ana.norte.id);
    await send(ana, [{ type: "create", entity: "salesDocuments", data: draft }]);
    const lines = [line({ id: "1", concept: "X" }), line({ id: "1", concept: "Y" })];
    const response = await send(ana, [{ type: "update", entity: "salesDocuments", id: draft.id, changes: { lines } }]);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "invalid_document", message: "lines: the ID 1 is repeated." },
    });
    expect(await salesDocuments(ana)).toEqual([draft]);
  });

  it("doesn't create invoices directly", async () => {
    const ana = await seller();
    const invoice = document(ana.norte.id, { kind: "invoice", number: "2026-0001" });
    const response = await send(ana, [{ type: "create", entity: "salesDocuments", data: invoice } as never]);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: "invalid_request",
        message: "commands.0.data.kind: invoices are created by issuing them.",
      },
    });
  });
});

describe("issuing invoices", () => {
  it("needs the issuer's NIF, fiscal name and address, also for imported invoices", async () => {
    const ana = await member();
    const norte = client();
    expect((await send(ana, [{ type: "create", entity: "clients", data: norte }])).status).toBe(200);
    // The trade name doesn't name the issuer
    const profile = { ...ISSUER_PROFILE, lastName: "", city: " ", tradeName: "Estudio Martín" };
    await send(ana, [{ type: "saveSettings", section: "businessProfile", data: profile }]);

    for (const number of [undefined, "2026-0100"]) {
      const response = await issue(ana, document(norte.id), number);
      expect(response.status).toBe(400);
      const { error } = (await response.json()) as { error: { code: string; message: string } };
      expect(error).toMatchObject({ code: "issuer_missing", message: expect.stringContaining("lastName, city") });
    }
    expect(await salesDocuments(ana)).toEqual([]);

    // Drafts don't name an issuer yet
    expect((await send(ana, [{ type: "create", entity: "salesDocuments", data: document(norte.id) }])).status).toBe(
      200,
    );
  });

  it("numbers invoices in sequence and freezes the client and totals", async () => {
    const ana = await seller();
    const first = await issued(ana, document(ana.norte.id, { number: null }));
    expect(first).toMatchObject({
      kind: "invoice",
      number: "2026-0001",
      status: "pending",
      issued: {
        client: { name: "Estudio Norte S.L.", taxId: "B12345674", address: "Calle Mayor 1", city: "Bilbao" },
        totals: { base: 100_000, vat: 21_000, withholding: 15_000, total: 106_000 },
      },
    });
    const second = await issued(ana, document(ana.norte.id, { issuedOn: "2026-10-06" }));
    expect(second.number).toBe("2026-0002");

    // Editing the client later doesn't change the invoice
    await send(ana, [{ type: "update", entity: "clients", id: ana.norte.id, changes: { name: "Norte Estudio S.L." } }]);
    expect((await salesDocuments(ana)).find((doc) => doc.id === first.id)?.issued?.client.name).toBe(
      "Estudio Norte S.L.",
    );
  });

  it("issues a draft in place", async () => {
    const ana = await seller();
    const draft = document(ana.norte.id);
    await send(ana, [{ type: "create", entity: "salesDocuments", data: draft }]);
    const invoice = await issued(ana, { ...draft, kind: "invoice" });
    expect(invoice).toMatchObject({ id: draft.id, kind: "invoice", number: "2026-0001" });
    expect(await salesDocuments(ana)).toHaveLength(1);
  });

  it("ignores the number the app forecast", async () => {
    const ana = await seller();
    const invoice = await issued(ana, document(ana.norte.id, { kind: "invoice", number: "2026-0099" }));
    expect(invoice.number).toBe("2026-0001");
  });

  it("won't issue an invoice dated before the last one of its series", async () => {
    const ana = await seller();
    await issued(ana, document(ana.norte.id, { issuedOn: "2026-10-10" }));
    const response = await issue(ana, document(ana.norte.id, { issuedOn: "2026-10-09" }));
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("date_out_of_order");
    // A new year starts a new series
    expect((await issued(ana, document(ana.norte.id, { issuedOn: "2027-01-02" }))).number).toBe("2027-0001");
  });

  it("keeps the number of an imported invoice when it's free", async () => {
    const ana = await seller();
    expect((await (await issue(ana, document(ana.norte.id), "2026-0046")).json()) as unknown).toMatchObject({
      changes: [{ data: { number: "2026-0046" } }],
    });
    expect((await issued(ana, document(ana.norte.id))).number).toBe("2026-0047");

    const taken = await issue(ana, document(ana.norte.id), "2026-0046");
    expect(taken.status).toBe(409);
    expect(await errorCode(taken)).toBe("number_taken");
    expect((await issue(ana, document(ana.norte.id), "R-2026-0001")).status).toBe(400);
  });

  it("needs a client and lines", async () => {
    const ana = await seller();
    expect((await issue(ana, document(""))).status).toBe(400);
    expect((await issue(ana, document(ana.norte.id, { lines: [] }))).status).toBe(400);
  });

  it("won't issue a document twice", async () => {
    const ana = await seller();
    const invoice = await issued(ana, document(ana.norte.id));
    const again = await issue(ana, invoice);
    expect(again.status).toBe(409);
    expect(await errorCode(again)).toBe("already_issued");
  });
});

describe("issued invoices", () => {
  it("can be deleted while the quarter is open", async () => {
    const ana = await seller();
    const first = await issued(ana, document(ana.norte.id, { issuedOn: "2026-10-20" }));
    expect((await send(ana, [{ type: "delete", entity: "salesDocuments", id: first.id }])).status).toBe(200);
    expect(await salesDocuments(ana)).toEqual([]);
    // Its number and date are free again
    const next = await issued(ana, document(ana.norte.id, { issuedOn: "2026-10-19" }));
    expect(next.number).toBe("2026-0001");

    const old = await issued(ana, document(ana.norte.id, { issuedOn: "2026-10-21" }));
    await send(ana, [{ type: "closeQuarter", period: "2026-T4", closedOn: "2027-01-15" }]);
    const closed = await send(ana, [{ type: "delete", entity: "salesDocuments", id: old.id }]);
    expect(closed.status).toBe(409);
    expect(await errorCode(closed)).toBe("quarter_closed");
  });

  it("can only be deleted from the end of their series", async () => {
    const ana = await seller();
    const first = await issued(ana, document(ana.norte.id));
    const second = await issued(ana, document(ana.norte.id));
    const middle = await send(ana, [{ type: "delete", entity: "salesDocuments", id: first.id }]);
    expect(middle.status).toBe(409);
    expect(await errorCode(middle)).toBe("not_last_in_series");
    // An invoice of another series doesn't hold it back
    await issued(ana, document(ana.norte.id, { series: "rectifying", rectifiesId: first.id, lines: [line()] }));
    expect((await send(ana, [{ type: "delete", entity: "salesDocuments", id: second.id }])).status).toBe(200);
  });

  it("can't be deleted while a rectifying invoice corrects them", async () => {
    const ana = await seller();
    const original = await issued(ana, document(ana.norte.id));
    const rectifying = await issued(
      ana,
      document(ana.norte.id, { series: "rectifying", rectifiesId: original.id, lines: [line({ quantity: -1 })] }),
    );
    const blocked = await send(ana, [{ type: "delete", entity: "salesDocuments", id: original.id }]);
    expect(blocked.status).toBe(409);
    expect(await errorCode(blocked)).toBe("in_use");

    expect((await send(ana, [{ type: "delete", entity: "salesDocuments", id: rectifying.id }])).status).toBe(200);
    expect((await send(ana, [{ type: "delete", entity: "salesDocuments", id: original.id }])).status).toBe(200);
  });

  it("can be revised while the quarter is open", async () => {
    const ana = await seller();
    const first = await issued(ana, document(ana.norte.id, { issuedOn: "2026-10-05" }));
    const second = await issued(ana, document(ana.norte.id, { issuedOn: "2026-10-10" }));
    const update = (id: string, changes: Record<string, unknown>) =>
      send(ana, [{ type: "update", entity: "salesDocuments", id, changes }]);

    const lines = [line({ unitPrice: 2000 })];
    expect((await update(first.id, { lines, issuedOn: "2026-10-08", publicNotes: "Revisada" })).status).toBe(200);
    const revised = (await salesDocuments(ana)).find((d) => d.id === first.id)!;
    // Same number, new totals: 2000 + 21 % VAT - 15 % withholding
    expect(revised).toMatchObject({ number: first.number, issuedOn: "2026-10-08", publicNotes: "Revisada" });
    expect(revised.issued!.totals.total).toBe(212_000);

    // Its number and its place in the series stay
    expect((await update(first.id, { number: "2026-0009" })).status).toBe(400);
    const late = await update(first.id, { issuedOn: "2026-10-11" });
    expect(late.status).toBe(409);
    expect(await errorCode(late)).toBe("date_out_of_order");
    expect((await update(second.id, { issuedOn: "2027-01-04" })).status).toBe(400);

    await send(ana, [{ type: "closeQuarter", period: "2026-T4", closedOn: "2027-01-15" }]);
    const closed = await update(second.id, { publicNotes: "Tarde" });
    expect(closed.status).toBe(409);
    expect(await errorCode(closed)).toBe("quarter_closed");
  });

  it("still take their collections, tags and private notes", async () => {
    const ana = await seller();
    const invoice = await issued(ana, document(ana.norte.id));
    const total = invoice.issued!.totals.total;
    const half = { id: newId(), date: "2026-10-20", amount: total / 2, paymentMethodId: "bank1" };
    const partial = { payments: [half], tags: ["t1"], privateNotes: "Pagada por transferencia" };
    const response = await send(ana, [
      // Unchanged fields sent along are fine
      { type: "update", entity: "salesDocuments", id: invoice.id, changes: { ...partial, issuedOn: invoice.issuedOn } },
    ]);
    expect(response.status).toBe(200);
    // Part of the total collected: still pending
    expect(await salesDocuments(ana)).toEqual([{ ...invoice, ...partial, status: "pending" }]);

    const rest = { ...half, id: newId(), date: "2026-10-27" };
    // The status follows the collections, whatever the client sends
    await send(ana, [
      {
        type: "update",
        entity: "salesDocuments",
        id: invoice.id,
        changes: { payments: [half, rest], status: "pending" },
      },
    ]);
    expect((await salesDocuments(ana))[0]).toMatchObject({ status: "paid", payments: [half, rest] });

    const back = await send(ana, [
      { type: "update", entity: "salesDocuments", id: invoice.id, changes: { payments: [], status: "pending" } },
    ]);
    expect(back.status).toBe(200);
    expect((await salesDocuments(ana))[0]).toMatchObject({ status: "pending" });
    expect((await salesDocuments(ana))[0]?.payments).toBeUndefined();
    const invalid = await send(ana, [
      { type: "update", entity: "salesDocuments", id: invoice.id, changes: { status: "accepted" } },
    ]);
    expect(invalid.status).toBe(400);
  });

  it("are paid when issued with collections that cover the total", async () => {
    const ana = await seller();
    const draft = document(ana.norte.id);
    const invoice = await issued(ana, {
      ...draft,
      payments: [{ id: newId(), date: draft.issuedOn, amount: 106_000 as Cents, paymentMethodId: "bank1" }],
    });
    expect(invoice.status).toBe("paid");
  });

  it("are the only documents that take collections", async () => {
    const ana = await seller();
    const response = await send(ana, [
      {
        type: "create",
        entity: "salesDocuments",
        data: {
          ...document(ana.norte.id, { kind: "quote", status: "created" }),
          payments: [{ id: newId(), date: "2026-10-20", amount: 100 as Cents, paymentMethodId: "bank1" }],
        },
      },
    ]);
    expect(response.status).toBe(400);
  });
});

describe("rectifying invoices", () => {
  it("are numbered in their own series and name an issued invoice", async () => {
    const ana = await seller();
    const original = await issued(ana, document(ana.norte.id));
    const rectifying = await issued(
      ana,
      document(ana.norte.id, { series: "rectifying", rectifiesId: original.id, lines: [line({ quantity: -1 })] }),
    );
    expect(rectifying).toMatchObject({ number: "R-2026-0001", rectifiesId: original.id });
    expect(rectifying.issued?.totals.total).toBe(-106_000);
    expect((await issued(ana, document(ana.norte.id))).number).toBe("2026-0002");
  });

  it("must rectify an issued invoice of the normal series", async () => {
    const ana = await seller();
    const draft = document(ana.norte.id);
    await send(ana, [{ type: "create", entity: "salesDocuments", data: draft }]);
    for (const rectifiesId of [undefined, draft.id, newId()]) {
      const response = await issue(ana, document(ana.norte.id, { series: "rectifying", rectifiesId }));
      expect(response.status).toBe(400);
    }
    const original = await issued(ana, document(ana.norte.id));
    const normal = await issue(ana, document(ana.norte.id, { rectifiesId: original.id }));
    expect(normal.status).toBe(400);
  });

  it("can't take the original past zero, however many there are", async () => {
    const ana = await seller();
    const original = await issued(ana, document(ana.norte.id, { lines: [line({ quantity: 3 })] }));
    const rectify = (quantity: number) =>
      issue(
        ana,
        document(ana.norte.id, { series: "rectifying", rectifiesId: original.id, lines: [line({ quantity })] }),
      );

    expect((await rectify(-2)).status).toBe(200);
    const past = await rectify(-2);
    expect(past.status).toBe(409);
    expect(await errorCode(past)).toBe("rectified_past_zero");
    // Undoing part of a rectification brings the original back up
    expect((await rectify(1)).status).toBe(200);
    expect((await rectify(-2)).status).toBe(200);
    expect(await errorCode(await rectify(-1))).toBe("rectified_past_zero");
  });

  it("only rectify an original, never another rectifying invoice", async () => {
    const ana = await seller();
    const original = await issued(ana, document(ana.norte.id));
    const rectifying = await issued(
      ana,
      document(ana.norte.id, { series: "rectifying", rectifiesId: original.id, lines: [line({ quantity: -1 })] }),
    );
    const chained = await issue(
      ana,
      document(ana.norte.id, { series: "rectifying", rectifiesId: rectifying.id, lines: [line()] }),
    );
    expect(chained.status).toBe(400);
  });
});

describe("custom series", () => {
  const serieB = { id: newId(), type: "normal" as const, name: "Serie B", mask: "AAAA-B-####" };

  async function withSeries(user: Client, series: object[] = [serieB], defaultSeries?: object) {
    return send(user, [
      {
        type: "saveSettings",
        section: "invoiceSettings",
        data: { ...DEFAULT_ORGANIZATION_SETTINGS.invoiceSettings, series, defaultSeries },
      },
    ]);
  }

  it("number their invoices with their mask, apart from the built-in series", async () => {
    const ana = await seller();
    expect((await withSeries(ana)).status).toBe(200);
    await issued(ana, document(ana.norte.id));
    const invoice = await issued(ana, document(ana.norte.id, { seriesId: serieB.id }));
    expect(invoice).toMatchObject({ number: "2026-B-0001", seriesId: serieB.id });
    expect((await issued(ana, document(ana.norte.id, { seriesId: serieB.id }))).number).toBe("2026-B-0002");
    expect((await issued(ana, document(ana.norte.id))).number).toBe("2026-0002");
  });

  it("take imported numbers that follow their mask", async () => {
    const ana = await seller();
    await withSeries(ana);
    expect((await issue(ana, document(ana.norte.id, { seriesId: serieB.id }), "2026-B-0007")).status).toBe(200);
    expect((await issued(ana, document(ana.norte.id, { seriesId: serieB.id }))).number).toBe("2026-B-0008");
    const off = await issue(ana, document(ana.norte.id, { seriesId: serieB.id }), "2026-0009");
    expect(off.status).toBe(400);
  });

  it("must exist and match the type of the invoice", async () => {
    const ana = await seller();
    const unknown = await issue(ana, document(ana.norte.id, { seriesId: newId() }));
    expect(unknown.status).toBe(400);
    await withSeries(ana);
    const original = await issued(ana, document(ana.norte.id));
    const rectifying = document(ana.norte.id, { series: "rectifying", rectifiesId: original.id, seriesId: serieB.id });
    expect((await issue(ana, rectifying)).status).toBe(400);
  });

  it("can't share the format of another series", async () => {
    const ana = await seller();
    const clash = { ...serieB, id: newId(), mask: "AAAA-##" };
    const response = await withSeries(ana, [clash]);
    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe("invalid_settings");
  });

  it("keep their mask once they number an invoice", async () => {
    const ana = await seller();
    await withSeries(ana);
    expect((await withSeries(ana, [{ ...serieB, mask: "AAAA-C-####" }])).status).toBe(200);
    await withSeries(ana);
    await issued(ana, document(ana.norte.id, { seriesId: serieB.id }));
    expect((await withSeries(ana, [{ ...serieB, name: "Serie B (tienda)" }])).status).toBe(200);
    const changed = await withSeries(ana, [{ ...serieB, mask: "AAAA-C-####" }]);
    expect(changed.status).toBe(409);
    expect(await errorCode(changed)).toBe("series_in_use");
    expect((await withSeries(ana, [])).status).toBe(409);
  });
});

describe("series settings", () => {
  const serieB = { id: newId(), type: "normal" as const, name: "Serie B", mask: "AAAA-B-####" };
  const save = (user: Client, series: object[], defaultSeries?: object) =>
    send(user, [
      {
        type: "saveSettings",
        section: "invoiceSettings",
        data: { ...DEFAULT_ORGANIZATION_SETTINGS.invoiceSettings, series, defaultSeries },
      },
    ]);

  it("can be removed while no invoice or draft uses them", async () => {
    const ana = await seller();
    await save(ana, [serieB]);
    expect((await save(ana, [])).status).toBe(200);
    await save(ana, [serieB]);
    const draft = document(ana.norte.id, { kind: "draft", number: null, seriesId: serieB.id });
    await send(ana, [{ type: "create", entity: "salesDocuments", data: draft }]);
    expect((await save(ana, [])).status).toBe(409);
  });

  it("take no new invoices while inactive, but still imported ones", async () => {
    const ana = await seller();
    await save(ana, [{ ...serieB, active: false }]);
    const response = await issue(ana, document(ana.norte.id, { seriesId: serieB.id }));
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("series_inactive");
    expect((await issue(ana, document(ana.norte.id, { seriesId: serieB.id }), "2026-B-0004")).status).toBe(200);
  });

  it("let built-in series change their mask until they number an invoice, but not their type", async () => {
    const ana = await seller();
    const normal = { id: "normal", type: "normal", name: "Ordinarias", mask: "F-AA-###" };
    expect((await save(ana, [normal])).status).toBe(200);
    expect((await issued(ana, document(ana.norte.id))).number).toBe("F-26-001");
    expect((await save(ana, [{ ...normal, mask: "AAAA-####" }])).status).toBe(409);
    expect((await save(ana, [{ ...normal, name: "Facturas" }])).status).toBe(200);
    expect((await save(ana, [{ ...normal, type: "rectifying" }])).status).toBe(400);
  });

  it("propose an active default series of each type", async () => {
    const ana = await seller();
    expect((await save(ana, [serieB], { normal: serieB.id })).status).toBe(200);
    expect((await save(ana, [{ ...serieB, active: false }], { normal: serieB.id })).status).toBe(400);
    expect((await save(ana, [serieB], { rectifying: serieB.id })).status).toBe(400);
  });
});

describe("closed quarters", () => {
  it("lock issuing invoices dated in them until they are reopened", async () => {
    const ana = await seller();
    await send(ana, [{ type: "closeQuarter", period: "2026-T3", closedOn: "2026-10-15" }]);
    expect((await workspace(ana)).closedQuarters).toEqual([{ period: "2026-T3", closedOn: "2026-10-15" }]);

    const response = await issue(ana, document(ana.norte.id, { issuedOn: "2026-09-30" }));
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("quarter_closed");
    // Drafts aren't booked, so they can still be dated in it
    expect(
      (await send(ana, [{ type: "create", entity: "salesDocuments", data: document("", { issuedOn: "2026-09-30" }) }]))
        .status,
    ).toBe(200);

    const { cursor } = await workspace(ana);
    await send(ana, [{ type: "reopenQuarter", period: "2026-T3" }]);
    expect((await changes(ana, cursor)).changes).toEqual([{ op: "delete", entity: "closedQuarters", id: "2026-T3" }]);
    expect((await issue(ana, document(ana.norte.id, { issuedOn: "2026-09-30" }))).status).toBe(200);
  });

  it("can be closed again", async () => {
    const ana = await seller();
    await send(ana, [{ type: "closeQuarter", period: "2026-T3", closedOn: "2026-10-15" }]);
    await send(ana, [{ type: "reopenQuarter", period: "2026-T3" }]);
    const response = await send(ana, [{ type: "closeQuarter", period: "2026-T3", closedOn: "2026-10-18" }]);
    expect(await response.json()).toEqual({
      changes: [{ op: "upsert", entity: "closedQuarters", data: { period: "2026-T3", closedOn: "2026-10-18" } }],
    });
    expect((await send(ana, [{ type: "reopenQuarter", period: "2026-T4" }])).status).toBe(404);
  });
});

it("validates and persists a claim independently of the principal", async () => {
  const user = await seller();
  const invoice = await issued(
    user,
    document(user.norte.id, { issuedOn: "2026-01-02", dueOn: "2026-01-15", clientType: "business" }),
  );
  const total = invoice.issued!.totals.total;
  const r = claimRevision(
    lateInterest({
      ...invoice,
      total,
      today: new Date(2026, 0, 20),
      agreedRate: "",
      includeRecovery: true,
      singleDeadline: true,
    }),
  )!;
  const claim = { agreedRate: "", revisions: [r], entries: [] };
  const update = (changes: Record<string, unknown>) =>
    send(user, [{ type: "update", entity: "salesDocuments", id: invoice.id, changes }]);
  expect((await update({ lateClaim: claim })).status).toBe(400);
  const date = r.asOf;
  const paymentMethodId = "transfer";
  const entry = {
    id: newId(),
    date,
    agreedOn: "2026-01-19",
    kind: "collection",
    paymentMethodId,
    interest: r.interest,
    recovery: 0,
  };
  expect(
    (await update({ lateClaim: { ...claim, entries: [entry], revisions: [{ ...r, recovery: 8000 }] } })).status,
  ).toBe(400);
  for (const change of [{ date: "2026-01-16" }, { agreedOn: "2026-01-15" }, { agreedOn: "2026-01-21" }]) {
    expect((await update({ lateClaim: { ...claim, entries: [{ ...entry, ...change }] } })).status).toBe(400);
  }
  const collection = {
    lateClaim: { ...claim, entries: [entry] },
    payments: [{ id: entry.id, date, amount: total, paymentMethodId }],
  };
  const early = [{ ...collection.payments[0]!, date: "2026-01-15" }];
  expect((await update({ ...collection, payments: early })).status).toBe(400);
  expect((await update(collection)).status).toBe(200);
  expect((await update({ payments: early })).status).toBe(400);
  expect((await update({ payments: [{ ...early[0]!, date: "2026-01-18" }] })).status).toBe(400);
  expect(await salesDocuments(user)).toMatchObject([{ status: "paid", ...collection }]);

  // Undo just the charges, or both parts of the same collection in one write.
  expect((await update({ lateClaim: null })).status).toBe(200);
  const [paid] = await salesDocuments(user);
  expect(paid).toMatchObject({ status: "paid", payments: collection.payments });
  expect(paid?.lateClaim).toBeUndefined();

  // Restore the original balance before registering the combined collection again.
  expect((await update({ payments: [] })).status).toBe(200);
  expect((await update(collection)).status).toBe(200);
  expect((await update({ lateClaim: null, payments: [] })).status).toBe(200);
  const [pending] = await salesDocuments(user);
  expect(pending?.status).toBe("pending");
  expect(pending?.lateClaim).toBeUndefined();
  expect(pending?.payments ?? []).toHaveLength(0);
  expect((await update(collection)).status).toBe(200);

  expect((await update({ lateClaim: { ...claim, entries: [entry, { ...entry, id: newId() }] } })).status).toBe(400);

  // A rectification freezes assessments but does not prevent settling the remaining costs.
  await issued(
    user,
    document(user.norte.id, { series: "rectifying", rectifiesId: invoice.id, lines: [line({ quantity: -1 })] }),
  );
  const tax = { id: newId(), date, kind: "tax", interest: r.interest, recovery: 4000 };
  expect((await update({ lateClaim: { ...claim, entries: [entry, tax] } })).status).toBe(400);
  await send(user, [{ type: "closeQuarter", period: "2026-T1", closedOn: "2026-04-15" }]);
  expect(await errorCode(await update({ lateClaim: null }))).toBe("quarter_closed");
  const waiver = { id: newId(), date, kind: "waiver", interest: 0, recovery: 4000 };
  expect((await update({ lateClaim: { ...claim, entries: [entry, waiver] } })).status).toBe(200);
});

async function partiallySettledClaim() {
  const user = await seller();
  const invoice = await issued(
    user,
    document(user.norte.id, {
      issuedOn: "2026-01-02",
      dueOn: "2026-01-15",
      clientType: "business",
    }),
  );
  const update = (changes: Record<string, unknown>) =>
    send(user, [{ type: "update", entity: "salesDocuments", id: invoice.id, changes }]);
  const payment = { id: newId(), date: "2026-01-25", amount: cents(50000), paymentMethodId: "transfer" };
  const assess = (date: string, receipt = payment) =>
    assessmentAt({
      ...invoice,
      payments: [receipt],
      total: invoice.issued!.totals.total,
      today: new Date(date + "T12:00:00"),
      agreedRate: "",
      includeRecovery: true,
      singleDeadline: true,
    })!;
  const early = assess("2026-01-20");
  const latest = assess("2026-02-03");
  const entry = {
    id: newId(),
    date: early.asOf,
    kind: "collection",
    paymentMethodId: "transfer",
    interest: early.interest,
    recovery: 0,
  };
  const lateClaim = { agreedRate: "", revisions: [latest], entries: [entry] };
  expect((await update({ payments: [payment], lateClaim })).status).toBe(200);
  return { user, invoice, update, payment, assess, early, latest, lateClaim };
}

it("checks earlier settlements even when a principal correction preserves final interest", async () => {
  const { update, payment, assess, early, latest } = await partiallySettledClaim();
  const corrected = { ...payment, date: "2026-01-16", amount: cents(25000) };
  expect(assess(latest.asOf, corrected).interest).toBe(latest.interest);
  expect(assess(early.asOf, corrected).interest).toBeLessThan(early.interest);
  expect((await update({ payments: [corrected] })).status).toBe(400);
});

it("settles a rectified assessment without a rate for the settlement semester", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date(2027, 0, 10));
    const { user, invoice, update, latest, early, lateClaim } = await partiallySettledClaim();
    await issued(
      user,
      document(user.norte.id, { series: "rectifying", rectifiesId: invoice.id, lines: [line({ quantity: -1 })] }),
    );
    const waiver = {
      id: newId(),
      date: "2027-01-09",
      kind: "waiver",
      interest: latest.interest - early.interest,
      recovery: 4000,
    };
    expect((await update({ lateClaim: { ...lateClaim, entries: [...lateClaim.entries, waiver] } })).status).toBe(200);
  } finally {
    vi.useRealTimers();
  }
});

it("protects the first overdue quarter even for a later recovery waiver", async () => {
  const user = await seller();
  const invoice = await issued(
    user,
    document(user.norte.id, { issuedOn: "2026-03-01", dueOn: "2026-03-30", clientType: "business" }),
  );
  const r = claimRevision(
    lateInterest({
      ...invoice,
      total: invoice.issued!.totals.total,
      today: new Date(2026, 3, 2),
      agreedRate: "",
      includeRecovery: true,
      singleDeadline: true,
    }),
  )!;
  const waiver = { id: newId(), date: r.asOf, kind: "waiver", interest: 0, recovery: 4000 };
  const lateClaim = { agreedRate: "", revisions: [r], entries: [waiver] };
  await send(user, [{ type: "closeQuarter", period: "2026-T1", closedOn: "2026-04-15" }]);
  expect(
    await errorCode(
      await send(user, [{ type: "update", entity: "salesDocuments", id: invoice.id, changes: { lateClaim } }]),
    ),
  ).toBe("quarter_closed");
});
