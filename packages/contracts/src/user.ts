import { z } from "zod";
import { isoDate } from "./common";
import { membershipSchema } from "./organizations";

export const genderSchema = z.enum(["", "male", "female"]);
export type Gender = z.infer<typeof genderSchema>;

/** Longest picture the API takes: a 256px square photo as a data URL takes some 20 KB. */
export const AVATAR_MAX_CHARS = 200_000;

/**
 * A profile picture as saved: a small JPEG, PNG or WebP as a data URL (the app shrinks the
 * chosen image to a 256px square). Nothing loads from elsewhere, so it always shows.
 */
export const avatarUploadSchema = z
  .string()
  .max(AVATAR_MAX_CHARS)
  .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/);

export const userProfileSchema = z.object({
  /** Contact and sign-in email; changed through support, not on the profile page. */
  email: z.email(),
  /** The account's picture as stored (a saved data URL, or Google's address); null without one. */
  avatarUrl: z.string().nullable(),
  firstName: z.string(),
  lastName: z.string(),
  /** ISO date (yyyy-mm-dd); empty when not given. */
  birthDate: z.string(),
  phone: z.string(),
  gender: genderSchema,
});
export type UserProfile = z.infer<typeof userProfileSchema>;

/**
 * The emails the user chose to get. Service emails (sign-in codes, trial and deletion
 * notices) are part of the contract and always arrive; promotional ones need consent.
 */
export const notificationPrefsSchema = z.object({
  /** News and offers about cuentalibre, sent from the newsletter service; off until the user opts in. */
  promosByEmail: z.boolean(),
});
export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = { promosByEmail: false };

/** How the first-run tour went: it shows by itself while "pending", and never again once finished or skipped. */
export const tourStatusSchema = z.enum(["pending", "finished", "skipped"]);
export type TourStatus = z.infer<typeof tourStatusSchema>;

export const userTourSchema = z.object({ status: tourStatusSchema });
export type UserTour = z.infer<typeof userTourSchema>;

/** A version as announced: `1.7.0`. */
const announcedVersionSchema = z.string().regex(/^\d{1,4}(\.\d{1,4}){2}$/);

/** What the user has done with the version announcements. */
export const userAnnouncementsSchema = z.object({
  /** The latest one they were shown; empty before the first. */
  seen: announcedVersionSchema.or(z.literal("")),
  /** Those waiting among the notices until the user removes them. */
  waiting: z.array(announcedVersionSchema).max(10),
});
export type UserAnnouncements = z.infer<typeof userAnnouncementsSchema>;

export const DEFAULT_USER_ANNOUNCEMENTS: UserAnnouncements = { seen: "", waiting: [] };

/** Filters a list of quotes or delivery notes opens with; the user can still clear them. */
export const listFilterDefaultsSchema = z.object({
  /** "open" hides the documents already invoiced or rejected. */
  status: z.enum(["all", "open"]),
  /** "month" shows only the documents issued this month. */
  date: z.enum(["all", "month"]),
});
export type ListFilterDefaults = z.infer<typeof listFilterDefaultsSchema>;

export const listPreferencesSchema = z.object({
  quote: listFilterDefaultsSchema,
  deliveryNote: listFilterDefaultsSchema,
});
export type ListPreferences = z.infer<typeof listPreferencesSchema>;

export const DEFAULT_LIST_PREFERENCES: ListPreferences = {
  quote: { status: "all", date: "all" },
  deliveryNote: { status: "all", date: "all" },
};

export const linkedProviderSchema = z.enum(["google", "apple"]);
export type LinkedProvider = z.infer<typeof linkedProviderSchema>;

export const userAccessSchema = z.object({
  /** When the password was last changed (ISO date). */
  passwordChangedAt: z.string(),
  twoFactor: z.boolean(),
  /** Linked sign-in accounts and the email of each. */
  linked: z.partialRecord(linkedProviderSchema, z.string()),
});
export type UserAccess = z.infer<typeof userAccessSchema>;

/**
 * The signed-in user's own settings as the server stores them, one document per
 * section. The profile leaves out the email, which belongs to the account; its
 * picture is the account's too (Better Auth's `image`), so other screens show it.
 */
export const userSettingsSchema = z.object({
  userProfile: z.object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().max(200),
    birthDate: isoDate.or(z.literal("")),
    phone: z.string().max(40),
    gender: genderSchema,
    /** Null removes the picture; left out, it stays as it is. */
    avatarUrl: avatarUploadSchema.nullable().optional(),
  }),
  userTour: userTourSchema,
  userAnnouncements: userAnnouncementsSchema,
  listPreferences: listPreferencesSchema,
  notificationPrefs: notificationPrefsSchema,
});
export type UserSettings = z.infer<typeof userSettingsSchema>;

export const userSettingsSectionSchema = userSettingsSchema.keyof();
export type UserSettingsSection = z.infer<typeof userSettingsSectionSchema>;

/** The signed-in user, the organizations they belong to and their own settings (`GET /v1/me`). */
export const meSchema = z.object({
  user: z.object({
    id: z.uuid(),
    name: z.string(),
    email: z.email(),
    /** Users who sign up with Google come verified. */
    emailVerified: z.boolean(),
    /** False for people who only sign in with Google. */
    hasPassword: z.boolean(),
    /** When the password was last set; null without one. */
    passwordChangedAt: z.iso.datetime().nullable(),
  }),
  activeOrganizationId: z.uuid().nullable(),
  memberships: z.array(membershipSchema),
  settings: userSettingsSchema.extend({
    /** The picture is whatever the account holds: Google's address, or one saved before the rules changed. */
    userProfile: userSettingsSchema.shape.userProfile.extend({ avatarUrl: z.string().nullable() }),
  }),
});
export type Me = z.infer<typeof meSchema>;
