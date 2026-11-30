import { DEFAULT_NOTIFICATION_PREFS } from "@cuentalibre/contracts";
import { OpenAPIHono, z } from "@hono/zod-openapi";
import { sql } from "drizzle-orm";
import type { AppEnv } from "../context";
import { user, userSetting } from "../db/schema";
import { errorResponse } from "../errors";
import type { Newsletter } from "../newsletter";

/** The marketing events that mean the person no longer wants the news. */
const LEFT = new Set(["unsubscribe", "contact_deleted"]);

const eventSchema = z.object({ event: z.string(), email: z.string() });

/**
 * Brevo's marketing webhook, mounted only when the instance has a newsletter. It stays out
 * of the OpenAPI document: only Brevo calls it, with the bearer token it was set up with.
 * Someone who unsubscribes from a campaign, or is deleted in Brevo, gets their consent
 * withdrawn here too, so the profile shows it and nothing adds them back by itself.
 */
export const newsletterRoutes = (newsletter: Newsletter) =>
  new OpenAPIHono<AppEnv>().post("/newsletter/webhook", async (c) => {
    if (!newsletter.verifyWebhook(c.req.header("authorization")))
      return errorResponse(c, 401, "invalid_token", "The webhook token doesn't match.");
    const parsed = eventSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return errorResponse(c, 400, "invalid_request", "Not a Brevo marketing event.");
    const { event, email } = parsed.data;
    if (!LEFT.has(event)) return c.json({ received: true }, 200);

    const db = c.get("db");
    const [found] = await db
      .select({ id: user.id })
      .from(user)
      .where(sql`lower(${user.email}) = lower(${email})`);
    if (!found) return c.json({ received: true }, 200);
    await db
      .insert(userSetting)
      .values({ userId: found.id, section: "notificationPrefs", data: DEFAULT_NOTIFICATION_PREFS })
      .onConflictDoUpdate({
        target: [userSetting.userId, userSetting.section],
        set: { data: DEFAULT_NOTIFICATION_PREFS, updatedAt: new Date() },
      });
    // Unsubscribed from a campaign, Brevo keeps the contact blocked; without consent it shouldn't keep it at all
    if (event === "unsubscribe") await newsletter.unsubscribe(found.id);
    return c.json({ received: true }, 200);
  });
