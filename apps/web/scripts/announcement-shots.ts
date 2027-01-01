/*
 * Takes the captures the version announcement shows (src/features/announcements/shots/<version>): the
 * screens in SHOTS, from the demo (sample data, no backend), in light and dark. Then takes the
 * window itself for CHANGELOG.md, which shows it under the version, in English like the rest of it
 * (apps/site/src/assets/changelog/<version>.webp). The release adds it to the changelog.
 *
 *   pnpm --filter @cuentalibre/web announcement-shots
 *
 * For each announced version, change SHOTS to the screens where its news are seen, and translate
 * the texts seen on them in src/i18n/locales/en.json.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUTPUT = fileURLToPath(new URL("../src/features/announcements/shots/", import.meta.url));
const CHANGELOG_OUTPUT = fileURLToPath(new URL("../../site/src/assets/changelog/", import.meta.url));

interface Shot {
  /** The file's name, before its theme. */
  name: string;
  /** Where the announcement places it, as in `Announcement["shots"]`. */
  place: "back" | "middle" | "phone";
  /** The screen's address in the demo. */
  path: string;
  /** Leaves the screen as it should be seen: something selected, scrolled to a section… */
  prepare?: (page: Page) => Promise<void>;
}

/** Runs in the page: turns VERI*FACTU on with the demo's sample certificate and registers its invoices. */
async function registerInvoices() {
  const verifactu = "/src/data/demo-verifactu.ts";
  const sales = "/src/features/sales/sales-store.ts";
  const { demoVerifactu } = await import(verifactu);
  const { salesStore } = await import(sales);
  await demoVerifactu.certificate.save();
  await demoVerifactu.activation({ action: "activate" });
  const invoices = (salesStore.all() as { kind: string; number?: string }[]).filter(
    (doc) => doc.kind === "invoice" && doc.number,
  );
  await demoVerifactu.send(invoices.map((data) => ({ type: "issue", data })));
  // The screens read the activation again
  window.dispatchEvent(new Event("focus"));
}

const SHOTS: Shot[] = [
  {
    name: "records",
    place: "back",
    path: "/ventas/facturas",
    prepare: (page) => page.evaluate(registerInvoices),
  },
  {
    name: "activation",
    place: "middle",
    path: "/configuracion/empresa",
    prepare: async (page) => {
      await page.evaluate(registerInvoices);
      await page.getByText(/^(Activo|Active)$/).waitFor();
      // Says that the demo sends nothing
      await page
        .getByText(/^(Simulación sin envíos a la AEAT|Simulation, nothing is sent to the AEAT)$/)
        .evaluate((note) => note.remove());
      await page
        .locator("section", { has: page.locator("#certificado") })
        .last()
        .evaluate((section) => {
          // Room to bring the last section to the top
          section.closest("main")!.style.paddingBottom = "100vh";
          section.style.scrollMarginTop = "24px";
          section.scrollIntoView();
        });
    },
  },
  {
    name: "invoice",
    place: "phone",
    path: "/ventas/facturas",
    prepare: async (page) => {
      await page.evaluate(registerInvoices);
      await page.locator("main li a[href*='/ventas/facturas/']").first().click();
      await page.getByRole("img", { name: /QR/ }).waitFor();
    },
  },
];

/** Runs in the page: shows the app in a language, also one still in draft. */
async function setLanguage(language: string) {
  const i18n = "/src/i18n/index.ts";
  await (await import(i18n)).setLanguage(language);
}

/** Runs in the page: the version of the latest announcement. */
async function latestVersion() {
  const announcements = "/src/features/announcements/announcements.ts";
  return (await import(announcements)).ANNOUNCEMENTS[0].version as string;
}

/** Runs in the page: opens that version's announcement, which the demo never does by itself. */
async function openWindow(version: string) {
  const store = "/src/features/announcements/announcement-store.ts";
  (await import(store)).openAnnouncement(version);
}

