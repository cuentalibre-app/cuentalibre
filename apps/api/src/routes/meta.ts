import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { sql } from "drizzle-orm";
import type { AppEnv } from "../context";
import { errorContent, errorResponse } from "../errors";

const health = createRoute({
  method: "get",
  path: "/health",
  tags: ["Meta"],
  summary: "Check that the API and its database are up",
  description: "`revision`: the commit this API was built from, when the build recorded one.",
  responses: {
    200: {
      description: "Healthy",
      content: {
        "application/json": { schema: z.object({ status: z.literal("ok"), revision: z.string().optional() }) },
      },
    },
    503: errorContent("The database is unreachable"),
  },
});

const signInMethodsSchema = z.object({
  certificates: z.literal(true).optional(),
  google: z.boolean(),
  email: z.boolean(),
  billing: z.boolean(),
  ai: z.boolean(),
  chat: z.boolean(),
  newsletter: z.boolean(),
});

const signInMethods = createRoute({
  method: "get",
  path: "/sign-in-methods",
  tags: ["Meta"],
  summary: "How people can sign in to this instance, besides email and password",
  description:
    "`google`: sign in with Google. `email`: the instance sends email, so people verify their address and reset a forgotten password. `billing`: the instance charges for its plan (cuentalibre Cloud). `ai`: it reads received invoices and receipts with an AI model (`POST /v1/purchases/extract`). `chat`: it has an AI help chat about using the app. `certificates`: businesses can install their VERI*FACTU certificate. `newsletter`: it sends news and offers by email to the users who opt in (`notificationPrefs`).",
  responses: {
    200: {
      description: "The sign-in methods",
      content: { "application/json": { schema: signInMethodsSchema } },
    },
  },
});

export const metaRoutes = (methods: z.infer<typeof signInMethodsSchema>, revision?: string) =>
  new OpenAPIHono<AppEnv>()
    .openapi(health, async (c) => {
      try {
        await c.get("db").execute(sql`select 1`);
      } catch {
        return errorResponse(c, 503, "database_unavailable", "The database is unreachable.");
      }
      return c.json({ status: "ok" as const, ...(revision && { revision }) }, 200);
    })
    .openapi(signInMethods, (c) => c.json(methods, 200));
