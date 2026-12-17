/*
 * Drafts what's new in a released version for the community (Discord, Reddit): in Spanish, without
 * technical words, with screenshots of the demo where they help. It sends the draft to a private
 * Discord channel for the maintainer to review and post by hand; nothing goes public from here.
 *
 *   NEWS_AI_API_KEY=… NEWS_AI_MODEL=… NEWS_DISCORD_WEBHOOK=… pnpm --filter @cuentalibre/web release-news v1.4.4
 *
 * The version's PRs come from its GitHub Release (`gh`, so GH_TOKEN in CI). The repository is
 * public, and so are its CI logs: the draft is never printed.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SCREENS = fileURLToPath(new URL("../../site/src/content/docs/guia/pantallas.md", import.meta.url));
const MAX_SCREENSHOTS = 4;

const tag = process.argv[2];
if (!tag?.startsWith("v")) throw new Error("usage: release-news.ts <v-version>");
const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};
const apiKey = env("NEWS_AI_API_KEY");
const model = env("NEWS_AI_MODEL");
const webhook = env("NEWS_DISCORD_WEBHOOK");

const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf8" });

// The release notes link every PR merged in the version
const notes = JSON.parse(gh("release", "view", tag, "--json", "body")).body as string;
const numbers = [...new Set([...notes.matchAll(/\/pull\/(\d+)/g)].map((match) => match[1]!))];
const prs = numbers.map((number) => {
  const pr = JSON.parse(gh("pr", "view", number, "--json", "title,body")) as { title: string; body: string };
  return `### #${number} ${pr.title}\n\n${pr.body.replace(/🤖 Generated with .*$/s, "").trim()}`;
});

// The screens the draft may show, by their demo address; a record's page has no fixed address
const screens = [...readFileSync(SCREENS, "utf8").matchAll(/^## (.+)\n\nDirección: (\S+)$/gm)]
  .filter((match) => !match[2]!.includes(":"))
  .map((match) => ({ title: match[1]!, path: match[2]! }));

const instructions = `Escribes las novedades de cuentalibre para su comunidad de Discord y su subreddit.
cuentalibre es una aplicación libre y gratuita de contabilidad e impuestos para autónomos en España, que cualquiera puede instalar en su propio servidor.

Te paso los cambios de la versión ${tag.slice(1)}: un pull request por cambio, escritos para programadores y en inglés.

- Escribe en español de España, tuteando, para autónomos que no saben de programación. Nada de jerga técnica (API, endpoint, migración, refactor, CI, PR, commit…).
- Sé breve y fácil de leer: frases cortas, sin introducciones ni despedidas. Menos es más.
- Cuenta qué puede hacer ahora la persona, no cómo está hecho. Empieza por lo más útil.
- Deja fuera lo que no nota quien usa la aplicación: cambios internos, pruebas, dependencias, despliegue, documentación para programadores. Junta los arreglos pequeños en una sola línea.
- No inventes nada que no esté en los cambios. Con impuestos y facturas sé exacto: si no está claro cómo funciona, no lo cuentes.
- No promociones ningún plan de pago ni la versión en la nube; habla de la aplicación libre y gratuita.
- No nombres ningún programa de contabilidad comercial.
- Si nada lo nota quien usa la aplicación, devuelve una sola novedad que lo diga en una frase corta.

Devuelve items: la lista de novedades, de la más útil a la menos, la misma para Discord y Reddit. Cada una:
- text: una o dos frases cortas en Markdown, empezando por un emoji que encaje.
- screenshots: capturas de las pantallas donde se ve esa novedad, solo si se ve de verdad en ellas; ninguna si no. Elige la dirección (path) de esta lista, tal cual; mobile si el cambio es del móvil. ${MAX_SCREENSHOTS} como mucho entre todas.

Pantallas:
${screens.map((screen) => `- ${screen.path}: ${screen.title}`).join("\n")}`;

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "screenshots"],
        properties: {
          text: { type: "string" },
          screenshots: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["path", "mobile"],
              properties: { path: { type: "string" }, mobile: { type: "boolean" } },
            },
          },
        },
      },
    },
  },
};

interface Draft {
  items: { text: string; screenshots: { path: string; mobile: boolean }[] }[];
}

const response = await fetch("https://api.openai.com/v1/responses", {
  method: "POST",
  headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
  body: JSON.stringify({
    model,
    instructions,
    input: prs.join("\n\n"),
    text: { format: { type: "json_schema", name: "novedades", strict: true, schema } },
  }),
});
if (!response.ok) throw new Error(`OpenAI answered ${response.status}: ${await response.text()}`);
const answer = (await response.json()) as { output: { type: string; content?: { type: string; text: string }[] }[] };
const text = answer.output
  .flatMap((item) => (item.type === "message" ? (item.content ?? []) : []))
  .find((part) => part.type === "output_text")?.text;
if (!text) throw new Error("OpenAI returned no text");
const draft = JSON.parse(text) as Draft;

// Screenshots of the demo (sample data), as screens.ts walks it
const known = new Set(screens.map((screen) => screen.path));
const shots = draft.items
  .flatMap((item, index) => item.screenshots.filter((shot) => known.has(shot.path)).map((shot) => ({ ...shot, index })))
  .slice(0, MAX_SCREENSHOTS);
const images: { name: string; data: Buffer; index: number }[] = [];
if (shots.length > 0) {
  Object.assign(process.env, { VITE_API_URL: "https://api.cuentalibre.es", VITE_SITE_URL: "https://cuentalibre.es" });
  const server = await createServer({ root: ROOT, logLevel: "error", server: { port: 5198 } });
  await server.listen();
  const origin = server.resolvedUrls!.local[0]!.replace(/\/$/, "");
  // The guide writes a period as "trimestre" or "año"; the demo opens the period it would pick today
  const { defaultPeriod, periodKey } = (await server.ssrLoadModule(
    "@cuentalibre/core",
  )) as typeof import("@cuentalibre/core");
  const today = defaultPeriod(new Date());
  const periods: Record<string, string> = { trimestre: periodKey(today), año: String(today.year) };
  const address = (path: string) =>
    path.replace(/periodo=(trimestre|año)$/, (_, period: string) => `periodo=${periods[period]}`);
  const browser = await chromium.launch();
  try {
    for (const [i, shot] of shots.entries()) {
      const page = await browser.newPage({
        viewport: shot.mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        deviceScaleFactor: 2,
        isMobile: shot.mobile,
        hasTouch: shot.mobile,
        locale: "es-ES",
        timezoneId: "Europe/Madrid",
      });
      await page.addInitScript(() => sessionStorage.setItem("cuentalibre:demo-tour", "skipped"));
      await page.goto(`${origin}/demo${shot.path === "/" ? "" : address(shot.path)}`);
      await page.locator("main h1").first().waitFor({ state: "attached", timeout: 10_000 });
      await page.waitForLoadState("networkidle");
      // The demo's banner asks to sign up: the news show the app, not an offer
      await page.locator("[data-demo-banner]").evaluate((banner) => banner.remove());
      images.push({ name: `captura-${i + 1}.png`, data: await page.screenshot(), index: shot.index });
      await page.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
}

// The title, then each change with its screenshots under it, one message each, as they're posted
const send = async (content: string, files: { name: string; data: Buffer; type: string }[] = []) => {
  const form = new FormData();
  form.append("payload_json", JSON.stringify({ content: content.slice(0, 2000), allowed_mentions: { parse: [] } }));
  files.forEach((file, i) =>
    form.append(`files[${i}]`, new Blob([new Uint8Array(file.data)], { type: file.type }), file.name),
  );
  const sent = await fetch(webhook, { method: "POST", body: form });
  if (!sent.ok) throw new Error(`Discord answered ${sent.status}: ${await sent.text()}`);
};
const title = `**cuentalibre ${tag.slice(1)} 🎉**`;
const lines = draft.items.map((item) => `- ${item.text}`);
const markdown = `${title}\n\n${lines.join("\n")}\n`;
await send(`Borrador de novedades de ${tag}, para revisar antes de publicar en Discord y Reddit.`, [
  { name: "novedades.md", data: Buffer.from(markdown), type: "text/markdown" },
]);
await send(title);
for (const [index, line] of lines.entries()) {
  const own = images.filter((image) => image.index === index);
  await send(
    line,
    own.map((image) => ({ name: image.name, data: image.data, type: "image/png" })),
  );
}
console.log(`Sent the draft for ${tag} with ${images.length} screenshots.`);
