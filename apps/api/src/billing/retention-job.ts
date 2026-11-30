import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { deletionNotice, membership, organization, subscription, trialNotice, user } from "../db/schema";
import {
  deletionNoticeEmail,
  organizationDeletedEmail,
  sendInBackground,
  trialEndedEmail,
  trialEndingEmail,
} from "../email/account-emails";
import type { Mailer } from "../email/mailer";
import { reportError } from "../error-reporting";
import { cleanUpDeleted, deleteOrganizations } from "../organization-deletion";
import type { FileStorage } from "../storage";
import type { Billing } from ".";
import { firstChargeOf, TRIAL_DAYS, trialEndOf } from "./plan";
import { addMonths, READ_ONLY_MONTHS, readOnlySince, retentionStep, type DeletionNotice } from "./retention";
import { FIRST_TRIAL_NOTICE_MS, TRIAL_ENDED_NOTICE_MS, trialNoticeDue } from "./trial-notice";
import { logError } from "../errors";

export interface RetentionDeps {
  db: Db;
  storage: FileStorage;
  billing: Billing;
  /** The mailer for account emails. Without one no notice goes out, so nothing is ever deleted. */
  mailer: Mailer | null;
  webOrigin: string;
}

const REQUEST = { method: "JOB", route: "retention" };
const DAY_MS = 24 * 60 * 60 * 1000;

/** Stripe statuses that charge or will charge: Stripe itself warns those owners. */
const notPaying = sql`coalesce(${subscription.status}, '') not in ('active', 'trialing', 'past_due')`;

/**
 * Sends the trial and deletion notices that are due and deletes the organizations whose
 * time is up. Safe to run often and from several processes: each organization is handled
 * under its own lock, and a notice is stored only once it was sent, so a failure retries
 * it on the next run.
 */
export async function runRetention(deps: RetentionDeps, now = new Date()) {
  await runTrialNotices(deps, now);
  // Only organizations whose first notice may be due: read-only at least 6 months, which
  // takes at least a trial plus 6 months from their creation
  const cutoff = new Date(addMonths(now, 6 - READ_ONLY_MONTHS).getTime() - TRIAL_DAYS * DAY_MS);
  const candidates = await deps.db
    .select({ id: organization.id })
    .from(organization)
    .leftJoin(subscription, eq(subscription.organizationId, organization.id))
    .where(and(lte(organization.createdAt, cutoff), notPaying));
  for (const { id } of candidates) {
    await handle(deps, id, now).catch((error: unknown) => {
      logError(`Retention of organization ${id} failed:`, error);
      reportError(error, REQUEST);
    });
  }
}

