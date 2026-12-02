import type { Me } from "@cuentalibre/contracts";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { user } from "./db/schema";
import type { Env } from "./env";
import { createNewsletter } from "./newsletter";
import { accountMailer, app, db, env, mailer, signUp, storage, type Client } from "./test/harness";
import { errorCode } from "./test/sync";

const LIST_ID = 7;
const TOKEN = "brevo-webhook-token-0123456789abcdef";

const newsletterEnv: Env = {
  ...env,
  BREVO_API_KEY: "xkeysib-test",
  BREVO_NEWS_LIST_ID: LIST_ID,
  BREVO_WEBHOOK_TOKEN: TOKEN,
};

/** Brevo's contacts in memory, by `ext_id`, with the requests they got. */
const brevo = {
  contacts: new Map<string, { email: string; listIds: number[]; blocked: boolean }>(),
  requests: [] as { method: string; path: string; body: unknown; apiKey: string | null }[],
  down: false,
};

async function fakeBrevo(input: string | URL | Request, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init?.method ?? "GET";
  const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
  brevo.requests.push({ method, path: url.pathname, body, apiKey: new Headers(init?.headers).get("api-key") });
  if (brevo.down) return Response.json({ message: "Brevo is down" }, { status: 500 });
  if (method === "POST" && url.pathname === "/v3/contacts") {
    const id = body!.ext_id as string;
    const listIds = [...new Set([...(brevo.contacts.get(id)?.listIds ?? []), ...(body!.listIds as number[])])];
    brevo.contacts.set(id, { email: body!.email as string, listIds, blocked: body!.emailBlacklisted as boolean });
    return Response.json({ id: 1 }, { status: 201 });
  }
  const id = decodeURIComponent(url.pathname.replace("/v3/contacts/", ""));
  const contact = brevo.contacts.get(id);
  if (url.searchParams.get("identifierType") !== "ext_id" || !contact)
    return Response.json({ message: "Contact not found" }, { status: 404 });
  if (method === "DELETE") brevo.contacts.delete(id);
  if (method === "PUT") {
    const { attributes, emailBlacklisted, unlinkListIds } = body as {
      attributes?: { EMAIL: string };
      emailBlacklisted?: boolean;
      unlinkListIds?: number[];
    };
    if (attributes) contact.email = attributes.EMAIL;
    if (emailBlacklisted !== undefined) contact.blocked = emailBlacklisted;
    if (unlinkListIds) contact.listIds = contact.listIds.filter((listId) => !unlinkListIds.includes(listId));
  }
  return new Response(null, { status: 204 });
}

const newsletter = createNewsletter(newsletterEnv, fakeBrevo)!;
const auth = createAuth(db, newsletterEnv, accountMailer, newsletter);
const newsletterApp = createApp({ db, auth, env: newsletterEnv, storage, mailer, newsletter });

const save = (someone: Client, promosByEmail: boolean) =>
  someone.request("/v1/me/settings/notificationPrefs", { method: "PUT", body: { promosByEmail } });
const me = async (someone: Client) => (await (await someone.request("/v1/me")).json()) as Me;

/** A user whose email is verified, as the code they were sent leaves it. */
async function verified() {
  const ana = await signUp("Ana", newsletterApp);
  const { id } = (await me(ana)).user;
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, id));
  return Object.assign(ana, { id });
}

const unsubscribed = (email: string, authorization = `Bearer ${TOKEN}`, event = "unsubscribe") =>
  newsletterApp.request("/v1/newsletter/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", authorization },
    body: JSON.stringify({ id: 1, event, email, list_id: [LIST_ID], camp_id: 3 }),
  });

beforeEach(() => {
  brevo.requests.length = 0;
  brevo.down = false;
});

