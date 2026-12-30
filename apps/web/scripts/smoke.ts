/*
 * Smoke test: opens the built app in a headless browser, under its CSP, and fails if a page doesn't
 * start, reloads by itself or throws an error, or if a screen loaded on demand doesn't open.
 *
 *   pnpm --filter @cuentalibre/web smoke                                the build in dist
 *   pnpm --filter @cuentalibre/web smoke https://app.cuentalibre.es     what is published there
 *
 * On the build it also adds what Cloudflare adds in production, an analytics script the CSP blocks,
 * and answers for the API, so it needs no backend. With SMOKE_REVISION, waits until the address
 * serves that commit. CI runs it on every pull request, and the promotion on production.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { chromium, type Page } from "playwright";
import { preview } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
/** How long each page is watched: a reload loop takes a second or two per turn. */
const WATCH_MS = 6000;
const ANALYTICS = "https://static.cloudflareinsights.com/beacon.min.js";

const published = process.argv[2]?.replace(/\/$/, "");
const server = published ? undefined : await preview({ root: ROOT, logLevel: "error", preview: { port: 0 } });
const origin = published ?? server!.resolvedUrls!.local[0]!.replace(/\/$/, "");
const browser = await chromium.launch();

/** The build's CSP, which the preview server doesn't send. */
function buildCsp() {
  const csp = /^\s*Content-Security-Policy: (.+)$/im.exec(readFileSync(`${ROOT}dist/_headers`, "utf8"))?.[1];
  if (!csp) throw new Error("dist/_headers has no Content-Security-Policy");
  return csp;
}

/** Serves the build as production does. */
async function likeProduction(page: Page) {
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

interface Check {
  name: string;
  path: string;
  /** How many times the page may load. */
  loads: number;
  before?: (page: Page) => Promise<unknown>;
  /** Fails unless the page shows what it should. */
  shows: (page: Page) => Promise<void>;
}

const CHECKS: Check[] = [
  { name: "sign-in", path: "/entrar", loads: 1, shows: (page) => page.locator("h1").first().waitFor({ timeout: 15_000 }) },
  {
    name: "demo",
    path: "/demo",
    loads: 1,
    shows: async (page) => {
      await page.locator('a[href="/demo/ventas/facturas"]').first().click({ timeout: 15_000 });
      await page.getByRole("heading", { level: 1, name: "Facturas emitidas" }).waitFor({ timeout: 15_000 });
      await page.locator("main tbody tr").first().waitFor({ timeout: 15_000 });
    },
  },
  {
    // Halfway through a deployment: one reload, then the notice
    name: "missing script",
    path: "/demo",
    loads: 2,
    before: (page) =>
      page.route("**/assets/index-*.js", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" })),
    shows: (page) => page.getByRole("button", { name: "Volver a cargar" }).waitFor({ timeout: 15_000 }),
  },
];

/** What went wrong, if anything. */
async function run({ path, loads, before, shows }: Check): Promise<string[]> {
  const page = await browser.newPage({ locale: "es-ES", viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => sessionStorage.setItem("cuentalibre:demo-tour", "skipped"));
  const problems: string[] = [];
  let loaded = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) loaded++;
  });
  page.on("pageerror", (error) => problems.push(`threw: ${error.message}`));
  if (!published) await likeProduction(page);
  await before?.(page);
  try {
    await page.goto(origin + path);
    await shows(page);
  } catch (error) {
    // The first lines of Playwright's message say what it was waiting for; the rest is its log
    problems.push(stripVTControlCharacters((error as Error).message).split("\n").slice(0, 3).join(" "));
  }
  await page.waitForTimeout(WATCH_MS);
  if (loaded !== loads) problems.push(`loaded ${loaded} times instead of ${loads}`);
  await page.close();
  return problems;
}

/** Waits for a deployment to reach the address, so the previous version isn't the one tested. */
async function waitForRevision(revision: string) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const html = await fetch(`${origin}/`).then((response) => response.text(), () => "");
    if (html.includes(`content="${revision}"`)) return;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error(`${origin} doesn't serve ${revision}`);
}

try {
  if (process.env.SMOKE_REVISION) await waitForRevision(process.env.SMOKE_REVISION);
  const results = await Promise.all(CHECKS.map(async (check) => ({ name: check.name, problems: await run(check) })));
  for (const { name, problems } of results) {
    console.log(problems.length ? `✗ ${name}\n${problems.map((p) => `    ${p}`).join("\n")}` : `✓ ${name}`);
    if (problems.length) process.exitCode = 1;
  }
} finally {
  await browser.close();
  await server?.close();
}
