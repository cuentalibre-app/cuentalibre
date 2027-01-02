import { importStructureRequestSchema, importStructureSchema } from "@cuentalibre/contracts";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { importStructure } from "../ai/structure";
import type { AppEnv } from "../context";
import { ApiError, errorContent } from "../errors";
import { readOnlyError, requireOrganization, requireWritable } from "../middleware";

const structure = createRoute({
  method: "post",
  path: "/imports/structure",
  tags: ["Imports"],
  summary: "Tell the structure of another app's spreadsheet with AI",
  description:
    "Send each sheet's header and a few of its rows (at most 24), with personal data masked, never the whole file. " +
    "An AI model answers what each sheet holds, where its header is, which column holds each column of the web " +
    "app's import templates and, when rows are of several kinds (an invoice, its lines, its payments), which values " +
    "tell them apart. Nothing is saved: the client reads the rows with it. A call counts as one document towards " +
    "the monthly AI limit, if the server has one; the same sample sent again doesn't, nor do calls that fail.",
  middleware: [requireOrganization, requireWritable] as const,
  request: { body: { required: true, content: { "application/json": { schema: importStructureRequestSchema } } } },
  responses: {
    200: { description: "The structure", content: { "application/json": { schema: importStructureSchema } } },
    429: errorContent("The organization has read this month's documents (`ai_quota_exceeded`)"),
    502: errorContent("The AI provider failed, or its answer couldn't be read (`ai_failed`)"),
    503: errorContent("This server has no AI model set up (`ai_unavailable`)"),
    401: errorContent("Not signed in"),
    403: errorContent("No active organization, or the user doesn't belong to it"),
    ...readOnlyError,
  },
});

export const importRoutes = new OpenAPIHono<AppEnv>().openapi(structure, async (c) => {
  const provider = c.get("ai");
  if (!provider) throw new ApiError(503, "ai_unavailable", "This server isn't set up to read documents with AI.");
  const ai = { provider, limits: c.get("aiLimits") };
  return c.json(await importStructure(c.get("db"), ai, c.get("organizationId"), c.req.valid("json")), 200);
});
