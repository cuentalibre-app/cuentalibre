import { viesCheckRequestSchema, viesCheckSchema } from "@cuentalibre/contracts";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import type { AppEnv } from "../context";
import { errorContent } from "../errors";
import { requireOrganization } from "../middleware";
import { checkVatNumber } from "../vies";

const check = createRoute({
  method: "post",
  path: "/vies-checks",
  tags: ["Contacts"],
  summary: "Check an EU VAT number against VIES",
  description:
    "Asks VIES whether a VAT number of another EU member state is registered for intra-EU operations, " +
    "naming the organization as the requester. Nothing is saved: store the answer on the contact as " +
    "`viesCheck`, with `vies` set to its `valid`.",
  middleware: [requireOrganization] as const,
  request: { body: { required: true, content: { "application/json": { schema: viesCheckRequestSchema } } } },
  responses: {
    200: { description: "VIES's answer", content: { "application/json": { schema: viesCheckSchema } } },
    400: errorContent("Not a VAT number of another EU member state"),
    401: errorContent("Not signed in"),
    403: errorContent("No active organization, or the user doesn't belong to it"),
    503: errorContent("VIES, or the member state's register, isn't answering"),
  },
});

export const viesRoutes = new OpenAPIHono<AppEnv>().openapi(check, async (c) => {
  const { taxId, country } = c.req.valid("json");
  return c.json(await checkVatNumber(c, taxId, country), 200);
});
