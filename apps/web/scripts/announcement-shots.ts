/*
 * Takes the captures the version announcement shows (src/features/announcements/shots): the
 * screens in SHOTS, from the demo (sample data, no backend), in light and dark.
 *
 *   pnpm --filter @cuentalibre/web announcement-shots
 *
 * For each announced version, change SHOTS to the screens where its news are seen.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUTPUT = fileURLToPath(new URL("../src/features/announcements/shots/", import.meta.url));

interface Shot {
  /** The file's name, before its theme. */
  name: string;
  /** The screen's address in the demo. */
  path: string;
  phone?: boolean;
  /** Leaves the screen as it should be seen: something selected, scrolled to a section… */
  prepare?: (page: Page) => Promise<void>;
}

const SHOTS: Shot[] = [
  { name: "installments", path: "/configuracion/impuestos" },
  {
    name: "selection",
    path: "/ventas/facturas",
    prepare: async (page) => {
      for (let row = 0; row < 3; row++) await page.locator("tbody input[type=checkbox]").nth(row).click();
      await page.mouse.move(5, 5);
    },
  },
  {
    name: "templates",
    path: "/configuracion/facturas",
    phone: true,
    prepare: (page) =>
      page
        .getByRole("heading", { name: "Plantilla de factura" })
        .evaluate((heading) => window.scrollTo(0, heading.getBoundingClientRect().top + window.scrollY - 50)),
  },
];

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

async function capture(shot: Shot, theme: "light" | "dark") {
  const page = await browser.newPage({
    viewport: shot.phone ? { width: 390, height: 700 } : { width: 1080, height: 700 },
    deviceScaleFactor: 2,
    isMobile: shot.phone,
    hasTouch: shot.phone,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    colorScheme: theme,
  });
  await page.addInitScript(() => sessionStorage.setItem("cuentalibre:demo-tour", "skipped"));
  await page.goto(`${origin}/demo${shot.path}`);
  await page.locator("main h1").first().waitFor({ state: "attached" });
  await page.waitForLoadState("networkidle");
  await page.locator("[data-demo-banner]").evaluate((banner) => banner.remove());
  // Floating controls (tab bar, help chat) would cover the screen
  await page.addStyleTag({ content: "[class*=fixed] { display: none !important }" });
  await shot.prepare?.(page);
  // Entrances and transitions end
  await page.waitForTimeout(600);
  const png = await (shot.phone ? page : page.locator("main")).screenshot();
  const webp = await page.evaluate(toWebp, { png: png.toString("base64"), width: shot.phone ? 560 : 1240 });
  await page.close();
  return { file: `${shot.name}-${theme}.webp`, data: Buffer.from(webp, "base64") };
}

try {
  // The first page load compiles the app; the rest then run side by side
  const warmUp = await browser.newPage();
  await warmUp.goto(`${origin}/demo`);
  await warmUp.locator("main h1").first().waitFor({ state: "attached" });
  await warmUp.close();
  const files = await Promise.all(SHOTS.flatMap((shot) => [capture(shot, "light"), capture(shot, "dark")]));
  rmSync(OUTPUT, { recursive: true, force: true });
  mkdirSync(OUTPUT, { recursive: true });
  for (const { file, data } of files) writeFileSync(OUTPUT + file, data);
  console.log(`${files.length} captures.`);
} finally {
  await browser.close();
  await server.close();
}
