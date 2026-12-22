import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import { verifactuFlow, verifactuRecord } from "../db/schema";
import { complete } from "../outbox/outbox";
import { RetryLater, type Handler } from "../outbox/worker";
import { lockOrganization } from "../sync/write";
import type { Authority } from "./authority";
import { dispatch } from "./dispatch";

/** Keep one job per tenant. Complete it under the issuance lock so an invoice arriving
 * during dispatch cannot lose its wake-up to the unfinished job's unique key. */
export function deliveryHandler(db: Db, authority: Authority | null): Handler {
  return async (job) => {
    const org = job.organizationId;
    await dispatch(db, org, authority);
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
    if (next) throw new RetryLater("Pending VERI*FACTU records", next);
  };
}
