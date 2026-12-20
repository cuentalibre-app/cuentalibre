/*
 * Writes the template picker's thumbnails (src/features/sales/template-thumbnails/*.webp):
 * the real PDF of a sample invoice in each template, with the default font and colors.
 *
 * It serves the app with Vite, opens the demo (its issuer, no backend) in a headless browser,
 * prints the sample with sales-pdf.ts and draws its first page with pdf.js, so the thumbnails
 * are the very PDF users get.
 *
 *   pnpm --filter @cuentalibre/web thumbnails
 *
 * Run it after changing the layout of a template in sales-pdf.ts.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUTPUT = fileURLToPath(new URL("../src/features/sales/template-thumbnails/", import.meta.url));
const PDFJS = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
/** Pixels across: twice the width the picker shows them at. */
const WIDTH = 288;

/** Runs in the page: each template's sample, as a WebP data URL. */
async function draw({ pdfjs, sales, width }: Record<"pdfjs" | "sales", string> & { width: number }) {
  const lib = await import(/* @vite-ignore */ `${pdfjs}/build/pdf.min.mjs`);
  lib.GlobalWorkerOptions.workerSrc = `${pdfjs}/build/pdf.worker.min.mjs`;
  // The app's own modules, as the demo loaded them
  const pdf = await import(/* @vite-ignore */ `${sales}/sales-pdf.ts`);
  const settings = await import(/* @vite-ignore */ `${sales}/invoice-settings.ts`);
  const options = settings.printOptions("invoice", settings.DEFAULT_SETTINGS);
  const images: Record<string, string> = {};
  for (const { value } of settings.TEMPLATES as { value: string }[]) {
    const bytes = pdf
      .samplePdf("invoice", { ...options, look: { ...options.look, template: value } })
      .output("arraybuffer");
    const file = await lib.getDocument({ data: bytes, standardFontDataUrl: `${pdfjs}/standard_fonts/` }).promise;
    const page = await file.getPage(1);
    const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    const canvas = Object.assign(document.createElement("canvas"), {
      width: Math.round(viewport.width),
      height: Math.round(viewport.height),
    });
    await page.render({ canvas, viewport }).promise;
    images[value] = canvas.toDataURL("image/webp", 0.9);
  }
  return images;
}

const server = await createServer({ root: ROOT, logLevel: "error", server: { port: 0 } });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(`${server.resolvedUrls!.local[0]!.replace(/\/$/, "")}/demo`);
  await page.locator("main h1").first().waitFor({ state: "attached" });
  const images = await page.evaluate(draw, { pdfjs: `/@fs${PDFJS}`, sales: "/src/features/sales", width: WIDTH });
  mkdirSync(OUTPUT, { recursive: true });
  for (const [template, url] of Object.entries(images))
    writeFileSync(`${OUTPUT}${template}.webp`, Buffer.from(url.split(",")[1]!, "base64"));
  console.log(`${Object.keys(images).length} thumbnails.`);
} finally {
  await browser.close();
  await server.close();
}
