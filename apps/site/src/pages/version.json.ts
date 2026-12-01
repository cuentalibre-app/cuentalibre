import type { APIRoute } from "astro";
import changelog from "../../../../CHANGELOG.md?raw";

/**
 * The latest release, from the newest version heading of CHANGELOG.md (`## 1.3.9 (2026-12-01)`).
 * Self-hosted apps read it to tell their owner a newer version is out (apps/web/src/lib/update-check.ts).
 */
export const GET: APIRoute = () => {
  const match = /^## (\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)$/m.exec(changelog);
  if (!match) throw new Error("CHANGELOG.md has no version heading");
  const body = JSON.stringify({ version: match[1], date: match[2] });
  return new Response(body, { headers: { "content-type": "application/json" } });
};
