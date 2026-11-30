import { trialEndOf } from "./plan";

/** The emails owners get before their free trial ends, earliest first, and the one when it has ended. */
export const TRIAL_NOTICES = ["7d", "1d", "ended"] as const;
export type TrialNotice = (typeof TRIAL_NOTICES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;
const NOTICE_LEAD_MS = { "7d": 7 * DAY_MS, "1d": DAY_MS };

/**
 * How long after the trial ends its last notice may still go out. Past it, as for
 * organizations whose trial ended before this notice existed, none does.
 */
export const TRIAL_ENDED_NOTICE_MS = 3 * DAY_MS;

/** How long before the trial ends the first notice comes. */
export const FIRST_TRIAL_NOTICE_MS = NOTICE_LEAD_MS["7d"];

/**
 * The trial notice to send now to an organization with no subscription, given those
 * already sent, or null. Only the latest one due goes out, so a missed notice is skipped
 * instead of sent right before the next; once the trial is over, only "ended", for a few days.
 */
export function trialNoticeDue(
  organization: { createdAt: Date },
  sent: readonly TrialNotice[],
  now = new Date(),
): TrialNotice | null {
  const trialEnd = trialEndOf(organization).getTime();
  if (now.getTime() >= trialEnd)
    return now.getTime() < trialEnd + TRIAL_ENDED_NOTICE_MS && !sent.includes("ended") ? "ended" : null;
  const due = (["7d", "1d"] as const).filter((notice) => now.getTime() >= trialEnd - NOTICE_LEAD_MS[notice]).at(-1);
  return due && !sent.includes(due) ? due : null;
}
