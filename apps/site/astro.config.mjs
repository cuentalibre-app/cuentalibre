import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

/** Opens links to the demo in their own tab, as the rest of the site does (`demoLinkAttrs`). */
const demoLinksInNewTab = {
  name: "demo-links-in-new-tab",
  element: {
    filter: ["a"],
    visit(node, ctx) {
      if (!/\/demo\/?$/.test(String(node.properties?.href ?? ""))) return;
      ctx.setProperty(node, "target", "_blank");
      ctx.setProperty(node, "rel", ["noopener"]);
    },
  },
};

const element = (tagName, properties, children) => ({ type: "element", tagName, properties, children });
const text = (value) => ({ type: "text", value });

/**
 * Wraps each version of the changelog in a section, so its heading can stay in view while its
 * changes scroll by, and splits that heading, `1.7.0 (2026-12-28)`, to set the date apart.
 */
const changelogVersions = {
  name: "changelog-versions",
  after(root, ctx) {
    if (!ctx.fileURL?.pathname.endsWith("/CHANGELOG.md")) return;
    const intro = [];
    const versions = [];
    for (const node of root.children) {
      const heading = node.type === "element" && node.tagName === "h2" ? ctx.textContent(node) : "";
      const [, version, date] = /^(\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)$/.exec(heading) ?? [];
      if (version) versions.push({ version, date, changes: [] });
      else (versions.at(-1)?.changes ?? intro).push(node);
    }
    const sections = versions.map(({ version, date, changes }) => {
      const day = new Date(date).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
      return element("section", {}, [
        element("h2", {}, [
          element("span", {}, [text(version)]),
          text(" "),
          element("time", { dateTime: date }, [text(day)]),
        ]),
        element("div", {}, changes),
      ]);
    });
    ctx.setField(root, "children", [...intro, ...sections]);
  },
};

export default defineConfig({
  // Public URL of the site, used for canonical links. Set SITE_URL when deploying.
  site: process.env.SITE_URL ?? "http://localhost:4321",
  // Pages are built as `docs.html`, which Cloudflare serves at `/docs`: the URL every link and canonical
  // uses. Folders (`docs/index.html`) would be served at `/docs/`, with a redirect from each link.
  build: { format: "file" },
  trailingSlash: "never",
  markdown: {
    processor: satteri({ hastPlugins: [demoLinksInNewTab, changelogVersions] }),
    // Code blocks take their colors from CSS variables (see global.css)
    shikiConfig: { theme: "css-variables" },
  },
  vite: { plugins: [tailwindcss()] },
  // Lets phones on the LAN open the dev server by the Mac's Bonjour name (`<host>.local`)
  server: { allowedHosts: [".local"] },
  // A CSP in each page that only lets the site's own scripts run, by their hashes. Styles stay
  // inline: code blocks color their tokens with `style` attributes. `public/_headers` adds the rest.
  security: { csp: { styleDirective: { resources: ["'self'", "'unsafe-inline'"] } } },
});
