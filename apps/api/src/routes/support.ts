import { supportMessageSchema, type SupportKind } from "@cuentalibre/contracts";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import type { AppEnv } from "../context";
import { SUPPORT_EMAIL } from "../email/account-email-html";
import { describeDevice } from "../email/device";
import { ApiError, errorContent } from "../errors";
import { requireSession } from "../middleware";

const send = createRoute({
  method: "post",
  path: "/support",
  tags: ["Account"],
  summary: "Write to cuentalibre's support",
  description:
    "Sends a question, a suggestion or a problem to cuentalibre Cloud's support by email, signed with the " +
    "user's name and address so the reply goes to them. Only from the app, with a session: an API key can't. " +
    "Self-hosted instances have no support to write to.",
  middleware: [requireSession] as const,
  request: { body: { required: true, content: { "application/json": { schema: supportMessageSchema } } } },
  responses: {
    204: { description: "Sent" },
    401: errorContent("Not signed in, or signed in with an API key"),
    503: errorContent("This server takes no messages to support (`support_unavailable`)"),
  },
});

const SUBJECT: Record<SupportKind, string> = {
  question: "Duda",
  suggestion: "Sugerencia",
  problem: "Algo no funciona",
};

/** The message's first line, cut to fit a subject. */
const gist = (message: string) => {
  const line = message.split("\n")[0]!.trim();
  return line.length > 60 ? `${line.slice(0, 59)}…` : line;
};

export const supportRoutes = new OpenAPIHono<AppEnv>().openapi(send, async (c) => {
  const mailer = c.get("accountMailer");
  // Only cuentalibre Cloud bills, and only it has a support team behind it
  if (!c.get("billing") || !mailer)
    throw new ApiError(503, "support_unavailable", "This server takes no messages to support.");
  const { kind, message, version, screen } = c.req.valid("json");
  const user = c.get("user")!;
  const details = [
    `De: ${user.name} <${user.email}>${user.emailVerified ? "" : " (email sin verificar)"}`,
    `Usuario: ${user.id}`,
    `Empresa: ${c.get("activeOrganizationId") ?? "ninguna"}`,
    version && `Versión: ${version}`,
    screen && `Pantalla: ${screen}`,
    `Dispositivo: ${describeDevice(c.req.header("user-agent")) ?? "desconocido"}`,
  ].filter(Boolean);
  await mailer.send({
    fromName: `${user.name} vía cuentalibre`,
    replyTo: user.email,
    to: [SUPPORT_EMAIL],
    cc: [],
    subject: `[${SUBJECT[kind]}] ${gist(message)}`,
    text: `${message}\n\n--\n${details.join("\n")}\n`,
    attachments: [],
  });
  return c.body(null, 204);
});
