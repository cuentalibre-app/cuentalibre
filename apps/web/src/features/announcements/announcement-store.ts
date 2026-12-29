import type { UserAnnouncements } from "@cuentalibre/contracts";
import { createStore } from "@/data/store";
import { sessionState, type SessionState } from "@/features/auth/session";
import { userStore, useUserSettings } from "@/features/settings/user-store";
import { RELEASE_VERSION } from "@/lib/app-version";
import { isNewerVersion, parseVersion } from "@/lib/version";
import { ANNOUNCEMENTS, type Announcement } from "./announcements";

const LATEST = ANNOUNCEMENTS[0];
const VERSIONS = ANNOUNCEMENTS.map((a) => a.version);

/** The window, and the announcement in it (kept while it closes); what the user did with each is saved with their account. */
const shown = createStore<{ open: boolean; announcement: Announcement }>({ open: false, announcement: LATEST });

export const useAnnouncementWindow = shown.use;
export const isAnnouncementOpen = () => shown.get().open;

export function openAnnouncement(version: string) {
  const announcement = ANNOUNCEMENTS.find((a) => a.version === version);
  if (announcement) shown.set({ open: true, announcement });
}

/** Those waiting among the notices, latest first. */
export function useAnnouncementNotices(): Announcement[] {
  const { waiting } = useUserSettings().announcements;
  return ANNOUNCEMENTS.filter((a) => waiting.includes(a.version));
}

/** Whether `version` came after the last one seen, if any: a build rolled back to an older one has nothing new. */
const isUnseen = (version: string, seen: string) => !parseVersion(seen) || isNewerVersion(version, seen);

/**
 * The state once the latest of `versions` (latest first) has been shown: every one the user
 * hadn't seen waits among the notices, but to a newcomer the earlier ones are not news.
 */
export function withLatestSeen(saved: UserAnnouncements, versions: string[], newcomer = false): UserAnnouncements {
  const latest = versions[0];
  if (!latest || !isUnseen(latest, saved.seen)) return saved;
  const unseen = newcomer ? [latest] : versions.filter((v) => isUnseen(v, saved.seen));
  return { seen: latest, waiting: versions.filter((v) => unseen.includes(v) || saved.waiting.includes(v)) };
}

function markLatestSeen(newcomer = false) {
  const saved = userStore.get().announcements;
  const next = withLatestSeen(saved, VERSIONS, newcomer);
  if (next !== saved) void userStore.setAnnouncements(next);
}

export function closeAnnouncement() {
  shown.set({ ...shown.get(), open: false });
  markLatestSeen();
}

/** Removes them from the notices. */
export function dismissAnnouncements(versions: string[]) {
  const { seen, waiting } = userStore.get().announcements;
  void userStore.setAnnouncements({ seen, waiting: waiting.filter((v) => !versions.includes(v)) });
}

/**
 * Pops the latest announcement up when the app opens, the first time after an update. The demo
 * has none, and someone about to take the first-run tour only gets it among the notices.
 */
export function showNewAnnouncement(session: SessionState = sessionState()) {
  if (session !== "connected") return;
  // To review one before it is out, in development and on staging: `/?novedades` opens it whatever its status
  if (!RELEASE_VERSION && new URLSearchParams(window.location.search).has("novedades"))
    return openAnnouncement(LATEST.version);
  const { announcements, tour } = userStore.get();
  if (!isUnseen(LATEST.version, announcements.seen)) return;
  if (tour.status === "pending") markLatestSeen(true);
  else openAnnouncement(LATEST.version);
}
