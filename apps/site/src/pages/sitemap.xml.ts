import type { APIRoute } from "astro";
import { docHref, docPages } from "../docs";

/** The site's own pages, one per file next to this one; a new page joins the sitemap by itself. */
const pagePaths = Object.keys(import.meta.glob(["./*.astro", "!./404.astro"])).map((file) => {
  const name = file.slice(2, -".astro".length);
  return name === "index" ? "/" : `/${name}`;
});

/** Every page of the site, for search engines. */
export const GET: APIRoute = async ({ site }) => {
  const paths = [...pagePaths, ...(await docPages()).map(docHref)];
  const urls = paths.map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`).join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8" } });
};
