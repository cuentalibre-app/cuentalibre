import { exitHeader, verifactuToday } from "@cuentalibre/core";
import { activation } from "../db/schema";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client";
import {
  changeLog,
  verifactuFlow as flow,
  verifactuOutbox as outbox,
  verifactuRecord as records,
  verifactuResponse,
} from "../db/schema";
import { lockOrganization } from "../sync/write";
import { authorize, AuthorityError, denied, type Authority } from "./authority";
import type { RecordData } from "./record";
import { parseResponse } from "./response";
import { queryRecord, submission } from "./xml";

const limit = 1000;
const release = { lease: null, lockedUntil: null };

async function check(tx: Tx, authority: Authority | null, org: string, data: RecordData[], blocked: string | null) {
  if (!authority) denied();
  const current = await authorize(tx, authority, org, data[0]!.issuer.taxId, new Date());
  const { installation } = current;
  if (
    current.verificationId === blocked ||
    data.some(
      (r) =>
        r.issuer.taxId !== data[0]!.issuer.taxId ||
        r.environment !== installation.environment ||
        r.deployment !== installation.deployment ||
        r.sender !== installation.sender ||
        r.installation !== installation.installation,
    )
  )
    denied();
  return current;
}

// A pause affects all pending invoices. Publish under the same lock as /commands.
async function publish(tx: Tx, org: string, ids?: string[]) {
  const pending =
    ids ??
    (
      await tx
        .select({ id: records.invoiceId })
        .from(records)
        .innerJoin(
          outbox,
          and(eq(records.organizationId, outbox.organizationId), eq(records.position, outbox.position)),
        )
        .where(and(eq(records.organizationId, org), isNull(outbox.answeredAt)))
    ).map((r) => r.id);
  if (pending.length)
    await tx.execute(sql`
    insert into ${changeLog} (organization_id, entity, record_id, op)
    select ${org}::uuid, 'sales_document', id, 'update' from jsonb_array_elements_text(${JSON.stringify(pending)}::jsonb) as ids(id)`);
}

/** Mark deliveries uncertain before leaving Postgres. A crash even before the first
 * byte leaves the same recovery path as a lost reply. Never hold a lock over HTTPS. */
async function claim(db: Db, org: string, authority: Authority | null) {
  return db.transaction(async (tx) => {
    await lockOrganization(tx, org);
    const tenant = eq(flow.organizationId, org);
    const [state] = await tx.select().from(flow).where(tenant).for("update");
    if (!state || state.fault || (state.lockedUntil && state.lockedUntil > new Date())) return;
    const candidates = await tx
      .select({
        incident: outbox.incident,
        position: outbox.position,
        data: records.data,
        uncertain: outbox.uncertain,
        result: outbox.result,
      })
      .from(outbox)
      .innerJoin(records, and(eq(records.organizationId, outbox.organizationId), eq(records.position, outbox.position)))
      .where(
        and(
          eq(outbox.organizationId, org),
          isNull(outbox.answeredAt),
          state.batchEnd === null ? undefined : lte(outbox.position, state.batchEnd),
        ),
      )
      .orderBy(outbox.position)
      .limit(limit);
    // Incidencia belongs to the message header, so do not mix the outage backlog with new invoices.
    const boundary = candidates.findIndex((row) => row.incident !== candidates[0]?.incident);
    const pending = boundary < 0 ? candidates : candidates.slice(0, boundary);
    if (
      !pending.length ||
      (state.nextAt && state.nextAt > new Date() && (pending.length < limit || state.batchEnd !== null))
    )
      return;
    const uncertain = pending.find((r) => r.uncertain);
    const rows = uncertain ? [uncertain] : pending;
    const data = rows.map((r) => r.data);
    let current;
    try {
      current = await check(tx, authority, org, data, state.deniedVerification);
    } catch (error) {
      if (!(error instanceof AuthorityError)) throw error;
      if (!state.suspended) {
        await tx
          .update(flow)
          .set({ ...release, suspended: true })
          .where(tenant);
        await publish(tx, org);
      }
      return "suspended" as const;
    }
    const lease = randomUUID();
    const started = Date.now();
    const positions = rows.map((r) => r.position);
    if (!uncertain)
      await tx
        .update(outbox)
        .set({ uncertain: true })
        .where(and(eq(outbox.organizationId, org), inArray(outbox.position, positions)));
    await tx
      .update(flow)
      .set({
        lease,
        batchEnd: pending.at(-1)!.position,
        lockedUntil: new Date(started + 90_000),
        suspended: false,
        deniedVerification: null,
        nextAt: uncertain ? null : new Date(started + state.waitSeconds * 1000),
      })
      .where(tenant);
    if (state.suspended) await publish(tx, org);
    return {
      lease,
      started,
      data,
      positions,
      uncertain,
      incident: state.incident || pending[0]!.incident,
      remaining: pending.length - 1,
      state,
      ...current,
    };
  });
}

/** Query an interrupted batch one invoice at a time. Only retry absent records after
 * reconciling the entire frozen range. New arrivals stay behind that range. */
