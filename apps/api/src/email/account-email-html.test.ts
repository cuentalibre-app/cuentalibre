import { describe, expect, it } from "vitest";
import { passwordResetEmail, verificationCodeEmail, welcomeEmail } from "./account-emails";

const origin = { at: new Date("2026-11-30T15:04:00Z"), device: "Chrome en macOS" };

describe("account emails in HTML", () => {
  it("escapes what people typed", () => {
    const { html } = verificationCodeEmail({ name: "<b>Ana</b> & co", email: "ana@example.com" }, "123456", {
      cloud: false,
    });
    expect(html).toContain("Hola, &lt;b&gt;Ana&lt;/b&gt; &amp; co:");
    expect(html).not.toContain("<b>Ana</b>");
  });

  it("links the button and its fallback to the reset link, escaped, and puts it in the text version", () => {
    const url = "https://app.example.com/v1/auth/reset-password/abc?callbackURL=x&y=1";
    const { html, text } = passwordResetEmail({ name: "Ana", email: "ana@example.com" }, url, origin, {
      cloud: false,
    });
    expect(
      html!.match(/href="https:\/\/app\.example\.com\/v1\/auth\/reset-password\/abc\?callbackURL=x&amp;y=1"/g),
    ).toHaveLength(2);
    expect(text).toContain(url);
  });

  it("opens every web link in a new tab", () => {
    const { html } = passwordResetEmail({ name: "Ana", email: "ana@example.com" }, "https://x", origin, {
      cloud: true,
    });
    const links = html!.match(/<a href="https?:[^>]*>/g)!;
    expect(links.length).toBeGreaterThan(3);
    for (const link of links) expect(link).toContain('target="_blank" rel="noopener"');
  });

  it("says when and from what a password reset was asked for, in Spain's time", () => {
    const { html, text } = passwordResetEmail({ name: "Ana", email: "ana@example.com" }, "https://x", origin, {
      cloud: false,
    });
    expect(html).toContain("30 de noviembre de 2026, 16:04");
    expect(html).toContain("Chrome en macOS");
    expect(text).toContain("Pedido el 30 de noviembre de 2026, 16:04 desde Chrome en macOS.");
  });

  it("offers Cloud's support and legal pages only from Cloud", () => {
    const to = { name: "Ana", email: "ana@example.com" };
    const cloud = verificationCodeEmail(to, "123456", { cloud: true });
    expect(cloud.replyTo).toBe("soporte@cuentalibre.es");
    expect(cloud.html).toContain("mailto:soporte@cuentalibre.es");
    expect(cloud.html).toContain("https://cuentalibre.es/aviso-legal");
    expect(cloud.text).toContain("soporte@cuentalibre.es");

    const selfHosted = verificationCodeEmail(to, "123456", { cloud: false });
    expect(selfHosted.replyTo).toBeUndefined();
    expect(selfHosted.html).not.toContain("soporte@");
    expect(selfHosted.html).not.toContain("aviso-legal");
    expect(selfHosted.text).not.toContain("soporte@");
  });

  it("heads the white sheet with the logo alone, ruled off like an invoice", () => {
    const { html } = verificationCodeEmail({ name: "Ana", email: "ana@example.com" }, "123456", { cloud: false });
    expect(html).toMatch(/border-bottom:1\.5px solid/);
    // The inbox shows when it arrived and the subject what it is about
    expect(html).not.toMatch(/text-transform:uppercase/);
    expect(html).not.toMatch(/\d{2}\/\d{2}\/\d{4}/);
    expect(html).not.toMatch(/background:#f3f3f1/);
  });

  it("loads the welcome animation from the public site, which no login guards", () => {
    const { html } = welcomeEmail(
      { name: "Ana", email: "ana@example.com" },
      { name: "Ana SL", trialEnd: null },
      "https://app-staging.example.com",
      { cloud: false },
    );
    expect(html).toContain('src="https://cuentalibre.es/email/bienvenida.gif"');
  });
});
