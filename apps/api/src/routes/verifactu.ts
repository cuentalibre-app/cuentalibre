import { issuance } from "../verifactu/activation";
import { censusPairSchema, censusResultSchema } from "@cuentalibre/contracts";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { and, asc, eq, sql } from "drizzle-orm";
import type { AppEnv } from "../context";
import { verifactuRecord as records, verifactuResponse as responses } from "../db/schema";
import { ApiError, errorContent } from "../errors";
import { requireOrganization, requireWritable, readOnlyError } from "../middleware";
import { invoiceResponse } from "../verifactu/response";
import { censusAvailable, checkCensus } from "../verifactu/census";

const access = { 401: errorContent("Not signed in"), 403: errorContent("Organization or sender not authorized") };
const available = createRoute({
  method: "get",
  path: "/census-checks",
  tags: ["Contacts"],
  summary: "Can this organization use VNifV2?",
  middleware: [requireOrganization] as const,
  responses: {
    200: { description: "Census access", content: { "application/json": { schema: z.boolean() } } },
    ...access,
  },
});
const check = createRoute({
  method: "post",
  path: "/census-checks",
  tags: ["Contacts"],
  summary: "Check Spanish tax IDs and names against VNifV2",
  middleware: [requireOrganization, requireWritable] as const,
  request: {
    body: { required: true, content: { "application/json": { schema: z.array(censusPairSchema).min(1).max(100) } } },
  },
  responses: {
    200: {
      description: "Results in request order",
      content: { "application/json": { schema: z.array(censusResultSchema) } },
    },
    400: errorContent("Invalid tax ID or name"),
    503: errorContent("Census unavailable"),
    ...access,
    ...readOnlyError,
  },
});

const history = createRoute({
  method: "get",
  path: "/sales-documents/{id}/verifactu-responses",
  tags: ["Sales"],
  summary: "Download the AEAT responses for this invoice and its corrections",
  middleware: [requireOrganization] as const,
  request: { params: z.object({ id: z.uuid() }) },
  responses: {
    200: {
      description: "SOAP responses with other invoices removed",
      content: {
        "application/json": {
          schema: z.array(z.object({ revision: z.number(), receivedAt: z.string(), xml: z.string() })),
        },
      },
    },
    404: errorContent("No response for this invoice"),
    ...access,
  },
});

export const verifactuRoutes = new OpenAPIHono<AppEnv>()
  .openapi(
    createRoute({
      method: "get",
      path: "/verifactu/issuance",
      tags: ["Sales"],
      summary: "Can the business issue a new invoice?",
      middleware: [requireOrganization],
      responses: {
        200: {
          description: "Issuer eligibility",
          content: {
            "application/json": { schema: z.object({ allowed: z.boolean(), verifactu: z.boolean() }) },
          },
        },
        ...access,
      },
    }),
    async (c) => {
      c.header("Cache-Control", "private, no-store");
      return c.json(await issuance(c.get("db"), c.get("organizationId"), c.get("authority")), 200);
    },
  )
  .openapi(available, async (c) =>
    c.json(await censusAvailable(c.get("db"), c.get("organizationId"), c.get("authority")), 200),
  )
  .openapi(check, async (c) =>
    c.json(await checkCensus(c.get("db"), c.get("organizationId"), c.get("authority"), c.req.valid("json")), 200),
  )
  .openapi(history, async (c) => {
    const org = c.get("organizationId");
    const { id } = c.req.valid("param");
    const rows = await c
      .get("db")
      .select({ data: records.data, revision: records.revision, receivedAt: responses.receivedAt, xml: responses.xml })
      .from(records)
      .innerJoin(
        responses,
        and(
          eq(responses.organizationId, records.organizationId),
          sql`${records.position} = any(${responses.positions})`,
        ),
      )
      .where(and(eq(records.organizationId, org), eq(records.invoiceId, id)))
      .orderBy(asc(records.revision), asc(responses.receivedAt));
    if (!rows.length) throw new ApiError(404, "not_found", "No response for this invoice.");
    c.header("Cache-Control", "private, no-store");
    c.header("Content-Disposition", `attachment; filename="verifactu-${id}.json"`);
    return c.json(
      rows.map((r) => ({
        revision: r.revision,
        receivedAt: r.receivedAt.toISOString(),
        xml: invoiceResponse(r.xml, r.data),
      })),
      200,
    );
  });
