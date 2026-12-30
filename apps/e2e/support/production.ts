import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

const HEADERS = new URL("../../web/dist/_headers", import.meta.url);
const ANALYTICS = "https://static.cloudflareinsights.com/beacon.min.js";

/** The build's CSP, which the preview server doesn't send. */
function buildCsp() {
  const csp = /^\s*Content-Security-Policy: (.+)$/im.exec(readFileSync(HEADERS, "utf8"))?.[1];
  if (!csp) throw new Error("dist/_headers has no Content-Security-Policy");
  return csp;
}

/**
 * Serves the build as production does: under its CSP and with what Cloudflare adds to the page, an
 * analytics script the CSP blocks. It also answers for the API, so it needs no backend.
 */
export async function likeProduction(page: Page, origin: string) {
  const csp = buildCsp();
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.isNavigationRequest()) {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        "</body>",
        `<script type="module" src="${ANALYTICS}" crossorigin="anonymous"></script></body>`,
      );
      return route.fulfill({ response, body, headers: { ...response.headers(), "content-security-policy": csp } });
    }
    if (request.url().startsWith(origin)) return route.fallback();
    // The API, with nobody signed in
    return route.fulfill({
      status: 401,
      headers: { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" },
      json: {},
    });
  });
}
