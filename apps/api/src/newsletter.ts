import { timingSafeEqual } from "node:crypto";
import type { Env } from "./env";

const BREVO_API = "https://api.brevo.com/v3";

/**
 * News and offers about cuentalibre go out from Brevo's marketing side, which adds the
 * unsubscribe link and the one-click `List-Unsubscribe` headers to every campaign. The
 * app keeps the user's consent and mirrors it to one Brevo list: a user is a contact there
 * (found by their id as `ext_id`) from their first opt-in until their account is deleted,
 * blocked from campaigns while they don't want them. Keeping the blocked contact is what
 * lets an old email's unsubscribe link still answer with Brevo's unsubscribe page.
 */
export interface Newsletter {
  /** Adds the user to the list, lifting a block from an earlier unsubscribe. */
  subscribe(user: { id: string; email: string }): Promise<void>;
  /** Blocks the user's contact from campaigns and takes it off the list; nothing happens if there is none. */
  unsubscribe(userId: string): Promise<void>;
  /** Deletes the user's contact, for an account that is gone; nothing happens if there is none. */
  remove(userId: string): Promise<void>;
  /** Moves the user's contact to their new email, if they have one. */
  changeEmail(userId: string, email: string): Promise<void>;
  /** Whether a webhook call carries the token its Brevo webhook was set up with. */
  verifyWebhook(authorization: string | undefined): boolean;
}

/** Present only when the instance has the `BREVO_*` variables: Cloud does, self-hosted ones usually don't. */
export function createNewsletter(env: Env, fetchImpl: typeof fetch = fetch): Newsletter | null {
  if (!env.BREVO_API_KEY) return null;
  const listId = env.BREVO_NEWS_LIST_ID!;
  const expected = Buffer.from(`Bearer ${env.BREVO_WEBHOOK_TOKEN!}`);

  async function call(method: string, path: string, body?: unknown, allowNotFound = false) {
    const response = await fetchImpl(`${BREVO_API}${path}`, {
      method,
      headers: {
        "api-key": env.BREVO_API_KEY!,
        accept: "application/json",
        ...(body !== undefined && { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.ok || (allowNotFound && response.status === 404)) return;
    const { message } = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(`Brevo ${method} ${path.split("?")[0]} failed with ${response.status}: ${message ?? ""}`);
  }

  const contact = (userId: string) => `/contacts/${encodeURIComponent(userId)}?identifierType=ext_id`;

  return {
    subscribe: (user) =>
      call("POST", "/contacts", {
        email: user.email,
        ext_id: user.id,
        listIds: [listId],
        emailBlacklisted: false,
        updateEnabled: true,
      }),
    unsubscribe: (userId) =>
      call("PUT", contact(userId), { emailBlacklisted: true, unlinkListIds: [listId] }, true),
    remove: (userId) => call("DELETE", contact(userId), undefined, true),
    changeEmail: (userId, email) => call("PUT", contact(userId), { attributes: { EMAIL: email } }, true),
    verifyWebhook(authorization) {
      const given = Buffer.from(authorization ?? "");
      return given.length === expected.length && timingSafeEqual(given, expected);
    },
  };
}
