import { describe, expect, it, vi } from "vitest";
import type { RegisterVerifactuInvoice } from "./sync/sales";
import { applyCommands } from "./sync/write";
import { db } from "./test/harness";
import { client, document, issuer, line, workspace } from "./test/sync";

async function seller() {
  const user = await issuer();
  const buyer = client();
  const registerVerifactu = vi.fn<RegisterVerifactuInvoice>().mockResolvedValue(undefined);
  const scope = { organizationId: user.organizationId, userId: null, registerVerifactu };
  await applyCommands(db, scope, [{ type: "create", entity: "clients", data: buyer }]);
  return { user, buyer, scope, registerVerifactu };
}

describe("VERI*FACTU issuance", () => {
  it("uses the assigned number, server identities and VAT frozen from the stored precision", async () => {
    const { user, buyer, scope, registerVerifactu } = await seller();
    // At six decimals the stored unit price becomes 1.005 and rounds to 101 cents.
    const data = document(buyer.id, { lines: [line({ unitPrice: 1.0049999 })] });
    await applyCommands(db, scope, [{ type: "issue", data }]);
    const [invoice] = (await workspace(user)).salesDocuments;
    const { totals, issuedAt } = invoice!.issued!;
    expect(totals.base).toBe(101);
    expect(registerVerifactu).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      user.organizationId,
      expect.objectContaining({
        id: data.id,
        number: "2026-0001",
        issuedAt: new Date(issuedAt!),
        issuer: { name: "Martín Sanz Lucía", taxId: "50123456Q" },
        recipient: { name: buyer.name, taxId: buyer.taxId },
        invoiceType: "F1",
        breakdown: totals.vatBreakdown,
        totalTax: totals.vat,
        total: 122,
      }),
    );
  });

  it("leaves drafts and imports alone and rolls back a failed registration without a gap", async () => {
    const { user, buyer, scope, registerVerifactu } = await seller();
    const draft = document(buyer.id);
    await applyCommands(db, scope, [
      { type: "create", entity: "salesDocuments", data: draft },
      { type: "issue", data: document(buyer.id, { cashBasis: true }), number: "2026-0005" },
    ]);
    const before = await workspace(user);
    await expect(applyCommands(db, scope, [{ type: "issue", data: { ...draft, rental: true } }])).rejects.toMatchObject(
      {
        code: "invalid_document",
        message: expect.stringContaining("regime"),
      },
    );
    expect(registerVerifactu).not.toHaveBeenCalled();
    registerVerifactu.mockRejectedValueOnce(new Error("record write failed"));
    await expect(applyCommands(db, scope, [{ type: "issue", data: draft }])).rejects.toThrow("record write failed");
    expect(await workspace(user)).toEqual(before);
    await applyCommands(db, scope, [{ type: "issue", data: draft }]);
    expect(registerVerifactu.mock.calls.map(([, , record]) => record.number)).toEqual(["2026-0006", "2026-0006"]);
  });
});
