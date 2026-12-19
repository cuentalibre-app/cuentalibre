import { declarationActionSchema, declarationsSchema } from "@cuentalibre/contracts";
import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import type { AppEnv } from "../context";
import type { Env } from "../env";
import { errorContent } from "../errors";
import { requireSession, requireOrganization, requireWritable, readOnlyError, scopeOf } from "../middleware";
import { applyCommands } from "../sync/write";
import { denied } from "../verifactu/authority";
import { declarations, subscribe } from "../verifactu/declarations";

export function declarationRoutes(env: Env, cloud: boolean) {
  const mode = cloud ? "cloud" : "selfHosted";
  const common = {
    path: "/verifactu/declarations",
    tags: ["Settings"],
    responses: {
      200: {
        description: "Installation declarations",
        content: { "application/json": { schema: declarationsSchema } },
      },
      400: errorContent("Invalid declaration"),
      401: errorContent("Session required"),
      403: errorContent("Unauthorized or stale declaration"),
    },
  };
  return new OpenAPIHono<AppEnv>()
    .openapi(
      createRoute({
        ...common,
        method: "get",
        summary: "Read versioned declarations",
        middleware: [requireSession, requireOrganization],
      }),
      async (c) => {
        c.header("Cache-Control", "private, no-store");
        return c.json(
          await c
            .get("db")
            .transaction((tx) => declarations(tx, mode, env, c.get("organizationId"), c.get("user")!.id)),
          200,
        );
      },
    )
    .openapi(
      createRoute({
        ...common,
        method: "post",
        summary: "Subscribe a self-hosted installation declaration",
        middleware: [requireSession, requireOrganization, requireWritable],
        responses: { ...common.responses, ...readOnlyError },
        request: { body: { required: true, content: { "application/json": { schema: declarationActionSchema } } } },
      }),
      async (c) => {
        const scope = scopeOf(c),
          input = c.req.valid("json"),
          db = c.get("db");
        if (
          cloud ||
          input.organizationId !== scope.organizationId ||
          c.req.header("origin") !== new URL(env.WEB_ORIGIN).origin ||
          !scope.userId ||
          env.VERIFACTU_ADMIN_USER_ID !== scope.userId
        )
          denied();
        await applyCommands(
          db,
          { ...scope, activationChange: (tx) => subscribe(tx, mode, env, input, scope.userId) },
          [],
        );
        c.header("Cache-Control", "private, no-store");
        return c.json(
          await db.transaction((tx) => declarations(tx, mode, env, scope.organizationId, scope.userId!)),
          200,
        );
      },
    );
}
