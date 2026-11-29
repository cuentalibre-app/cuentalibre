import { trialEndOf } from "./plan";

/** The emails owners get before their free trial ends, earliest first, with how long before. */
export const TRIAL_NOTICES = ["7d", "1d"] as const;
export type TrialNotice = (typeof TRIAL_NOTICES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;
const NOTICE_LEAD_MS: Record<TrialNotice, number> = { "7d": 7 * DAY_MS, "1d": DAY_MS };

/** How long before the trial ends the first notice comes. */
export const FIRST_TRIAL_NOTICE_MS = NOTICE_LEAD_MS["7d"];

/**
 * The trial notice to send now to an organization with no subscription, given those
 * already sent, or null. Only the latest one due goes out, so a missed notice is skipped
 * instead of sent right before the next, and none once the trial is over.
 */
export function trialNoticeDue(
  organization: { createdAt: Date },
  sent: readonly TrialNotice[],
  now = new Date(),
): TrialNotice | null {
  const trialEnd = trialEndOf(organization).getTime();
  if (now.getTime() >= trialEnd) return null;
  const due = TRIAL_NOTICES.filter((notice) => now.getTime() >= trialEnd - NOTICE_LEAD_MS[notice]).at(-1);
  return due && !sent.includes(due) ? due : null;
}
