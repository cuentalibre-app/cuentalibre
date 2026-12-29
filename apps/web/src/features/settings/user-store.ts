import {
  DEFAULT_LIST_PREFERENCES,
  DEFAULT_USER_ANNOUNCEMENT,
  type ListPreferences,
  type NotificationPrefs,
  type TourStatus,
  type UserAccess,
  type UserAnnouncement,
  type UserProfile,
  type UserTour,
} from "@cuentalibre/contracts";
import type { SettingsSection } from "@/data/commands";
import { createStore } from "@/data/store";
import { syncMe } from "@/data/sync";
import { initialNotificationPrefs, initialUserAccess, initialUserProfile, initialUserTour } from "@/mocks/user";

/** The signed-in user's own settings. */
export interface UserSettings {
  profile: UserProfile;
  notifications: NotificationPrefs;
  access: UserAccess;
  tour: UserTour;
  /** The last version announcement closed or dismissed. */
  announcement: UserAnnouncement;
  /** The filters the quote and delivery note lists open with. */
  lists: ListPreferences;
}

const user = createStore<UserSettings>({
  profile: initialUserProfile,
  notifications: initialNotificationPrefs,
  access: initialUserAccess,
  tour: initialUserTour,
  announcement: DEFAULT_USER_ANNOUNCEMENT,
  lists: DEFAULT_LIST_PREFERENCES,
});

/** Whether the account's email is verified; the demo's is. The API changes it, not commands. */
const emailVerification = createStore({ verified: true });

// Signed in, the profile (with its picture), tour, list filters and emails wanted are the account's.
syncMe(({ user: account, settings }) => {
  user.set({
    ...user.get(),
    profile: { ...settings.userProfile, email: account.email, avatarUrl: settings.userProfile.avatarUrl ?? null },
    tour: settings.userTour,
    announcement: settings.userAnnouncement,
    lists: settings.listPreferences,
    notifications: settings.notificationPrefs,
  });
  emailVerification.set({ verified: account.emailVerified });
});

export function useUserSettings(): UserSettings {
  return user.use();
}

const SECTIONS = {
  profile: "userProfile",
  notifications: "notificationPrefs",
  access: "userAccess",
  tour: "userTour",
  announcement: "userAnnouncement",
  lists: "listPreferences",
} satisfies Record<keyof UserSettings, SettingsSection>;

function save<K extends keyof UserSettings>(key: K, value: UserSettings[K]) {
  return user.write({ ...user.get(), [key]: value }, [{ type: "saveSettings", section: SECTIONS[key], data: value }]);
}

export const userStore = {
  get: user.get,
  /**
   * Sends the picture only when it changed: the API keeps it otherwise, so a page opened
   * before the picture changed elsewhere doesn't bring the old one back.
   */
  updateProfile: (profile: UserProfile) => {
    const { avatarUrl, ...rest } = profile;
    const data = avatarUrl === user.get().profile.avatarUrl ? rest : profile;
    return user.write({ ...user.get(), profile }, [{ type: "saveSettings", section: "userProfile", data }]);
  },
  updateNotifications: (notifications: NotificationPrefs) => save("notifications", notifications),
  updateAccess: (changes: Partial<UserAccess>) => save("access", { ...user.get().access, ...changes }),
  setTourStatus: (status: TourStatus) => save("tour", { status }),
  setAnnouncement: (announcement: UserAnnouncement) => save("announcement", announcement),
  updateListPreferences: (lists: ListPreferences) => save("lists", lists),
  /** The user verified `email` with a code, maybe switching to it. */
  emailVerified: (email: string) => {
    user.set({ ...user.get(), profile: { ...user.get().profile, email } });
    emailVerification.set({ verified: true });
  },
};

export const useEmailVerified = () => emailVerification.use().verified;

/** "Lucía Martín Ortega". */
export const userFullName = (profile: UserProfile) =>
  [profile.firstName, profile.lastName]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");
