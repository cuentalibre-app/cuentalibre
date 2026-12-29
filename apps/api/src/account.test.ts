import {
  DEFAULT_LIST_PREFERENCES,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_USER_ANNOUNCEMENT,
  type Me,
} from "@cuentalibre/contracts";
import { newId } from "@cuentalibre/core";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  account,
  accountDeletion,
  apikey,
  file,
  membership,
  organization,
  session,
  user,
  userSetting,
} from "./db/schema";
import { accountEmails, addOrganization, app, db, env, signUp, storage, withApiKey, type Client } from "./test/harness";
import { client, errorCode, member, send, workspace } from "./test/sync";

const PASSWORD = "a-long-password";

async function userIdOf(someone: Client) {
  const response = await someone.request("/v1/me");
  return ((await response.json()) as { user: { id: string } }).user.id;
}

async function upload(someone: Client) {
  const form = new FormData();
  form.set("file", new File(["%PDF-1.7 factura"], "factura.pdf", { type: "application/pdf" }));
  const response = await someone.request("/v1/files", { method: "POST", form });
  expect(response.status).toBe(201);
  const { id } = (await response.json()) as { id: string };
  const [row] = await db.select({ key: file.storageKey }).from(file).where(eq(file.id, id));
  return row!.key;
}

/** The anonymous record left by the user's deletion, found by their sign-up time. */
async function deletionOf(signedUpAt: Date) {
  return db.select().from(accountDeletion).where(eq(accountDeletion.signedUpAt, signedUpAt));
}

const deleteAccount = (someone: Client, password = PASSWORD) =>
  someone.request("/v1/me", { method: "DELETE", body: { password } });

async function join(organizationId: string, someone: Client, role = "member") {
  await db.insert(membership).values({ id: newId(), organizationId, userId: await userIdOf(someone), role });
}

