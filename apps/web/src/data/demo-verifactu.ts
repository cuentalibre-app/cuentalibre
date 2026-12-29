import {
  addDays,
  invoiceTotals,
  verifactuAmounts,
  verifactuIdentity,
  verifactuQrUrl,
  verifactuToday,
} from "@cuentalibre/core";
import type { ActivationAction, ActivationStatus, CertificateStatus, SalesDocument } from "@cuentalibre/contracts";
import { SAMPLE_CERTIFICATE_EXPIRY, UNIDENTIFIED_CLIENT } from "@/mocks/verifactu";
import { ApiError } from "./api";
import type { Backend } from "./backend";
import type { Command } from "./commands";

/*
 * VERI*FACTU as the demo simulates it: activation, renewal, suspension and recovery, with no
 * real certificate and nothing sent to the AEAT, which here accepts every record it gets.
 */

let activated = true;
/** When the sample certificate expires, or null once removed. */
let expires: string | null = SAMPLE_CERTIFICATE_EXPIRY;

const sending = () => activated && !!expires;

// Loaded on use: the stores import the backend
const sales = async () => (await import("@/features/sales/sales-store")).salesStore;
async function issuer() {
  const { settingsStore } = await import("@/features/settings/settings-store");
  const { profile, tax } = settingsStore.get();
  return { ...verifactuIdentity(profile), region: tax.region };
}

type Registered = SalesDocument & { verifactu: NonNullable<SalesDocument["verifactu"]> };
const waiting = (doc: SalesDocument): doc is Registered => doc.verifactu?.status === "pending";

/** Takes a record the way the server's own changes arrive: without sending it back. */
async function receive(doc: SalesDocument, verifactu: SalesDocument["verifactu"]) {
  const { applyChanges } = await import("./sync");
  applyChanges([{ op: "upsert", entity: "salesDocuments", data: { ...doc, verifactu } }]);
}

/** Pauses the pending records, or sends them, after the business stops or starts sending. */
async function deliver() {
  for (const doc of (await sales()).all().filter(waiting)) {
    await receive(doc, { ...doc.verifactu, pause: sending() ? undefined : "authorization" });
    if (sending()) answer(doc.id);
  }
}

/** The AEAT's answer, a moment later. */
function answer(id: string) {
  setTimeout(async () => {
    const doc = (await sales()).get(id);
    if (!doc || !waiting(doc) || !sending()) return;
    await receive(doc, {
      ...doc.verifactu,
      status: doc.status === "voided" ? "voided" : "accepted",
      hasResponse: true,
      csv: "A-DEMO" + doc.id.replace(/\W/g, "").slice(-10).toUpperCase(),
    });
  }, 2500);
}

async function send(commands: Command[]) {
  for (const command of commands) {
    if (command.type === "correctVerifactu") {
      if (!sending()) throw new ApiError(403, "verifactu_unauthorized", "VERI*FACTU authorization unavailable");
      answer(command.id);
    }
    // An imported invoice, with its own number, was registered by the program that issued it
    if (command.type === "issue" && !command.number && sending()) {
      const doc = (await sales()).get(command.data.id);
      const amounts = doc && verifactuAmounts(invoiceTotals(doc.lines));
      if (!doc?.number || !amounts) continue;
      const invoice = { issuer: await issuer(), number: doc.number, issuedOn: doc.issuedOn, total: amounts.total };
      await receive(doc, {
        revision: 0,
        generatedAt: new Date().toISOString(),
        qrUrl: verifactuQrUrl(invoice, "test"),
        status: "pending",
        hasResponse: false,
      });
      answer(doc.id);
    }
  }
}

async function activation(input?: ActivationAction): Promise<ActivationStatus> {
  if (input) {
    if (input.action === "exit" && (await sales()).all().some(waiting))
      throw new ApiError(409, "verifactu_pending", "Reconcile pending records first.");
    activated = input.action === "activate";
    await deliver();
  }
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
  if (change) {
    expires = change.expires;
    await deliver();
  }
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
    check: (pairs) =>
      Promise.resolve(
        pairs.map(({ taxId, name }) =>
          taxId === UNIDENTIFIED_CLIENT.taxId && name === UNIDENTIFIED_CLIENT.name ? "similar" : "identified",
        ),
      ),
  },
} satisfies Backend;
