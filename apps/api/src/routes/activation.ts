import { activationActionSchema, activationStatusSchema } from "@cuentalibre/contracts";
import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../context";
import { errorContent } from "../errors";
import { requireOrganization, requireSession, requireWritable, readOnlyError, scopeOf } from "../middleware";
import { applyCommands } from "../sync/write";
import { changeActivation, status } from "../verifactu/activation";
import { denied } from "../verifactu/authority";
import { verifyIssuer } from "../verifactu/census";

export function activationRoutes(origin: string) {
  const guard = createMiddleware<AppEnv>(async (c, next) => {
    if (
      !["owner", "admin"].includes(c.get("role")) ||
      (c.req.method !== "GET" && c.req.header("origin") !== new URL(origin).origin)
    )
      denied();
    c.header("Cache-Control", "private, no-store");
    await next();
  });
  const common = {
    path: "/verifactu/activation",
    tags: ["Settings"],
    responses: {
      200: { description: "Issuer activation", content: { "application/json": { schema: activationStatusSchema } } },
      400: errorContent("Invalid issuer"),
      401: errorContent("Session required"),
      403: errorContent("Verification required"),
      409: errorContent("Pending deliveries"),
      503: errorContent("Census unavailable"),
    },
  };
  return new OpenAPIHono<AppEnv>()
    .openapi(
      createRoute({
        ...common,
        method: "get",
        summary: "Read issuer activation",
        middleware: [requireSession, requireOrganization, guard],
      }),
      async (c) => {
        const a = c.get("authority");
        if (!a) denied();
        return c.json(await status(c.get("db"), c.get("organizationId"), a), 200);
      },
    )
    .openapi(
      createRoute({
        ...common,
        method: "post",
        responses: { ...common.responses, ...readOnlyError },
        summary: "Request verification, activate or schedule exit",
        middleware: [requireSession, requireOrganization, guard, requireWritable],
        request: { body: { required: true, content: { "application/json": { schema: activationActionSchema } } } },
      }),
      async (c) => {
        const a = c.get("authority"),
          input = c.req.valid("json"),
          db = c.get("db"),
          scope = scopeOf(c);
        if (!a || input.organizationId !== scope.organizationId) denied();
        if (input.action === "activate") {
          const current = await status(db, scope.organizationId, a);
          if (
            !current.ready ||
            current.issuer.name !== input.issuer.name ||
            current.issuer.taxId !== input.issuer.taxId
          )
            denied();
          await verifyIssuer(db, scope.organizationId, a, input.issuer);
        }
        await applyCommands(
          db,
          { ...scope, activationChange: (tx) => changeActivation(tx, a, input, scope.userId!) },
          [],
        );
        return c.json(await status(db, scope.organizationId, a), 200);
      },
    );
}
