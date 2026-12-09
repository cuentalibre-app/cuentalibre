import { columnMappingRequestSchema, columnMappingSchema } from "@cuentalibre/contracts";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { mapColumns } from "../ai/columns";
import type { AppEnv } from "../context";
import { ApiError, errorContent } from "../errors";
import { readOnlyError, requireOrganization, requireWritable } from "../middleware";

const json = <S extends z.ZodType>(schema: S) => ({ "application/json": { schema } });

const columns = createRoute({
  method: "post",
  path: "/imports/columns",
  tags: ["Imports"],
  summary: "Map another app's spreadsheet to an import template with AI",
  description:
    "Send the header of a spreadsheet exported by another app and up to 5 of its rows, never the whole file. " +
    "An AI model answers which of its columns (0-based) holds each column of the import template of `kind` " +
    "(`sales`, `purchases` or `expenses`, the templates of the web app's import page); template columns the " +
    "file lacks are left out. Nothing is saved: the client rewrites the file with the map and imports it. " +
    "A call counts as one document towards the monthly AI limit, if the server has one; the same header " +
    "and rows sent again reuse the answer and don't count.",
  middleware: [requireOrganization, requireWritable] as const,
  request: { body: { required: true, content: json(columnMappingRequestSchema) } },
  responses: {
    200: { description: "The column map", content: json(columnMappingSchema) },
    429: errorContent("The organization has read this month's documents (`ai_quota_exceeded`)"),
    502: errorContent("The AI provider failed, or its answer couldn't be read (`ai_failed`)"),
    503: errorContent("This server has no AI model set up (`ai_unavailable`)"),
    401: errorContent("Not signed in"),
    403: errorContent("No active organization, or the user doesn't belong to it"),
    ...readOnlyError,
  },
});

export const importRoutes = new OpenAPIHono<AppEnv>().openapi(columns, async (c) => {
  const provider = c.get("ai");
  if (!provider) throw new ApiError(503, "ai_unavailable", "This server isn't set up to read documents with AI.");
  const ai = { provider, limits: c.get("aiLimits") };
  return c.json(await mapColumns(c.get("db"), ai, c.get("organizationId"), c.req.valid("json")), 200);
});