describe("deleting an account", () => {
  it("erases the user and the organizations only they belong to, with their data and files", async () => {
    const ana = await member();
    const second = await addOrganization(ana, "Ana Freelance");
    const anaId = await userIdOf(ana);
    expect((await send(ana, [{ type: "create", entity: "clients", data: client() }])).status).toBe(200);
    const key = await upload(ana);
    const created = await ana.request("/v1/api-keys", { method: "POST", body: { name: "Script" } });
    expect(created.status).toBe(201);

    expect((await deleteAccount(ana)).status).toBe(204);

    expect(await db.select().from(user).where(eq(user.id, anaId))).toEqual([]);
    expect(await db.select().from(session).where(eq(session.userId, anaId))).toEqual([]);
    expect(await db.select().from(account).where(eq(account.userId, anaId))).toEqual([]);
    expect(await db.select().from(apikey).where(eq(apikey.referenceId, anaId))).toEqual([]);
    expect(
      await db
        .select()
        .from(organization)
        .where(inArray(organization.id, [ana.organizationId, second.id])),
    ).toEqual([]);
    expect(await storage.get(key)).toBeNull();
    // The old session no longer works
    expect((await ana.request("/v1/me")).status).toBe(401);
  });

  it("confirms it by email, naming the organizations that went with it", async () => {
    const ana = await signUp("Ana");
    await addOrganization(ana, "Estudio Ana");
    expect((await deleteAccount(ana)).status).toBe(204);
    const email = accountEmails.findLast((sent) => sent.to.includes(ana.email));
    expect(email).toMatchObject({ subject: "Hemos borrado tu cuenta de cuentalibre" });
    expect(email!.text).toContain("Empresas borradas: «Estudio Ana»");
    expect(email!.text).toContain("avisa cuanto antes a quien gestiona este servidor");
  });

  it("leaves an anonymous record of when the user signed up and left", async () => {
    const ana = await member();
    const [row] = await db
      .select({ createdAt: user.createdAt })
      .from(user)
      .where(eq(user.id, await userIdOf(ana)));

    expect((await deleteAccount(ana)).status).toBe(204);

    // Without billing there is no plan to record
    expect(await deletionOf(row!.createdAt)).toEqual([
      { id: expect.any(String), signedUpAt: row!.createdAt, deletedAt: expect.any(Date), plan: null },
    ]);
  });

  it("keeps other people's data", async () => {
    const ana = await member();
    const eve = await member("Eve");
    const contact = client();
    await send(eve, [{ type: "create", entity: "clients", data: contact }]);
    const key = await upload(eve);

    expect((await deleteAccount(ana)).status).toBe(204);

    expect((await workspace(eve)).clients.map((row) => row.id)).toEqual([contact.id]);
    expect(await storage.get(key)).not.toBeNull();
  });

  it("leaves organizations shared with others, which keep their data", async () => {
    const ana = await member();
    const eve = await signUp("Eve");
    await join(ana.organizationId, eve, "owner");
    const contact = client();
    await send(ana, [{ type: "create", entity: "clients", data: contact }]);

    expect((await deleteAccount(ana)).status).toBe(204);

    const members = await db.select().from(membership).where(eq(membership.organizationId, ana.organizationId));
    expect(members.map((row) => row.userId)).toEqual([await userIdOf(eve)]);
  });

  it("refuses while the user is the only owner of an organization with other members", async () => {
    const ana = await member();
    await join(ana.organizationId, await signUp("Eve"));

    const response = await deleteAccount(ana);
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("sole_owner");
    expect((await ana.request("/v1/me")).status).toBe(200);
  });

  it("asks for the right password", async () => {
    const ana = await member();
    const response = await deleteAccount(ana, "not-the-password");
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("wrong_password");
    expect((await ana.request("/v1/me")).status).toBe(200);
  });

  it("asks users without a password for a recent session instead", async () => {
    const ana = await member();
    const anaId = await userIdOf(ana);
    // Like someone who only signs in with Google
    await db.delete(account).where(eq(account.userId, anaId));
    await db
      .update(session)
      .set({ createdAt: new Date(Date.now() - 11 * 60 * 1000) })
      .where(eq(session.userId, anaId));

    const stale = await ana.request("/v1/me", { method: "DELETE", body: {} });
    expect(stale.status).toBe(403);
    expect(await errorCode(stale)).toBe("session_not_fresh");

    await db.update(session).set({ createdAt: new Date() }).where(eq(session.userId, anaId));
    expect((await ana.request("/v1/me", { method: "DELETE", body: {} })).status).toBe(204);
  });

  it("can't be done with an API key", async () => {
    const ana = await member();
    const created = await ana.request("/v1/api-keys", { method: "POST", body: { name: "Script" } });
    const { key } = (await created.json()) as { key: string };
    expect((await deleteAccount(withApiKey(key))).status).toBe(401);
  });
});