describe("news by email", () => {
  it("adds the user to the Brevo list when they opt in, and blocks them when they opt out", async () => {
    const ana = await verified();
    expect((await save(ana, true)).status).toBe(204);
    expect(brevo.contacts.get(ana.id)).toEqual({ email: ana.email, listIds: [LIST_ID], blocked: false });
    expect(brevo.requests[0]).toMatchObject({
      apiKey: "xkeysib-test",
      body: { emailBlacklisted: false, updateEnabled: true },
    });
    expect((await me(ana)).settings.notificationPrefs).toEqual({ promosByEmail: true });

    // The contact stays, blocked, so an old email's unsubscribe link still finds it
    expect((await save(ana, false)).status).toBe(204);
    expect(brevo.contacts.get(ana.id)).toEqual({ email: ana.email, listIds: [LIST_ID], blocked: true });
    expect((await me(ana)).settings.notificationPrefs).toEqual({ promosByEmail: false });

    expect((await save(ana, true)).status).toBe(204);
    expect(brevo.contacts.get(ana.id)).toEqual({ email: ana.email, listIds: [LIST_ID], blocked: false });
  });

  it("opts out a user Brevo has no contact for", async () => {
    const ana = await verified();
    expect((await save(ana, false)).status).toBe(204);
    expect(brevo.contacts.has(ana.id)).toBe(false);
  });

  it("needs a verified email to opt in", async () => {
    const ana = await signUp("Ana", newsletterApp);
    const response = await save(ana, true);
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("email_not_verified");
    expect(brevo.requests).toEqual([]);
  });

  it("saves nothing when Brevo doesn't take the change", async () => {
    const ana = await verified();
    brevo.down = true;
    const response = await save(ana, true);
    expect(response.status).toBe(502);
    expect(await errorCode(response)).toBe("newsletter_unavailable");
    expect((await me(ana)).settings.notificationPrefs).toEqual({ promosByEmail: false });
  });

  it("moves the contact to the user's new email", async () => {
    const ana = await verified();
    await save(ana, true);
    const context = await auth.$context;
    await context.internalAdapter.updateUser(ana.id, { email: `new-${ana.email}` });
    expect(brevo.contacts.get(ana.id)?.email).toBe(`new-${ana.email}`);
  });

  it("deletes the contact with the account", async () => {
    const ana = await verified();
    await save(ana, true);
    expect((await ana.request("/v1/me", { method: "DELETE", body: { password: "a-long-password" } })).status).toBe(204);
    expect(brevo.contacts.has(ana.id)).toBe(false);
  });

  it("withdraws the consent when someone unsubscribes from a campaign", async () => {
    const ana = await verified();
    await save(ana, true);
    const before = brevo.requests.length;
    expect((await unsubscribed(ana.email.toUpperCase())).status).toBe(200);
    expect((await me(ana)).settings.notificationPrefs).toEqual({ promosByEmail: false });
    // Brevo blocked the contact itself and keeps it, for the unsubscribe link to work again
    expect(brevo.requests.length).toBe(before);
    expect(brevo.contacts.has(ana.id)).toBe(true);
  });

  it("withdraws the consent when the contact is deleted in Brevo", async () => {
    const ana = await verified();
    await save(ana, true);
    brevo.contacts.delete(ana.id);
    expect((await unsubscribed(ana.email, `Bearer ${TOKEN}`, "contact_deleted")).status).toBe(200);
    expect((await me(ana)).settings.notificationPrefs).toEqual({ promosByEmail: false });
  });

  it("ignores other events and unknown emails", async () => {
    const ana = await verified();
    await save(ana, true);
    expect((await unsubscribed(ana.email, `Bearer ${TOKEN}`, "opened")).status).toBe(200);
    expect((await unsubscribed("nobody@example.com")).status).toBe(200);
    expect((await me(ana)).settings.notificationPrefs).toEqual({ promosByEmail: true });
  });

  it("only takes webhook calls with its token", async () => {
    const ana = await verified();
    await save(ana, true);
    const response = await unsubscribed(ana.email, "Bearer wrong");
    expect(response.status).toBe(401);
    expect((await me(ana)).settings.notificationPrefs).toEqual({ promosByEmail: true });
  });

  it("is off on instances without Brevo", async () => {
    expect(await (await app.request(`${env.BETTER_AUTH_URL}/v1/sign-in-methods`)).json()).toMatchObject({
      newsletter: false,
    });
    expect(await (await newsletterApp.request(`${env.BETTER_AUTH_URL}/v1/sign-in-methods`)).json()).toMatchObject({
      newsletter: true,
    });
    expect((await app.request(`${env.BETTER_AUTH_URL}/v1/newsletter/webhook`, { method: "POST" })).status).toBe(404);
  });
});
