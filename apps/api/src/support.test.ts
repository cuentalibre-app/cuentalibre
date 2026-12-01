import { describe, expect, it } from "vitest";
import { SUPPORT_EMAIL } from "./email/account-email-html";
import { accountEmails, signUp } from "./test/harness";
import { billingApp } from "./test/stripe";
import { errorCode } from "./test/sync";

const write = (body: unknown, headers: Record<string, string> = {}) => ({ method: "POST", body, headers });

describe("POST /v1/support", () => {
  it("emails support, with the reply going to the user", async () => {
    const ana = await signUp("Ana", billingApp);
    const response = await ana.request(
      "/v1/support",
      write(
        {
          kind: "problem",
          message: "  El PDF no se descarga\nal pulsar el botón.  ",
          version: "1.3.9",
          screen: "/ventas",
        },
        { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0 Safari/537.36" },
      ),
    );
    expect(response.status).toBe(204);
    const email = accountEmails.at(-1)!;
    expect(email).toMatchObject({
      to: [SUPPORT_EMAIL],
      replyTo: ana.email,
      fromName: "Ana vía cuentalibre",
      subject: "[Algo no funciona] El PDF no se descarga",
    });
    expect(email.text).toMatch(/^El PDF no se descarga\nal pulsar el botón\.\n\n--\n/);
    expect(email.text).toContain(`De: Ana <${ana.email}> (email sin verificar)`);
    expect(email.text).toContain("Versión: 1.3.9");
    expect(email.text).toContain("Pantalla: /ventas");
    expect(email.text).toContain("Dispositivo: Chrome en macOS");
  });

  it("cuts a long first line to fit the subject", async () => {
    const ana = await signUp("Ana", billingApp);
    await ana.request("/v1/support", write({ kind: "suggestion", message: "a".repeat(80) }));
    expect(accountEmails.at(-1)!.subject).toBe(`[Sugerencia] ${"a".repeat(59)}…`);
  });

  it("rejects an empty message", async () => {
    const ana = await signUp("Ana", billingApp);
    const response = await ana.request("/v1/support", write({ kind: "question", message: "   " }));
    expect(response.status).toBe(400);
  });

  it("needs a session", async () => {
    const response = await billingApp.request("/v1/support", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "question", message: "Hola" }),
    });
    expect(response.status).toBe(401);
  });

  it("is unavailable on an instance without Cloud's support", async () => {
    const ana = await signUp("Ana");
    const response = await ana.request("/v1/support", write({ kind: "question", message: "Hola" }));
    expect(response.status).toBe(503);
    expect(await errorCode(response)).toBe("support_unavailable");
  });
});
