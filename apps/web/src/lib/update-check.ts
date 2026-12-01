import { useEffect, useSyncExternalStore } from "react";
import { SITE_URL } from "@/components/legal-links";
import { RELEASE_VERSION } from "./app-version";
import { isNewerVersion } from "./version";

/** The latest release, which the site writes from CHANGELOG.md each time a version is published. */
export const LATEST_VERSION_URL = "https://cuentalibre.es/version.json";
/** How self-hosters update, for the notice that a new version is out. */
export const UPDATE_GUIDE_URL = "https://cuentalibre.es/docs/instalar#actualizar";

const STORAGE_KEY = "cuentalibre:latest-version";
const DAY = 24 * 60 * 60 * 1000;

/** Only a self-hosted release looks for a newer one: Cloud is updated for its users, and development builds have no version. */
export const CAN_CHECK_UPDATES = !SITE_URL && !!RELEASE_VERSION;
/** The owner turns off the daily check by building with `CUENTALIBRE_UPDATE_CHECK=off`; the button still checks. */
const DAILY_CHECK = CAN_CHECK_UPDATES && import.meta.env.VITE_UPDATE_CHECK !== "off";

interface State {
  latest?: string;
  checkedAt?: number;
  status: "idle" | "checking" | "error";
}

function load(): State {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (stored && typeof stored === "object" && "latest" in stored && "checkedAt" in stored) {
      const { latest, checkedAt } = stored;
      if (typeof latest === "string" && typeof checkedAt === "number") return { latest, checkedAt, status: "idle" };
    }
  } catch {
    // Unreadable storage: check again
  }
  return { status: "idle" };
}

let state: State = load();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const set = (next: State) => {
  state = next;
  for (const listener of listeners) listener();
};

/** Asks the site for the latest release and remembers it, so the next screens don't ask again. */
export async function checkForUpdate() {
  if (state.status === "checking") return;
  set({ ...state, status: "checking" });
  try {
    const response = await fetch(LATEST_VERSION_URL, { cache: "no-store" });
    const body: unknown = response.ok ? await response.json() : null;
    const latest = body && typeof body === "object" && "version" in body ? body.version : undefined;
    if (typeof latest !== "string") throw new Error(`No version in ${LATEST_VERSION_URL}`);
    const checkedAt = Date.now();
    set({ latest, checkedAt, status: "idle" });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ latest, checkedAt }));
    } catch {
      // Storage can be unavailable; the answer then lasts until reload
    }
  } catch {
    set({ ...state, status: "error" });
  }
}

// One automatic try per page load, so an offline server doesn't ask on every screen
let triedThisLoad = false;

/** Whether a newer release is out, checking once a day on its own when this build can. */
export function useUpdate() {
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (!DAILY_CHECK || triedThisLoad) return;
    if (state.checkedAt && Date.now() - state.checkedAt < DAY) return;
    triedThisLoad = true;
    void checkForUpdate();
  }, []);

  const available =
    CAN_CHECK_UPDATES && current.latest && isNewerVersion(current.latest, RELEASE_VERSION!) ? current.latest : undefined;
  return {
    /** The newer release, if there is one. */
    available,
    /** Checked, and this is the latest release. */
    upToDate: CAN_CHECK_UPDATES && current.checkedAt !== undefined && !available && current.status === "idle",
    status: current.status,
    check: checkForUpdate,
  };
}
