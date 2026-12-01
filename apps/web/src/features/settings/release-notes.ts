/** One version's entry on the site's Novedades page: its heading and its points, in Markdown. */
export interface ReleaseNotes {
  /** Such as «1.3.9 (1 de diciembre de 2026)». */
  title: string;
  items: string[];
}

/** The entries of the Novedades page, newest first, from its Markdown. */
export function parseReleaseNotes(markdown: string): ReleaseNotes[] {
  return markdown
    .split(/^## /m)
    .slice(1)
    .map((block) => {
      const [title = "", ...lines] = block.split("\n");
      return {
        title: title.trim(),
        items: lines.filter((line) => line.startsWith("- ")).map((line) => line.slice(2).trim()),
      };
    });
}

/**
 * The entry for `version`; development and staging builds, named by a commit, get the newest.
 * Several versions may share an entry («1.3.0 a 1.3.2»).
 */
export function releaseNotesFor(notes: ReleaseNotes[], version: string | undefined): ReleaseNotes | undefined {
  const own = notes.find((entry) => {
    const [first, , last] = entry.title.split(" ");
    if (first === version) return true;
    return Boolean(version && last && /^\d/.test(last) && inRange(version, first!, last));
  });
  return own ?? notes[0];
}

const parts = (version: string) => version.split(".").map(Number);
const compare = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};
const inRange = (version: string, first: string, last: string) =>
  /^\d+\.\d+\.\d+$/.test(version) && compare(version, first) >= 0 && compare(version, last) <= 0;

/** A point's text split into plain runs, **bold** runs and [links](url). */
export type Inline = { text: string } | { bold: string } | { link: string; href: string };

export function parseInline(markdown: string): Inline[] {
  return markdown
    .split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/)
    .filter(Boolean)
    .map((run) => {
      const bold = /^\*\*(.+)\*\*$/.exec(run);
      if (bold) return { bold: bold[1]! };
      const link = /^\[(.+)\]\((.+)\)$/.exec(run);
      if (link) return { link: link[1]!, href: link[2]! };
      return { text: run };
    });
}
