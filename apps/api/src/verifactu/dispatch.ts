import { randomUUID } from "node:crypto";
import { and, eq, isNull, lte, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { verifactuFlow as flow, verifactuOutbox as outbox, verifactuRecord as records } from "../db/schema";
import { authorize, type Authority } from "./authority";
import { parseResponse } from "./response";
import { submission } from "./xml";

const limit = 1000;

/** Claim one organization's oldest pending batch. Losing the process after this commit
 * leaves an expiring lease and a possible lost reply, never a new record. */
async function claim(db: Db, organizationId: string, authority: Authority) {
  return db.transaction(async (tx) => {
    const [state] = await tx.select().from(flow).where(eq(flow.organizationId, organizationId)).for("update");
    if (!state || state.fault || (state.lockedUntil && state.lockedUntil > new Date())) return;
    const rows = await tx
      .select({ position: outbox.position, data: records.data })
      .from(outbox)
      .innerJoin(records, and(eq(records.organizationId, outbox.organizationId), eq(records.position, outbox.position)))
      .where(
        and(
          eq(outbox.organizationId, organizationId),
          isNull(outbox.answeredAt),
          state.batchEnd === null ? undefined : lte(outbox.position, state.batchEnd),
        ),
      )
      .orderBy(outbox.position)
      .limit(limit);
    const first = rows[0]?.data;
    if (!first || (state.nextAt && state.nextAt > new Date() && (rows.length < limit || state.incident || state.lease)))
      return;
    const { installation, credential } = await authorize(tx, authority, organizationId, first.issuer.taxId, new Date());
    if (
      rows.some(
        ({ data }) =>
          data.issuer.taxId !== first.issuer.taxId ||
          data.environment !== installation.environment ||
          data.deployment !== installation.deployment ||
          data.sender !== installation.sender ||
          data.installation !== installation.installation,
      )
    )
      throw new Error("VERI*FACTU sender mismatch");
    if (
      state.lease &&
      !(await authority.confirmedAbsent?.(
        tx,
        organizationId,
        state.lease,
        rows.map((r) => r.position),
      ))
    )
      return "reconcile";
    const lease = randomUUID();
    const started = Date.now();
    await tx
      .update(flow)
      .set({
        lease,
        batchEnd: rows.at(-1)!.position,
        lockedUntil: new Date(started + 90_000),
        nextAt: new Date(started + state.waitSeconds * 1000),
      })
      .where(eq(flow.organizationId, organizationId));
    return { lease, started, rows, credential, incident: state.incident || state.lease !== null };
  });
}

/** Run one batch. Only the lease owner may save the result. No SQL locks during I/O. */
export async function dispatch(db: Db, organizationId: string, authority: Authority) {
  const batch = await claim(db, organizationId, authority);
  if (!batch) return "idle";
  if (batch === "reconcile") return batch;
  const data = batch.rows.map((row) => row.data);
  const owned = and(eq(flow.organizationId, organizationId), eq(flow.lease, batch.lease));
  const release = { lease: null, lockedUntil: null, batchEnd: null };
  let response: ReturnType<typeof parseResponse>;
  try {
    const xml = submission(data, batch.incident);
    response = parseResponse(await batch.credential.send(xml), data);
  } catch {
    await db
      .update(flow)
      .set({
        lockedUntil: null,
        incident: true,
        nextAt: sql`now() + greatest(60,${flow.waitSeconds}) * interval '1 second'`,
      })
      .where(owned);
    return "interrupted";
  }
  if (response.kind === "fault") {
    // Keep the entire batch pending for explicit recovery (#266). Never log fault text.
    await db
      .update(flow)
      .set({ ...release, fault: response.fault })
      .where(owned);
    return "fault";
  }
  return db.transaction(async (tx) => {
    const saved = await tx
      .update(flow)
      .set({
        ...release,
        incident: false,
        waitSeconds: response.seconds,
        nextAt: new Date(batch.started + 1000 * response.seconds),
      })
      .where(owned)
      .returning({ id: flow.organizationId });
    if (!saved.length) return "stale";
    const answers = batch.rows.map(({ position }, i) => ({ position, result: response.results[i] }));
    await tx.execute(sql`
 update ${outbox} as pending set result=answer.result, csv=${response.csv}, answered_at=now()
 from jsonb_to_recordset(${JSON.stringify(answers)}::jsonb) as answer(position integer, result jsonb)
 where pending.organization_id=${organizationId} and pending.position=answer.position and pending.answered_at is null`);
    return "answered";
  });
}