const signIn = (email: string, password: string) =>
  app.request(`${env.BETTER_AUTH_URL}/v1/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: env.BETTER_AUTH_URL },
    body: JSON.stringify({ email, password }),
  });

async function passwordChangedAt(someone: Client) {
  const response = await someone.request("/v1/me");
  return ((await response.json()) as { user: { passwordChangedAt: string | null } }).user.passwordChangedAt;
}

describe("changing the password", () => {
  const change = (someone: Client, currentPassword: string) =>
    someone.request("/v1/auth/change-password", {
      method: "POST",
      body: { currentPassword, newPassword: "a-new-long-password", revokeOtherSessions: true },
    });

  it("asks for the current password", async () => {
    const ana = await signUp();
    const response = await change(ana, "not-the-password");
    expect(response.status).toBe(400);
    expect(((await response.json()) as { code: string }).code).toBe("INVALID_PASSWORD");
    expect((await signIn(ana.email, PASSWORD)).status).toBe(200);
  });

  it("replaces the old one, signs out other devices and says when it changed", async () => {
    const ana = await signUp();
    const before = await passwordChangedAt(ana);
    expect(before).not.toBeNull();
    const elsewhere = (await signIn(ana.email, PASSWORD)).headers.getSetCookie().map((c) => c.split(";")[0]);

    expect((await change(ana, PASSWORD)).status).toBe(200);

    expect((await signIn(ana.email, PASSWORD)).status).toBe(401);
    expect((await signIn(ana.email, "a-new-long-password")).status).toBe(200);
    const other = await app.request(`${env.BETTER_AUTH_URL}/v1/me`, { headers: { cookie: elsewhere.join("; ") } });
    expect(other.status).toBe(401);
    // This device stays signed in
    expect(Date.parse((await passwordChangedAt(ana))!)).toBeGreaterThan(Date.parse(before!));
  });

  it("isn't there for users who only sign in with Google", async () => {
    const ana = await signUp();
    await db.delete(account).where(eq(account.userId, await userIdOf(ana)));
    expect(await passwordChangedAt(ana)).toBeNull();
  });
});

describe("creating a password", () => {
  const create = (someone: Client, newPassword = "a-new-long-password") =>
    someone.request("/v1/me/password", { method: "POST", body: { newPassword } });

  /** Like someone who signed up with Google: no password, a session from `minutesAgo`. */
  async function googleUser(minutesAgo = 0) {
    const ana = await signUp();
    const anaId = await userIdOf(ana);
    await db.delete(account).where(eq(account.userId, anaId));
    await db
      .update(session)
      .set({ createdAt: new Date(Date.now() - minutesAgo * 60 * 1000) })
      .where(eq(session.userId, anaId));
    return ana;
  }

  it("lets users who only sign in with Google sign in with their email too", async () => {
    const ana = await googleUser();
    expect((await signIn(ana.email, "a-new-long-password")).status).toBe(401);

    expect((await create(ana)).status).toBe(204);
    expect(await passwordChangedAt(ana)).not.toBeNull();
    expect((await signIn(ana.email, "a-new-long-password")).status).toBe(200);
  });

  it("asks for a recent session", async () => {
    const ana = await googleUser(11);
    const response = await create(ana);
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("session_not_fresh");
    expect(await passwordChangedAt(ana)).toBeNull();
  });

  it("doesn't replace a password the user has", async () => {
    const ana = await signUp();
    const response = await create(ana);
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("password_already_set");
    expect((await signIn(ana.email, PASSWORD)).status).toBe(200);
  });

  it("asks for at least 8 characters", async () => {
    const ana = await googleUser();
    expect((await create(ana, "short")).status).toBe(400);
  });
});

describe("the user's own settings", () => {
  const profile = { firstName: "Ana", lastName: "Ruiz Gil", birthDate: "1990-05-02", phone: "600 000 000", gender: "" };
  const listPreferences = { quote: { status: "open", date: "all" }, deliveryNote: { status: "all", date: "month" } };
  const me = async (someone: Client) => (await (await someone.request("/v1/me")).json()) as Me;
  const save = (someone: Client, section: string, body: unknown) =>
    someone.request(`/v1/me/settings/${section}`, { method: "PUT", body });

  it("starts the profile from the name given on sign-up", async () => {
    const ana = await signUp("Ana Ruiz");
    const { user, settings } = await me(ana);
    expect(user.email).toBe(ana.email);
    expect(settings).toEqual({
      userProfile: { firstName: "Ana Ruiz", lastName: "", birthDate: "", phone: "", gender: "", avatarUrl: null },
      userTour: { status: "pending" },
      userAnnouncement: DEFAULT_USER_ANNOUNCEMENT,
      listPreferences: DEFAULT_LIST_PREFERENCES,
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
    });
  });

  it("saves each section for the user alone, and renames them with the profile", async () => {
    const ana = await signUp();
    const eve = await signUp("Eve");

    expect((await save(ana, "userProfile", profile)).status).toBe(204);
    expect((await save(ana, "userTour", { status: "skipped" })).status).toBe(204);
    expect((await save(ana, "userAnnouncement", { version: "1.7.0", status: "closed" })).status).toBe(204);
    expect((await save(ana, "listPreferences", listPreferences)).status).toBe(204);

    const { user, settings } = await me(ana);
    expect(user.name).toBe("Ana Ruiz Gil");
    expect(settings).toEqual({
      userProfile: { ...profile, avatarUrl: null },
      userTour: { status: "skipped" },
      userAnnouncement: { version: "1.7.0", status: "closed" },
      listPreferences,
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
    });
    expect((await me(eve)).settings.userProfile.firstName).toBe("Eve");
    expect((await me(eve)).settings.userTour.status).toBe("pending");
  });

  it("keeps the profile picture on the account until it is changed or removed", async () => {
    const ana = await signUp();
    const picture = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
    expect((await save(ana, "userProfile", { ...profile, avatarUrl: picture })).status).toBe(204);
    expect((await me(ana)).settings.userProfile.avatarUrl).toBe(picture);
    // Left out, it stays
    expect((await save(ana, "userProfile", profile)).status).toBe(204);
    expect((await me(ana)).settings.userProfile.avatarUrl).toBe(picture);
    expect((await save(ana, "userProfile", { ...profile, avatarUrl: null })).status).toBe(204);
    expect((await me(ana)).settings.userProfile.avatarUrl).toBeNull();
    // Only small raster pictures, sent as data, so the app can always show them
    for (const avatarUrl of [
      "data:image/svg+xml;base64,PHN2Zz4=",
      "https://example.com/a.png",
      "http://example.com/a.png",
      "javascript:alert(1)",
    ])
      expect((await save(ana, "userProfile", { ...profile, avatarUrl })).status).toBe(400);
    const huge = `data:image/jpeg;base64,${"A".repeat(200_000)}`;
    expect((await save(ana, "userProfile", { ...profile, avatarUrl: huge })).status).toBe(400);
  });

  it("shows a picture the account already had and keeps it while the rest of the profile changes", async () => {
    const ana = await signUp();
    // Google's picture, or one stored before pictures were checked
    const legacy = "http://example.com/old.png";
    await db
      .update(user)
      .set({ image: legacy })
      .where(eq(user.id, await userIdOf(ana)));
    expect((await me(ana)).settings.userProfile.avatarUrl).toBe(legacy);
    expect((await save(ana, "userProfile", { ...profile, phone: "600000000" })).status).toBe(204);
    const { userProfile } = (await me(ana)).settings;
    expect(userProfile).toMatchObject({ phone: "600000000", avatarUrl: legacy });
  });

  it("validates the whole section", async () => {
    const ana = await signUp();
    const blank = await save(ana, "userProfile", { ...profile, firstName: "  " });
    expect(blank.status).toBe(400);
    expect(await errorCode(blank)).toBe("invalid_settings");
    expect((await save(ana, "userProfile", { ...profile, birthDate: "02/05/1990" })).status).toBe(400);
    // Language, number format and time zone are no longer settings
    expect((await save(ana, "userLocale", { timeZone: "Europe/Madrid" })).status).toBe(400);
    expect((await save(ana, "userTour", { status: "seen" })).status).toBe(400);
    expect((await save(ana, "userAnnouncement", { version: "latest", status: "closed" })).status).toBe(400);
    expect((await save(ana, "notificationPrefs", {})).status).toBe(400);
    expect((await me(ana)).user.name).toBe("Ana");
  });

  it("needs a signed-in user", async () => {
    const response = await app.request(`${env.BETTER_AUTH_URL}/v1/me/settings/userTour`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "finished" }),
    });
    expect(response.status).toBe(401);
  });

  it("goes with the account when it is deleted", async () => {
    const ana = await member();
    const anaId = await userIdOf(ana);
    await save(ana, "userProfile", profile);
    expect((await deleteAccount(ana)).status).toBe(204);
    expect(await db.select().from(userSetting).where(eq(userSetting.userId, anaId))).toEqual([]);
  });
});

describe("the organization's members", () => {
  const membersOf = async (someone: Client) => {
    const response = await someone.request("/v1/organization/members");
    expect(response.status).toBe(200);
    return ((await response.json()) as { members: { name: string; email: string; role: string }[] }).members;
  };

  it("lists the people in the active organization, the owner first", async () => {
    const ana = await member();
    const eve = await signUp("Eve");
    await join(ana.organizationId, eve, "admin");
    // Someone else's organization stays out
    await member("Bob");

    const members = await membersOf(ana);
    expect(members.map(({ name, email, role }) => ({ name, email, role }))).toEqual([
      { name: "Ana", email: ana.email, role: "owner" },
      { name: "Eve", email: eve.email, role: "admin" },
    ]);
  });

  it("is only for members", async () => {
    const ana = await signUp();
    expect((await ana.request("/v1/organization/members")).status).toBe(403);
  });
});
