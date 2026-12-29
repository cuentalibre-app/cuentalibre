/*
 * Takes the captures the version announcement shows (src/features/announcements/shots/<version>): the
 * screens in SHOTS, from the demo (sample data, no backend), in light and dark. Also draws the
 * picture of them that CHANGELOG.md shows under the version, in English like the rest of it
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

const SHOTS: Shot[] = [
  {
    name: "installments",
    place: "middle",
    path: "/configuracion/impuestos",
    // Shows who is exempt from form 130
    prepare: async (page) => {
      await page.getByRole("combobox", { name: /^(Cómo pagas el 130|How you pay form 130)/ }).click();
      await page.getByRole("option", { name: /^(No tengo que presentarlo|I don't have to file it)$/ }).click();
      // Closing, the list gives the focus back to the field, whose ring would show
      await page.getByRole("listbox").waitFor({ state: "detached" });
      await page.locator("main [role=combobox]:focus").blur();
      await page.mouse.move(5, 5);
    },
  },
  {
    name: "selection",
    place: "back",
    path: "/ventas/facturas",
    prepare: async (page) => {
      for (let row = 0; row < 3; row++) await page.locator("tbody input[type=checkbox]").nth(row).click();
      await page.mouse.move(5, 5);
    },
  },
  {
    name: "templates",
    place: "phone",
    path: "/configuracion/facturas",
    prepare: (page) =>
      page
        .getByRole("heading", { name: /^(Plantilla de factura|Invoice template)$/ })
        .evaluate((heading) => window.scrollTo(0, heading.getBoundingClientRect().top + window.scrollY - 50)),
  },
];

/** Runs in the page: shows the app in a language, also one still in draft. */
async function setLanguage(language: string) {
  const i18n = "/src/i18n/index.ts";
  await (await import(i18n)).setLanguage(language);
}

/** Runs in the page: covers it with the window's drawing of those captures, and gives the announced version. */
async function drawStage(shots: Record<Shot["place"], string>) {
  const stage = "/src/features/announcements/draw-stage.tsx";
  return (await import(stage)).drawStage(shots) as Promise<string>;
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

/** The drawing for the changelog, as in the window's light theme. */
async function changelogPicture() {
  const captures = await Promise.all(
    SHOTS.map(async (shot) => {
      const { data } = await capture(shot, "light", "en");
      return [shot.place, `data:image/webp;base64,${data.toString("base64")}`] as const;
    }),
  );
  const page = await browser.newPage({
    viewport: { width: 1024, height: 576 },
    deviceScaleFactor: 2,
    colorScheme: "light",
  });
  await page.goto(`${origin}/demo`);
  await page.locator("main h1").first().waitFor({ state: "attached" });
  const version = await page.evaluate(drawStage, Object.fromEntries(captures) as Record<Shot["place"], string>);
  // The captures swing into place
  await page.waitForTimeout(1000);
  const png = await page.locator("#announcement-stage").screenshot();
  const webp = await page.evaluate(toWebp, { png: png.toString("base64"), width: 1520 });
  await page.close();
  return { version, file: `${version}.webp`, data: Buffer.from(webp, "base64") };
}

try {
  // The first page load compiles the app; the rest then run side by side
  const warmUp = await browser.newPage();
  await warmUp.goto(`${origin}/demo`);
  await warmUp.locator("main h1").first().waitFor({ state: "attached" });
  await warmUp.close();
  const [picture, ...files] = await Promise.all([
    changelogPicture(),
    ...SHOTS.flatMap((shot) => [capture(shot, "light"), capture(shot, "dark")]),
  ]);
  // Earlier versions keep theirs
  const output = `${OUTPUT}${picture.version}/`;
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  for (const { file, data } of files) writeFileSync(output + file, data);
  mkdirSync(CHANGELOG_OUTPUT, { recursive: true });
  writeFileSync(CHANGELOG_OUTPUT + picture.file, picture.data);
  console.log(`${files.length} captures and the changelog's ${picture.file}.`);
} finally {
  await browser.close();
  await server.close();
}