/** Runs in the page: the capture as a WebP `width` pixels wide. */
async function toWebp({ png, width }: { png: string; width: number }) {
  const image = new Image();
  image.src = `data:image/png;base64,${png}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((image.height / image.width) * width);
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.82).split(",")[1]!;
}

// As on Cloud: without them the demo leaves out what needs an API or the site
Object.assign(process.env, { VITE_API_URL: "https://api.cuentalibre.es", VITE_SITE_URL: "https://cuentalibre.es" });
const server = await createServer({ root: ROOT, logLevel: "error", server: { port: 0 } });
await server.listen();
const origin = server.resolvedUrls!.local[0]!.replace(/\/$/, "");
const browser = await chromium.launch();

async function capture(shot: Shot, theme: "light" | "dark", language: "es" | "en" = "es") {
  const phone = shot.place === "phone";
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 700 } : { width: 1080, height: 700 },
    deviceScaleFactor: 2,
    isMobile: phone,
    hasTouch: phone,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    colorScheme: theme,
  });
  await page.addInitScript(() => sessionStorage.setItem("cuentalibre:demo-tour", "skipped"));
  await page.goto(`${origin}/demo${shot.path}`);
  await page.locator("main h1").first().waitFor({ state: "attached" });
  await page.waitForLoadState("networkidle");
  if (language !== "es") await page.evaluate(setLanguage, language);
  await page.locator("[data-demo-banner]").evaluate((banner) => banner.remove());
  // Floating controls (tab bar, help chat) would cover the screen
  await page.addStyleTag({ content: "[class*=fixed] { display: none !important }" });
  await shot.prepare?.(page);
  // Entrances and transitions end
  await page.waitForTimeout(600);
  const png = await (phone ? page : page.locator("main")).screenshot();
  const webp = await page.evaluate(toWebp, { png: png.toString("base64"), width: phone ? 560 : 1240 });
  await page.close();
  return { file: `${shot.name}-${theme}.webp`, data: Buffer.from(webp, "base64") };
}

/** The announcement's window itself, as it opens on a computer in the light theme, but in English. */
async function changelogPicture(version: string) {
  const captures = new Map(
    (await Promise.all(SHOTS.map((shot) => capture(shot, "light", "en")))).map(({ file, data }) => [file, data]),
  );
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    locale: "es-ES",
    colorScheme: "light",
  });
  await page.addInitScript(() => sessionStorage.setItem("cuentalibre:demo-tour", "skipped"));
  await page.goto(`${origin}/demo`);
  await page.locator("main h1").first().waitFor({ state: "attached" });
  await page.evaluate(setLanguage, "en");
  // The window's own captures, changed for the ones in English
  await page.route("**/shots/**", (route) => {
    const english = captures.get(new URL(route.request().url()).pathname.split("/").at(-1)!);
    return english && route.request().resourceType() === "image"
      ? route.fulfill({ contentType: "image/webp", body: english })
      : route.fallback();
  });
  await page.evaluate(openWindow, version);
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  // Only the window, so its corners are transparent; a hairline sets it apart from a white page.
  // Without its buttons, which do nothing in a picture, and with larger text, as the page shows it smaller
  await page.addStyleTag({
    content: `body > :not([role=dialog]) { visibility: hidden !important }
      html, body { background: transparent !important }
      [role=dialog] > button, [role=dialog] a { display: none !important }
      [role=dialog] :is(h2, h2 ~ p, ol, ul) { zoom: 1.2 }
      [role=dialog] { border: 1px solid var(--border) !important; box-shadow: none !important }`,
  });
  await page.waitForLoadState("networkidle");
  // The captures swing into place
  await page.waitForTimeout(1000);
  const png = await dialog.screenshot({ omitBackground: true });
  const webp = await page.evaluate(toWebp, { png: png.toString("base64"), width: 1656 });
  await page.close();
  return Buffer.from(webp, "base64");
}

try {
  // The first page load compiles the app; the rest then run side by side
  const warmUp = await browser.newPage();
  await warmUp.goto(`${origin}/demo`);
  await warmUp.locator("main h1").first().waitFor({ state: "attached" });
  const version = await warmUp.evaluate(latestVersion);
  await warmUp.close();
  const [picture, ...files] = await Promise.all([
    changelogPicture(version),
    ...SHOTS.flatMap((shot) => [capture(shot, "light"), capture(shot, "dark")]),
  ]);
  // Earlier versions keep theirs
  const output = `${OUTPUT}${version}/`;
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  for (const { file, data } of files) writeFileSync(output + file, data);
  mkdirSync(CHANGELOG_OUTPUT, { recursive: true });
  writeFileSync(`${CHANGELOG_OUTPUT}${version}.webp`, picture);
  console.log(`${files.length} captures and the changelog's ${version}.webp.`);
} finally {
  await browser.close();
  await server.close();
}
