import { and, eq, isNull, sql } from "drizzle-orm";
import type { Tx } from "../db/client";
import { changeLog, outbox, verifactuFlow as flow, verifactuRecord as records } from "../db/schema";

// A pause affects all pending invoices. Publish under the same lock as /commands.
export async function publish(tx: Tx, org: string, ids?: string[]) {
  const pending =
    ids ??
    (
      await tx
        .select({ id: records.invoiceId })
        .from(records)
        .where(and(eq(records.organizationId, org), isNull(records.answeredAt)))
    ).map((r) => r.id);
  if (pending.length)
    await tx.execute(sql`
    insert into ${changeLog} (organization_id, entity, record_id, op)
    select ${org}::uuid, 'sales_document', id, 'update' from jsonb_array_elements_text(${JSON.stringify(pending)}::jsonb) as ids(id)`);
}

/** Lifts a suspension and makes the waiting delivery due now. Call it once the business is
 * authorized again; the dispatcher still checks it before sending and honors the AEAT's wait. */
export async function resume(tx: Tx, org: string) {
  const lifted = await tx
    .update(flow)
    .set({ suspended: false })
    .where(and(eq(flow.organizationId, org), eq(flow.suspended, true)))
    .returning({ id: flow.organizationId });
  if (!lifted.length) return;
  await tx
    .update(outbox)
    .set({ runAfter: new Date() })
    .where(
      and(eq(outbox.organizationId, org), eq(outbox.key, "verifactu"), isNull(outbox.doneAt), isNull(outbox.failedAt)),
    );
  await publish(tx, org);
}
