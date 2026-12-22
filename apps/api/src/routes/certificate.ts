import { certificateStatusSchema } from "@cuentalibre/contracts";
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../context";
import { ApiError, errorContent } from "../errors";
import { requireOrganization, requireSession, scopeOf } from "../middleware";
import { applyCommands } from "../sync/write";
import { resumeIfActive } from "../verifactu/activation";
import { certificateConfig, certificateStatus, prepareCertificate, storeCertificate } from "../verifactu/certificate";

export function certificateRoutes(config: NonNullable<ReturnType<typeof certificateConfig>>, origin: string) {
  const guard = createMiddleware<AppEnv>(async (c, next) => {
    if (
      !["owner", "admin"].includes(c.get("role")) ||
      (c.req.method !== "GET" && c.req.header("origin") !== new URL(origin).origin)
    )
      throw new ApiError(403, "forbidden", "Business administrator session required.");
    c.header("Cache-Control", "private, no-store");
    await next();
  });
  const common = {
    path: "/verifactu/certificate",
    tags: ["Settings"],
    middleware: [requireSession, requireOrganization, guard],
    responses: {
      200: {
        description: "Certificate status",
        content: { "application/json": { schema: certificateStatusSchema } },
      },
      400: errorContent("Invalid certificate"),
      401: errorContent("Session required"),
      403: errorContent("Administrator required"),
      503: errorContent("Certificate service unavailable"),
    },
  };
  return new OpenAPIHono<AppEnv>()
    .openapi(createRoute({ ...common, method: "get", summary: "Read the certificate status" }), async (c) =>
      c.json(await certificateStatus(c.get("db"), c.get("organizationId")), 200),
    )
    .openapi(
      createRoute({
        ...common,
        method: "put",
        summary: "Install or replace the certificate",
        request: {
          body: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: z.object({
                  organizationId: z.uuid(),
                  file: z.instanceof(File).openapi({ type: "string", format: "binary" }),
                  password: z.string().optional(),
                }),
              },
            },
          },
        },
      }),
      async (c) => {
        const { file, password, organizationId } = c.req.valid("form");
        if (organizationId !== c.get("organizationId")) throw new ApiError(403, "forbidden", "Organization changed.");
        const prepared = await prepareCertificate(file, password ?? "", config);
        const authority = c.get("authority");
        await applyCommands(
          c.get("db"),
          {
            ...scopeOf(c),
            certificateChange: async (tx) => {
              await storeCertificate(tx, organizationId, config, prepared);
              if (authority) await resumeIfActive(tx, organizationId, authority);
            },
          },
          [],
        );
        return c.json(await certificateStatus(c.get("db"), organizationId), 200);
      },
    )
    .openapi(
      createRoute({
        ...common,
        method: "delete",
        summary: "Remove the certificate",
        request: { query: z.object({ organizationId: z.uuid() }) },
      }),
      async (c) => {
        const { organizationId } = c.req.valid("query");
        if (organizationId !== c.get("organizationId")) throw new ApiError(403, "forbidden", "Organization changed.");
        await applyCommands(
          c.get("db"),
          { ...scopeOf(c), certificateChange: (tx) => storeCertificate(tx, organizationId, config, null) },
          [],
        );
        return c.json(await certificateStatus(c.get("db"), organizationId), 200);
      },
    );
}