export async function dispatch(db: Db, org: string, authority: Authority | null) {
  const batch = await claim(db, org, authority);
  if (!batch) return "idle";
  if (batch === "suspended") return batch;
  const { data, positions, uncertain, state } = batch;
  const first = data[0]!;
  let xml: string | undefined;
  let response: ReturnType<typeof parseResponse> | undefined;
  let deniedBySender = false;
  const end = exitHeader(verifactuToday(new Date()), batch.exit ?? null);
  try {
    const request = uncertain ? queryRecord(first) : submission(data, batch.incident, end);
    xml = await batch.credential.send(request);
    response = parseResponse(xml, data, !!uncertain);
  } catch (error) {
    deniedBySender = error instanceof AuthorityError;
  }
  return db.transaction(async (tx) => {
    await lockOrganization(tx, org);
    const owned = and(eq(flow.organizationId, org), eq(flow.lease, batch.lease));
    if (!(await tx.select({ id: flow.organizationId }).from(flow).where(owned).for("update")).length) return "stale";
    const update = (values: Partial<typeof flow.$inferInsert>) =>
      tx
        .update(flow)
        .set({ ...release, ...values })
        .where(owned);
    const selected = and(eq(outbox.organizationId, org), inArray(outbox.position, positions));
    const ids = data.map((r) => r.id);
    // Retain validated envelopes only. A malformed or foreign response is never downloadable.
    if (xml && response) {
      await tx.insert(verifactuResponse).values({ id: batch.lease, organizationId: org, positions, xml });
      await tx.update(outbox).set({ hasResponse: true }).where(selected);
    }
    if (response?.kind === "fault" && /\b(4108|4110|4112|4132|4140|4141)\b/.test(response.fault)) deniedBySender = true;
    let revoked = false;
    try {
      const current = await check(tx, authority, org, data, null);
      revoked = current.verificationId !== batch.verificationId;
    } catch (error) {
      if (!(error instanceof AuthorityError)) throw error;
      revoked = true;
    }
    if (deniedBySender || revoked) {
      // The reply may have been lost during revocation. Keep evidence, then query under fresh authority.
      if (response?.kind === "reply" && response.csv)
        await tx.update(outbox).set({ csv: response.csv }).where(selected);
      await update({
        suspended: true,
        deniedVerification: deniedBySender ? batch.verificationId : null,
        ...(response?.kind === "reply" && {
          waitSeconds: response.seconds,
          nextAt: new Date(batch.started + 1000 * response.seconds),
        }),
      });
      await publish(tx, org);
      return "suspended";
    }
    if (!response) {
      const seconds = Math.max(state.waitSeconds, Math.min(3600, 60 * 2 ** Math.min(state.failures, 6)));
      if (!state.incident)
        await tx
          .update(outbox)
          .set({ incident: true })
          .where(and(eq(outbox.organizationId, org), isNull(outbox.answeredAt)));
      await update({ incident: true, failures: state.failures + 1, nextAt: new Date(Date.now() + seconds * 1000) });
      if (!state.failures) await publish(tx, org, ids);
      return "interrupted";
    }
    async function stop(fault: string) {
      await update({ fault });
      await publish(tx, org);
      return "fault" as const;
    }
    if (response.kind === "fault") return stop(response.fault);
    if (response.kind === "absent" || response.kind === "found") {
      const found = response.kind === "found" && response.hash === first.hash;
      if (!found && uncertain?.result?.code === "3000") return stop("Unresolved duplicate");
      if (response.kind === "found" && !found) {
        // A lost correction can leave the last accepted revision visible in the register.
        const [prior] = await tx
          .select({ data: records.data })
          .from(records)
          .innerJoin(
            outbox,
            and(eq(records.organizationId, outbox.organizationId), eq(records.position, outbox.position)),
          )
          .where(
            and(
              eq(records.organizationId, org),
              eq(records.invoiceId, first.id),
              lt(records.position, positions[0]!),
              sql`${outbox.result}->>'status' in ('Correcto','AceptadoConErrores')`,
            ),
          )
          .orderBy(desc(records.revision))
          .limit(1);
        if (prior?.data.hash !== response.hash) return stop("Conflicting record");
      }
      if (response.kind === "absent" && (first.correction === "N" || first.correction === "S"))
        return stop("Missing original");
      await tx
        .update(outbox)
        .set({ uncertain: false, ...(found && { result: response.result, answeredAt: new Date() }) })
        .where(selected);
      const done = found && !batch.remaining;
      await update({
        batchEnd: done ? null : state.batchEnd,
        incident: !done && (state.incident || !!state.lease),
        nextAt: null,
        ...(done && { failures: 0 }),
      });
      await publish(tx, org, ids);
      return found ? "answered" : "absent";
    }
    if (end && batch.exit && response.csv)
      await tx
        .update(activation)
        .set({ notified: true })
        .where(and(eq(activation.organizationId, org), eq(activation.exit, batch.exit)));
    const answers = response.results.map((result, i) => ({
      position: positions[i],
      result,
      duplicate: result.code === "3000",
    }));
    await tx.execute(sql`
      update ${outbox} as pending set result=answer.result, csv=coalesce(${response.csv},pending.csv),
        uncertain=answer.duplicate, answered_at=case when answer.duplicate then null else now() end
      from jsonb_to_recordset(${JSON.stringify(answers)}::jsonb) as answer(position integer, result jsonb, duplicate boolean)
      where pending.organization_id=${org} and pending.position=answer.position and pending.answered_at is null`);
    await update({
      batchEnd: answers.some((a) => a.duplicate) ? positions.at(-1) : null,
      incident: false,
      failures: 0,
      waitSeconds: response.seconds,
      nextAt: new Date(batch.started + 1000 * response.seconds),
    });
    await publish(tx, org, ids);
    return "answered";
  });
}
