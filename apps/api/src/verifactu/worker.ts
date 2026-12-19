import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import { verifactuFlow, verifactuRecord } from "../db/schema";
import { complete } from "../outbox/outbox";
import { RetryLater, type Handler } from "../outbox/worker";
import { lockOrganization } from "../sync/write";
import type { Authority } from "./authority";
import { dispatch } from "./dispatch";

export async function notify(url: string, failed: boolean, certificates = false) {
  try {
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        origen: certificates ? "cuentalibre-certificados" : "cuentalibre-verifactu",
        estado: failed ? "error" : "ok",
        titulo: certificates ? "Avisos de caducidad de certificados" : "Envío de registros VERI*FACTU",
        mensaje:
          certificates && failed
            ? "No se han podido completar los avisos de caducidad."
            : failed
              ? "El servicio de envío necesita revisión."
              : "El servicio funciona correctamente.",
        detalle: "",
      }),
    });
    if (!response.ok) throw new Error();
  } catch {
    console.warn("Could not notify the VERI*FACTU monitoring webhook");
  }
}

/** Keep one job per tenant. Complete it under the issuance lock so an invoice arriving
 * during dispatch cannot lose its wake-up to the unfinished job's unique key. */
export function deliveryHandler(db: Db, authority: Authority | null, webhook?: string): Handler {
  return async (job) => {
    const org = job.organizationId;
    let outcome;
    try {
      outcome = await dispatch(db, org, authority);
    } catch (error) {
      if (webhook) await notify(webhook, true);
      throw error;
    }
    const next = await db.transaction(async (tx) => {
      await lockOrganization(tx, org);
      const [pending] = await tx
        .select({ position: verifactuRecord.position })
        .from(verifactuRecord)
        .where(and(eq(verifactuRecord.organizationId, org), isNull(verifactuRecord.answeredAt)))
        .limit(1);
      if (!pending) {
        await complete(tx, job.id);
        return;
      }
      const [state] = await tx.select().from(verifactuFlow).where(eq(verifactuFlow.organizationId, org));
      if (state?.fault || state?.suspended) return new Date(Date.now() + 300_000);
      return new Date(Math.max(Date.now(), state?.lockedUntil?.getTime() ?? 0, state?.nextAt?.getTime() ?? 0));
    });
    if (webhook && outcome !== "idle")
      await notify(webhook, outcome === "interrupted" || outcome === "fault" || outcome === "suspended");
    if (next) throw new RetryLater("Pending VERI*FACTU records", next);
  };
}
