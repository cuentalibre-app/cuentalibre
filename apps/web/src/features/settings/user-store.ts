import {
  DEFAULT_LIST_PREFERENCES,
  DEFAULT_USER_ANNOUNCEMENTS,
  type ListPreferences,
  type NotificationPrefs,
  type TourStatus,
  type UserAccess,
  type UserAnnouncements,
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
  /** The version announcements seen and still among the notices. */
  announcements: UserAnnouncements;
  /** The filters the quote and delivery note lists open with. */
  lists: ListPreferences;
}

const user = createStore<UserSettings>({
  profile: initialUserProfile,
  notifications: initialNotificationPrefs,
  access: initialUserAccess,
  tour: initialUserTour,
  announcements: DEFAULT_USER_ANNOUNCEMENTS,
  lists: DEFAULT_LIST_PREFERENCES,
});

/** Whether the account's email is verified; the demo's is. The API changes it, not commands. */
const emailVerification = createStore({ verified: true });

let signedInAs: string | null = null;

/** Who is signed in and to which organization, to keep what the browser stores apart; null in the demo. */
export const accountKey = () => signedInAs;

// Signed in, the profile (with its picture), tour, list filters and emails wanted are the account's.
syncMe(({ user: account, activeOrganizationId, settings }) => {
  signedInAs = `${account.id}|${activeOrganizationId}`;
  user.set({
    ...user.get(),
    profile: { ...settings.userProfile, email: account.email, avatarUrl: settings.userProfile.avatarUrl ?? null },
    tour: settings.userTour,
    announcements: settings.userAnnouncements,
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
  announcements: "userAnnouncements",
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
  setAnnouncements: (announcements: UserAnnouncements) => save("announcements", announcements),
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
