import {
  addDays,
  invoiceTotals,
  verifactuAmounts,
  verifactuIdentity,
  verifactuQrUrl,
  verifactuToday,
} from "@cuentalibre/core";
import type { ActivationAction, ActivationStatus, CertificateStatus } from "@cuentalibre/contracts";
import type { Backend } from "./backend";
import type { Command } from "./commands";

/*
 * VERI*FACTU as the demo simulates it: off until the visitor installs a sample certificate and
 * activates it. Nothing is sent to the AEAT, which here accepts every record at once.
 */

let activated = false;
/** When the sample certificate expires, or null while there is none. */
let expires: string | null = null;

const sending = () => activated && !!expires;

// Loaded on use: the stores import the backend
async function issuer() {
  const { settingsStore } = await import("@/features/settings/settings-store");
  const { profile, tax } = settingsStore.get();
  return { ...verifactuIdentity(profile), region: tax.region };
}

async function send(commands: Command[]) {
  for (const command of commands) {
    // An imported invoice, with its own number, was registered by the program that issued it
    if (command.type !== "issue" || command.number || !sending()) continue;
    const { salesStore } = await import("@/features/sales/sales-store");
    const { applyChanges } = await import("./sync");
    const doc = salesStore.get(command.data.id);
    const amounts = doc && verifactuAmounts(invoiceTotals(doc.lines));
    if (!doc?.number || !amounts) continue;
    const invoice = { issuer: await issuer(), number: doc.number, issuedOn: doc.issuedOn, total: amounts.total };
    const verifactu = {
      revision: 0,
      generatedAt: new Date().toISOString(),
      qrUrl: verifactuQrUrl(invoice, "test"),
      status: "accepted" as const,
      hasResponse: true,
      csv: "A-DEMO" + doc.id.replace(/\W/g, "").slice(-10).toUpperCase(),
    };
    // The way the server's own changes arrive: without sending it back
    applyChanges([{ op: "upsert", entity: "salesDocuments", data: { ...doc, verifactu } }]);
  }
}

async function activation(input?: ActivationAction): Promise<ActivationStatus> {
  if (input) activated = input.action === "activate";
  const { region, ...identity } = await issuer();
  return {
    organizationId: "demo",
    issuer: identity,
    region,
    revision: null,
    state: !activated ? "inactive" : expires ? "active" : "suspended",
    reason: !expires ? "certificate" : activated ? null : "activation",
    exit: null,
    notified: false,
    test: true,
  };
}

async function certificate(change?: { expires: string | null }): Promise<CertificateStatus> {
  if (change) expires = change.expires;
  const { name, taxId } = await issuer();
  return { organizationId: "demo", certificate: expires ? { holder: name, taxId, expires, warning: null } : null };
}

export const demoVerifactu = {
  send,
  activation,
  canIssue: () =>
    Promise.resolve({
      allowed: !activated || !!expires,
      verifactu: sending(),
      reason: activated && !expires ? "certificate" : null,
    }),
  certificate: {
    status: () => certificate(),
    save: () => certificate({ expires: addDays(verifactuToday(new Date()), 730) + "T10:00:00.000Z" }),
    remove: () => certificate({ expires: null }),
  },
  census: {
    available: () => Promise.resolve(!!expires),
    check: (pairs) => Promise.resolve(pairs.map(() => "identified")),
  },
} satisfies Backend;
