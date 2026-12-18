import { t } from "@/i18n";
import { demoSignInMethods } from "@/mocks/sign-in-methods";
import { newId } from "@cuentalibre/core";
import type { BillingPeriod, SyncCommand } from "@cuentalibre/contracts";
import { API_URL, ONBOARDING_PATH, RESET_PASSWORD_PATH, SIGN_UP_PATH, sessionState, signInPath } from "./session";

/** Better Auth rejected the request; `code` says why. */
export class AuthError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function post<R>(path: string, body: unknown): Promise<R> {
  const response = await fetch(`${API_URL}/v1/auth${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as { code?: string } | null;
  if (!response.ok) throw new AuthError(data?.code ?? `HTTP_${response.status}`);
  return data as R;
}

async function get<R>(path: string): Promise<R> {
  const response = await fetch(`${API_URL}/v1/auth${path}`, { credentials: "include" });
  const data = (await response.json().catch(() => null)) as { code?: string } | null;
  if (!response.ok) throw new AuthError(data?.code ?? `HTTP_${response.status}`);
  return data as R;
}

export const signIn = (email: string, password: string) => post("/sign-in/email", { email, password });

/** On instances that send email, the API also sends a code to verify it. */
export const signUp = (name: string, email: string, password: string) =>
  post("/sign-up/email", { name, email, password });

/** Sends the signed-in user a new code to verify their email; the previous one stops working. */
export const sendVerificationEmail = (email: string) => post("/send-verification-email", { email });

/** Verifies the email with the code sent to it. Each code allows three tries. */
export const verifyEmail = (email: string, otp: string) => post("/email-otp/verify-email", { email, otp });

/** Sends a code to `newEmail`, to switch the account to it; nothing arrives if it has an account already. */
export const requestEmailChange = (newEmail: string) => post("/email-otp/request-email-change", { newEmail });

/** Switches the account to `newEmail`, verified, with the code sent to it. */
export const changeEmail = (newEmail: string, otp: string) => post("/email-otp/change-email", { newEmail, otp });

/** Emails a link to choose a new password, if the email has an account; the answer is the same either way. */
export const requestPasswordReset = (email: string) =>
  post("/request-password-reset", { email, redirectTo: `${window.location.origin}${RESET_PASSWORD_PATH}` });

/** Sets the new password with the token from the emailed link; every session ends. */
export const resetPassword = (token: string, newPassword: string) => post("/reset-password", { token, newPassword });

/** Changes the signed-in user's password, checking the current one; sessions on other devices end. */
export const changePassword = (currentPassword: string, newPassword: string) =>
  post("/change-password", { currentPassword, newPassword, revokeOtherSessions: true });

/**
 * Goes to Google to sign in, creating the user if there is none: both screens
 * say that accepts the terms. New users go on to onboarding; Google brings
 * people back to the screen they came from if it fails. Signing in comes back to `returnPath`.
 */
export async function signInWithGoogle(intent: "sign-in" | "sign-up", returnPath = "/") {
  const origin = window.location.origin;
  const { url } = await post<{ url: string }>("/sign-in/social", {
    provider: "google",
    callbackURL: `${origin}${returnPath}`,
    newUserCallbackURL: `${origin}${ONBOARDING_PATH}`,
    errorCallbackURL: `${origin}${intent === "sign-up" ? SIGN_UP_PATH : signInPath({ back: returnPath })}`,
    requestSignUp: true,
  });
  window.location.assign(url);
}

/** A way the signed-in user can sign in: `credential` (email and password) or a provider such as `google`. */
export interface LinkedAccount {
  id: string;
  providerId: string;
}

export const linkedAccounts = () => get<LinkedAccount[]>("/list-accounts");

/**
 * Goes to Google to link it to the signed-in user, who has proven they own the
 * account with their password; Google must use the same email. Comes back to
 * `returnPath`, with `?vinculada=google` or `?error=`.
 */
export async function linkGoogle(returnPath: string) {
  const origin = window.location.origin;
  const { url } = await post<{ url: string }>("/link-social", {
    provider: "google",
    callbackURL: `${origin}${returnPath}?vinculada=google`,
    errorCallbackURL: `${origin}${returnPath}`,
  });
  window.location.assign(url);
}

/** Better Auth refuses to unlink the user's only way in. */
export const unlinkAccount = (accountId: string) => post("/unlink-account", { accountId });

/**
 * What this instance offers besides email and password: Google, and email
 * (verifying it, resetting a forgotten password); whether it charges for its
 * plan (cuentalibre Cloud); whether it reads received invoices with AI;
 * whether it has the AI help chat; whether it sends news by email to those
 * who ask. Nothing extra if the API can't say.
 */
export interface SignInMethods {
  localCertificates?: boolean;
  google: boolean;
  email: boolean;
  billing: boolean;
  ai: boolean;
  chat: boolean;
  newsletter: boolean;
}

let methods: Promise<SignInMethods> | undefined;

/** Asked once per load: several parts of a screen want it. */
export const signInMethods = (): Promise<SignInMethods> =>
  sessionState() === "demo" ? Promise.resolve(demoSignInMethods) : (methods ??= fetchSignInMethods());

async function fetchSignInMethods(): Promise<SignInMethods> {
  try {
    const response = await fetch(`${API_URL}/v1/sign-in-methods`);
    if (response.ok) return (await response.json()) as SignInMethods;
  } catch {
    // Unreachable API: the screen still offers email and password.
  }
  methods = undefined;
  return { google: false, email: false, billing: false, ai: false, chat: false, newsletter: false };
}

export const signOut = () => post("/sign-out", {});

/**
 * The signed-in user; `hasPassword` is false for people who only sign in with
 * Google, who come verified, and then `passwordChangedAt` is null.
 */
export async function currentUser() {
  const response = await fetch(`${API_URL}/v1/me`, { credentials: "include" });
  if (!response.ok) throw new AuthError(`HTTP_${response.status}`);
  const { user } = (await response.json()) as {
    user: { email: string; emailVerified: boolean; hasPassword: boolean; passwordChangedAt: string | null };
  };
  return user;
}

/**
 * Gives a password to a user who only signs in with Google, who then can also
 * sign in with their email. Needs a session started in the last ten minutes.
 */
export async function createPassword(newPassword: string) {
  const response = await fetch(`${API_URL}/v1/me/password`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ newPassword }),
  });
  if (response.ok) return;
  const data = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
  throw new AuthError(data?.error?.code ?? `HTTP_${response.status}`);
}

/**
 * Deletes the account for good, after checking the password (or, for users
 * without one, that they signed in recently); the session ends with it.
 */
export async function deleteAccount(password?: string) {
  const response = await fetch(`${API_URL}/v1/me`, {
    method: "DELETE",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (response.ok) return;
  const data = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
  throw new AuthError(data?.error?.code ?? `HTTP_${response.status}`);
}

/** Creates the user's organization, which becomes the session's active one. */
export const createOrganization = (name: string) => post("/organization/create", { name, slug: slugFor(name) });

/** Saves settings of the session's active organization before the app, and its data layer, loads. */
export async function saveSettings(commands: SyncCommand[]) {
  const response = await fetch(`${API_URL}/v1/commands`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ commands }),
  });
  if (!response.ok) throw new AuthError(`HTTP_${response.status}`);
}

/** A Stripe Checkout page to pay for the new business, from the welcome steps; it comes back to the app. */
export async function startCheckout(period: BillingPeriod) {
  const response = await fetch(`${API_URL}/v1/billing/checkout`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ period, returnTo: "app" }),
  });
  if (!response.ok) throw new AuthError(`HTTP_${response.status}`);
  return ((await response.json()) as { url: string }).url;
}

/** A unique, URL-safe slug; users never see it. */
export function slugFor(name: string) {
  const base = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  // crypto.randomUUID only exists on HTTPS and localhost; the tail of a UUIDv7 is random
  return `${base || "empresa"}-${newId().slice(-8)}`;
}

export const MIN_PASSWORD_LENGTH = 8;

const MESSAGES: Record<string, string> = {
  get INVALID_EMAIL_OR_PASSWORD() {
    return t("auth.authApi.messages.password");
  },
  get USER_ALREADY_EXISTS() {
    return t("auth.authApi.messages.account");
  },
  get USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL() {
    return t("auth.authApi.messages.account");
  },
  get INVALID_EMAIL() {
    return t("auth.authApi.messages.invalidEmail");
  },
  get PASSWORD_TOO_SHORT() {
    return t("auth.authApi.messages.password2", { MIN_PASSWORD_LENGTH });
  },
  get PASSWORD_TOO_LONG() {
    return t("auth.authApi.messages.password3");
  },
  get PASSWORD_COMPROMISED() {
    return t("auth.authApi.messages.password4");
  },
  get wrong_password() {
    return t("auth.authApi.messages.password5");
  },
  get INVALID_PASSWORD() {
    return t("auth.authApi.messages.password6");
  },
  get session_not_fresh() {
    return t("auth.authApi.messages.sessionNotFresh");
  },
  get password_already_set() {
    return t("auth.authApi.messages.password7");
  },
  // Google sign-in sends these back in the URL
  get signup_disabled() {
    return t("auth.authApi.messages.accountAccount");
  },
  get account_not_linked() {
    return t("auth.authApi.messages.account2");
  },
  get email_does_not_match() {
    return t("auth.authApi.messages.account3");
  },
  get account_already_linked_to_different_user() {
    return t("auth.authApi.messages.account4");
  },
  get FAILED_TO_UNLINK_LAST_ACCOUNT() {
    return t("auth.authApi.messages.method");
  },
  get SESSION_NOT_FRESH() {
    return t("auth.authApi.messages.sessionNotFresh2");
  },
  // The link to reset a password sends these back
  get INVALID_TOKEN() {
    return t("auth.authApi.messages.invalidToken");
  },
  get TOKEN_EXPIRED() {
    return t("auth.authApi.messages.tokenExpired");
  },
  get EMAIL_ALREADY_VERIFIED() {
    return t("auth.authApi.messages.emailAlreadyVerified");
  },
  // Codes to verify an email
  get INVALID_OTP() {
    return t("auth.authApi.messages.code");
  },
  get OTP_EXPIRED() {
    return t("auth.authApi.messages.code2");
  },
  get TOO_MANY_ATTEMPTS() {
    return t("auth.authApi.messages.code3");
  },
  get RESET_PASSWORD_DISABLED() {
    return t("auth.authApi.messages.send");
  },
  get VERIFICATION_EMAIL_NOT_ENABLED() {
    return t("auth.authApi.messages.send2");
  },
  get sole_owner() {
    return t("auth.authApi.messages.business");
  },
};

/** What to tell the user when Google, or the link to reset a password, sent them back with `?error=`; nothing if they cancelled. */
export function oauthErrorMessage(code: string | null): string | null {
  if (!code || code === "access_denied") return null;
  return authErrorMessage(new AuthError(code));
}

/** What to tell the user when signing in, signing up or creating the organization fails. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof AuthError) return MESSAGES[error.code] ?? t("auth.authApi.authErrorMessage.new");
  return t("auth.authApi.authErrorMessage.message");
}
