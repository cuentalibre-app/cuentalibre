// Adds a released version to CHANGELOG.md, newest first, from the release notes GitHub
// generated for it (one line per merged PR, plus new contributors). A version announced in the app
// also gets the picture that apps/web/scripts/announcement-shots.ts drew for it.
//
//   node changelog.mjs release <changelog> <version> <date> <notes file>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const [command, file, version, date, notesFile] = process.argv.slice(2);
if (command !== "release" || !notesFile) {
  throw new Error("usage: changelog.mjs release <changelog> <version> <date> <notes file>");
}

const notes = readFileSync(notesFile, "utf8")
  .split("\n")
  // The version heading already says what changed; the rest moves one level down under it
  .filter((line) => line.trim() !== "## What's Changed")
  .map((line) => (line.startsWith("## ") ? `#${line}` : line))
  .join("\n")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

// GitHub writes each link as a bare URL; a short link reads better here and on the site's /changelog
const tidy = (markdown) =>
  markdown
    .replace(/ by @\S+ in (https:\/\/github\.com\/\S+\/pull\/(\d+))$/gm, " ([#$2]($1))")
    .replace(/ made their first contribution in (https:\/\/github\.com\/\S+\/pull\/(\d+))$/gm, " made their first contribution in [#$2]($1)")
    .replace(/^\*\*Full Changelog\*\*: (https:\/\/github\.com\/\S+\/compare\/(\S+))$/gm, "[Compare $2]($1)");

const text = readFileSync(file, "utf8");
const lines = text.split("\n");
const first = lines.findIndex((line) => line.startsWith("## "));
const head = (first === -1 ? lines : lines.slice(0, first)).join("\n").trimEnd();
const rest = first === -1 ? "" : lines.slice(first).join("\n").trim();

const picture = `apps/site/src/assets/changelog/${version}.webp`;
const image = existsSync(join(dirname(file), picture)) ? `![Screens with what's new in ${version}](${picture})\n\n` : "";
const section = `## ${version} (${date})\n\n${image}${notes}`;
writeFileSync(file, tidy([head, section, rest].filter(Boolean).join("\n\n")) + "\n");
