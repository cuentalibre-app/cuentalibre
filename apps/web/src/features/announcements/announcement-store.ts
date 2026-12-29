import type { UserAnnouncement } from "@cuentalibre/contracts";
import { createStore } from "@/data/store";
import { sessionState, type SessionState } from "@/features/auth/session";
import { userStore, useUserSettings } from "@/features/settings/user-store";
import { RELEASE_VERSION } from "@/lib/app-version";
import { ANNOUNCEMENT } from "./announcements";

/** Whether the window is on screen; what the user did with it is kept with their account. */
const open = createStore(false);

export const useAnnouncementOpen = open.use;
export const isAnnouncementOpen = open.get;
export const openAnnouncement = () => open.set(true);

/** Closed but not dismissed: it waits among the notices. */
export function useAnnouncementNotice() {
  const { announcement } = useUserSettings();
  return announcement.version === ANNOUNCEMENT.version && announcement.status === "closed";
}

function save(status: UserAnnouncement["status"]) {
  open.set(false);
  const saved = userStore.get().announcement;
  if (saved.version === ANNOUNCEMENT.version && saved.status === status) return;
  void userStore.setAnnouncement({ version: ANNOUNCEMENT.version, status });
}

export const closeAnnouncement = () => save("closed");
export const dismissAnnouncement = () => save("dismissed");

/**
 * Pops the announcement up when the app opens, the first time after an update. The demo has
 * none, and to someone who is about to take the first-run tour nothing is news.
 */
export function showNewAnnouncement(session: SessionState = sessionState()) {
  if (session !== "connected") return;
  // To review one before it is out, in development and on staging: `/?novedades` opens it whatever its status
  if (!RELEASE_VERSION && new URLSearchParams(window.location.search).has("novedades")) return openAnnouncement();
  const { announcement, tour } = userStore.get();
  if (announcement.version === ANNOUNCEMENT.version) return;
  if (tour.status === "pending") dismissAnnouncement();
  else openAnnouncement();
}
