import { execSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** The API's origin when it lives on another one; `/` or nothing means this origin, or the demo alone. */
function apiOrigin(apiUrl: string | undefined) {
  return apiUrl && URL.canParse(apiUrl) ? new URL(apiUrl).origin : undefined;
}

/**
 * Writes `_headers` next to the built app: Cloudflare sends these with every response,
 * and the API sends the same ones when it serves the app (`WEB_DIR`). Styles stay
 * `unsafe-inline` because React renders `style` attributes; scripts never do.
 * Search engines stay off every copy of the app: its pages sit behind a login and the
 * public site (`apps/site`) is what should rank, so a self-hosted instance stays private too.
 */
function securityHeaders(apiUrl: string | undefined, checksUpdates: boolean): Plugin {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    // Object URLs show picked files and logos; maps and Google profile pictures come from their own hosts
    "img-src 'self' data: blob: https://tile.openstreetmap.org https://lh3.googleusercontent.com",
    // Vite inlines the smallest font files
    "font-src 'self' data:",
    // CartoCiudad suggests streets as an address is typed; Nominatim places it on the map;
    // a self-hosted release asks the site for the latest one (src/lib/update-check.ts)
    [
      "connect-src 'self'",
      apiOrigin(apiUrl),
      "https://www.cartociudad.es",
      "https://nominatim.openstreetmap.org",
      checksUpdates && "https://cuentalibre.es",
    ]
      .filter(Boolean)
      .join(" "),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const headers = {
    "Content-Security-Policy": csp,
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "X-Robots-Tag": "noindex, nofollow",
  };
  return {
    name: "security-headers",
    apply: "build",
    generateBundle() {
      const lines = Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`);
      this.emitFile({ type: "asset", fileName: "_headers", source: ["/*", ...lines, ""].join("\n") });
    },
  };
}

/**
 * Zod compiles parsers with `new Function` when it can; the CSP forbids that, so it would only
 * fail its probe and report a violation. Its config lives on `globalThis`, so setting it as zod
 * loads, before any schema is built, keeps it from trying.
 */
const zodWithoutEval: Plugin = {
  name: "zod-without-eval",
  transform(code, id) {
    if (/[\\/]zod[\\/]v4[\\/]core[\\/]core\.js$/.test(id))
      return `(globalThis.__zod_globalConfig ??= {}).jitless = true;\n${code}`;
  },
};

/** Tags the page with the commit it was built from, so anyone can tell which one an environment runs. */
function revisionMeta(revision: string | undefined): Plugin {
  return {
    name: "revision-meta",
    apply: "build",
    transformIndexHtml: () => (revision ? [{ tag: "meta", attrs: { name: "revision", content: revision } }] : []),
  };
}

/**
 * Link previews need the image's full URL, and the app doesn't know its own origin when it's
 * built, so it points at the site's preview image; without a site there's no image.
 */
function previewImage(siteUrl: string | undefined): Plugin {
  const image = siteUrl && URL.canParse(siteUrl) ? new URL("/og.png", siteUrl).href : undefined;
  return {
    name: "preview-image",
    transformIndexHtml: () =>
      image
        ? [
            { tag: "meta", attrs: { property: "og:image", content: image } },
            { tag: "meta", attrs: { property: "og:image:width", content: "1200" } },
            { tag: "meta", attrs: { property: "og:image:height", content: "630" } },
          ]
        : [],
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  // Builds get the commit from CI; the dev server names the one it runs, for the help page
  const revision =
    env.VITE_REVISION || (command === "serve" ? execSync("git rev-parse HEAD").toString().trim() : undefined);
  return {
    plugins: [
      react(),
      tailwindcss(),
      zodWithoutEval,
      // Without a site it is self-hosted, and with a version it is a release that can look for a newer one
      securityHeaders(env.VITE_API_URL, !env.VITE_SITE_URL && !!env.VITE_VERSION),
      revisionMeta(revision),
      previewImage(env.VITE_SITE_URL),
    ],
    define: revision ? { "import.meta.env.VITE_REVISION": JSON.stringify(revision) } : {},
    // Lets phones on the LAN open the dev server by the Mac's Bonjour name (`<host>.local`)
    server: { allowedHosts: [".local"] },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  };
});
