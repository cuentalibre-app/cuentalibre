import { exitHeader, verifactuToday } from "@cuentalibre/core";
import { activation } from "../db/schema";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client";
import { reportError } from "../error-reporting";
import { logError } from "../errors";
import { verifactuFlow as flow, verifactuRecord as records, verifactuResponse } from "../db/schema";
import { lockOrganization } from "../sync/write";
import { authorize } from "./activation";
import { AuthorityError, denied, type Authority } from "./authority";
import { publish } from "./flow";
import type { RecordData } from "./record";
import { parseResponse } from "./response";
import { queryRecord, submission } from "./xml";

const limit = 1000;
/** The AEAT accepts records generated up to 240 seconds ago; later ones need Incidencia.
 * Stay below that, because sending can take 30 seconds. */
const lateAfter = 180_000;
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
        r.installation !== installation.installation,
    )
  )
    denied();
  return current;
}

/** Mark deliveries uncertain before leaving Postgres. A crash even before the first
 * byte leaves the same recovery path as a lost reply. Never hold a lock over HTTPS. */
async function claim(db: Db, org: string, authority: Authority | null) {
  return db.transaction(async (tx) => {
    await lockOrganization(tx, org);
    const tenant = eq(flow.organizationId, org);
    const [state] = await tx.select().from(flow).where(tenant).for("update");
    if (!state || (state.lockedUntil && state.lockedUntil > new Date())) return;
    const candidates = await tx
      .select({
        incident: records.incident,
        position: records.position,
        data: records.data,
        uncertain: records.uncertain,
        result: records.result,
      })
      .from(records)
      .where(
        and(
          eq(records.organizationId, org),
          isNull(records.answeredAt),
          state.batchEnd === null ? undefined : lte(records.position, state.batchEnd),
        ),
      )
      .orderBy(records.position)
      .limit(limit);
    const started = Date.now();
    const isIncident = (row: (typeof candidates)[number]) =>
      row.incident || started - Date.parse(row.data.generatedAt) > lateAfter;
    // Incidencia belongs to the message header, so do not mix late records with new invoices.
    // A frozen range was sent as one message and stays whole, even if only part of it is late by now.
    const boundary =
      state.batchEnd === null ? candidates.findIndex((row) => isIncident(row) !== isIncident(candidates[0]!)) : -1;
    const pending = boundary < 0 ? candidates : candidates.slice(0, boundary);
    if (
      !pending.length ||
      (state.nextAt && state.nextAt > new Date() && (pending.length < limit || state.batchEnd !== null))
    )
      return;
    // A lost record that voids an invoice just goes out again: the AEAT keeps no trace of one it
    // refused, and refuses the second if it took the first
    const uncertain = pending.find((r) => r.uncertain && !r.data.voids);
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
    const positions = rows.map((r) => r.position);
    if (!uncertain)
      await tx
        .update(records)
        .set({ uncertain: true })
        .where(and(eq(records.organizationId, org), inArray(records.position, positions)));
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
      incident: state.incident || isIncident(pending[0]!),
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
    const selected = and(eq(records.organizationId, org), inArray(records.position, positions));
    const ids = data.map((r) => r.id);
    // Retain validated envelopes only. A malformed or foreign response is never downloadable.
    if (xml && response) {
      await tx.insert(verifactuResponse).values({ id: batch.lease, organizationId: org, positions, xml });
      await tx.update(records).set({ hasResponse: true }).where(selected);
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
        await tx.update(records).set({ csv: response.csv }).where(selected);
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
    const seconds = Math.max(state.waitSeconds, Math.min(3600, 60 * 2 ** Math.min(state.failures, 6)));
    const retry = { failures: state.failures + 1, nextAt: new Date(Date.now() + seconds * 1000) };
    if (!response) {
      if (!state.incident)
        await tx
          .update(records)
          .set({ incident: true })
          .where(and(eq(records.organizationId, org), isNull(records.answeredAt)));
      await update({ incident: true, ...retry });
      if (!state.failures) await publish(tx, org, ids);
      return "interrupted";
    }
    // Nothing in the app can fix these, so the operator hears about each one. Keep trying at the
    // same pace as an outage: the queue moves again once the cause is gone.
    async function stop(fault: string, reported = fault) {
      await update({ fault, ...retry });
      if (state.fault !== fault) {
        await publish(tx, org);
        const error = new Error(`VERI*FACTU delivery fault: ${reported}`);
        logError("VERI*FACTU:", error);
        reportError(error);
      }
      return "fault" as const;
    }
    // The AEAT's text can carry tax IDs: report its code only
    if (response.kind === "fault") return stop(response.fault, response.fault.match(/\b\d{4}\b/)?.[0] ?? "no code");
    // Every pending invoice showed the fault
    const recovered = async () => {
      if (state.fault) await publish(tx, org);
    };
    if (response.kind !== "reply") {
      const found = response.kind === "found" && response.hash === first.hash;
      const other = response.kind !== "absent" && !found;
      // The AEAT refused this invoice because another one holds its number and date. Asking again
      // won't change that, so it ends as rejected and the rest of the queue moves on.
      const taken = other && !first.correction && uncertain?.result?.code === "3000";
      if (!found && !taken && uncertain?.result?.code === "3000") return stop("Unresolved duplicate");
      // An original whose number is taken goes out again, for the AEAT to refuse it as a duplicate
      if (other && first.correction) {
        // A lost correction can leave the last accepted revision visible in the register.
        const [prior] = await tx
          .select({ data: records.data })
          .from(records)
          .where(
            and(
              eq(records.organizationId, org),
              eq(records.invoiceId, first.id),
              lt(records.position, positions[0]!),
              sql`${records.result}->>'status' in ('Correcto','AceptadoConErrores')`,
            ),
          )
          .orderBy(desc(records.revision))
          .limit(1);
        if (response.kind !== "found" || prior?.data.hash !== response.hash) return stop("Conflicting record");
      }
      if (response.kind === "absent" && (first.correction === "N" || first.correction === "S"))
        return stop("Missing original");
      const answered = found || taken;
      await tx
        .update(records)
        .set({
          uncertain: false,
          ...(found && { result: response.result }),
          ...(answered && { answeredAt: new Date() }),
        })
        .where(selected);
      const done = answered && !batch.remaining;
      await update({
        batchEnd: done ? null : state.batchEnd,
        incident: !done && (state.incident || !!state.lease),
        nextAt: null,
        ...(done && { failures: 0 }),
        ...(answered && { fault: null }),
      });
      if (answered) await recovered();
      await publish(tx, org, ids);
      return answered ? "answered" : "absent";
    }
    if (end && batch.exit && response.csv)
      await tx
        .update(activation)
        .set({ notified: true })
        .where(and(eq(activation.organizationId, org), eq(activation.exit, batch.exit)));
    const answers = response.results.map((result, i) => ({
      position: positions[i],
      result,
      // Expected when voiding: the number is another invoice's
      duplicate: result.code === "3000" && !data[i]!.voids,
    }));
    await tx.execute(sql`
      update ${records} as pending set result=answer.result, csv=coalesce(${response.csv},pending.csv),
        uncertain=answer.duplicate, answered_at=case when answer.duplicate then null else now() end
      from jsonb_to_recordset(${JSON.stringify(answers)}::jsonb) as answer(position integer, result jsonb, duplicate boolean)
      where pending.organization_id=${org} and pending.position=answer.position and pending.answered_at is null`);
    await update({
      batchEnd: answers.some((a) => a.duplicate) ? positions.at(-1) : null,
      incident: false,
      fault: null,
      failures: 0,
      waitSeconds: response.seconds,
      nextAt: new Date(batch.started + 1000 * response.seconds),
    });
    await recovered();
    await publish(tx, org, ids);
    return "answered";
  });
}