async function handle(deps: RetentionDeps, organizationId: string, now: Date) {
  const result = await deps.db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${organizationId}, 2))`);
    // Read again under the lock: a webhook may have just renewed it
    const [org] = await tx
      .select({
        name: organization.name,
        createdAt: organization.createdAt,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
      })
      .from(organization)
      .leftJoin(subscription, eq(subscription.organizationId, organization.id))
      .where(eq(organization.id, organizationId))
      .for("update", { of: organization });
    if (!org) return null;
    const since = readOnlySince(org, org, now);
    if (!since) return null;

    const sent = await tx
      .select({ notice: deletionNotice.notice, sentAt: deletionNotice.sentAt })
      .from(deletionNotice)
      .where(and(eq(deletionNotice.organizationId, organizationId), eq(deletionNotice.readOnlySince, since)));
    const step = retentionStep(
      since,
      Object.fromEntries(sent.map((row) => [row.notice, row.sentAt])) as Partial<Record<DeletionNotice, Date>>,
      now,
    );

    if (step.action === "delete") {
      // Read before the rows go, to tell them once it's done
      const owners = await ownerEmails(tx, organizationId);
      return { deleted: await deleteOrganizations(tx, [organizationId]), owners, name: org.name };
    }
    if (step.action === "notify" && deps.mailer) {
      const owners = await ownerEmails(tx, organizationId);
      if (!owners.length) return null;
      await deps.mailer.send(
        deletionNoticeEmail(
          owners,
          { name: org.name, readOnlySince: since, deleteAt: step.deleteAt },
          step.notice,
          deps.webOrigin,
        ),
      );
      await tx
        .insert(deletionNotice)
        .values({ organizationId, readOnlySince: since, notice: step.notice, sentAt: now });
    }
    return null;
  });
  if (result) {
    console.log(`Deleted organization ${organizationId} after ${READ_ONLY_MONTHS} months read-only`);
    if (deps.mailer && result.owners.length)
      sendInBackground(deps.mailer, organizationDeletedEmail(result.owners, { name: result.name }));
    await cleanUpDeleted(result.deleted, deps.storage, deps.billing, REQUEST);
  }
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The emails of an organization's owners. */
export const ownerEmails = async (tx: Tx | Db, organizationId: string) =>
  (
    await tx
      .select({ email: user.email })
      .from(membership)
      .innerJoin(user, eq(user.id, membership.userId))
      .where(and(eq(membership.organizationId, organizationId), eq(membership.role, "owner")))
  ).map((row) => row.email);

/**
 * Warns the owners of organizations in their last trial week that have not subscribed, and
 * tells them when it has ended. Those that subscribed during the trial get Stripe's own
 * reminder instead.
 */
async function runTrialNotices(deps: RetentionDeps, now: Date) {
  if (!deps.mailer) return;
  const trialStart = new Date(now.getTime() - TRIAL_DAYS * DAY_MS);
  const candidates = await deps.db
    .select({ id: organization.id })
    .from(organization)
    .leftJoin(subscription, eq(subscription.organizationId, organization.id))
    .where(
      and(
        gt(organization.createdAt, new Date(trialStart.getTime() - TRIAL_ENDED_NOTICE_MS)),
        lte(organization.createdAt, new Date(trialStart.getTime() + FIRST_TRIAL_NOTICE_MS)),
        notPaying,
      ),
    );
  for (const { id } of candidates) {
    await notifyTrial(deps, deps.mailer, id, now).catch((error: unknown) => {
      logError(`Trial notice of organization ${id} failed:`, error);
      reportError(error, REQUEST);
    });
  }
}

async function notifyTrial(deps: RetentionDeps, mailer: Mailer, organizationId: string, now: Date) {
  await deps.db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${organizationId}, 2))`);
    // Read again under the lock: the owner may have just subscribed
    const [org] = await tx
      .select({
        name: organization.name,
        createdAt: organization.createdAt,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
      })
      .from(organization)
      .leftJoin(subscription, eq(subscription.organizationId, organization.id))
      .where(eq(organization.id, organizationId));
    if (!org || ["active", "trialing", "past_due"].includes(org.status ?? "")) return;

    const sent = await tx
      .select({ notice: trialNotice.notice })
      .from(trialNotice)
      .where(eq(trialNotice.organizationId, organizationId));
    const notice = trialNoticeDue(
      org,
      sent.map((row) => row.notice),
      now,
    );
    if (!notice) return;
    const owners = await ownerEmails(tx, organizationId);
    if (!owners.length) return;
    const trialEnd = trialEndOf(org);
    if (notice === "ended") {
      const since = readOnlySince(org, org, now);
      if (!since) return;
      await mailer.send(
        trialEndedEmail(
          owners,
          { name: org.name, trialEnd: since, deleteAt: addMonths(since, READ_ONLY_MONTHS) },
          deps.webOrigin,
        ),
      );
    } else {
      await mailer.send(
        trialEndingEmail(
          owners,
          { name: org.name, trialEnd, chargesAtTrialEnd: firstChargeOf(org, now) !== null },
          notice,
          deps.webOrigin,
          now,
        ),
      );
    }
    await tx.insert(trialNotice).values({ organizationId, notice, sentAt: now });
  });
}

/** Runs `runRetention` every hour in the background. Returns a function that stops it. */
export function startRetention(deps: RetentionDeps, intervalMs = 60 * 60 * 1000): () => Promise<void> {
  let stopped = false;
  let running = Promise.resolve();
  const tick = () => {
    if (stopped) return;
    running = runRetention(deps)
      .catch((error: unknown) => {
        logError("Retention:", error);
        reportError(error, REQUEST);
      })
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, intervalMs);
      });
  };
  let timer = setTimeout(tick, 60_000);
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}
