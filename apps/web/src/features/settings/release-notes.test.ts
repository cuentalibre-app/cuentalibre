import { describe, expect, it } from "vitest";
import { parseInline, parseReleaseNotes, releaseNotesFor } from "./release-notes";

const page = `---
title: "Novedades"
---

Intro.

## 1.3.9 (1 de diciembre de 2026)

- Uno.
- Dos.

## 1.3.3 (20 de noviembre de 2026)

- Tres.

## 1.3.0 a 1.3.2 (20 de noviembre de 2026)

- Cuatro.
`;

describe("release notes", () => {
  const notes = parseReleaseNotes(page);

  it("reads each version's heading and points", () => {
    expect(notes).toEqual([
      { title: "1.3.9 (1 de diciembre de 2026)", items: ["Uno.", "Dos."] },
      { title: "1.3.3 (20 de noviembre de 2026)", items: ["Tres."] },
      { title: "1.3.0 a 1.3.2 (20 de noviembre de 2026)", items: ["Cuatro."] },
    ]);
  });

  it("finds a version's entry, also inside a range", () => {
    expect(releaseNotesFor(notes, "1.3.3")?.items).toEqual(["Tres."]);
    expect(releaseNotesFor(notes, "1.3.1")?.items).toEqual(["Cuatro."]);
  });

  it("gives a commit, or a version without notes, the newest", () => {
    expect(releaseNotesFor(notes, "a1b2c3d")?.items).toEqual(["Uno.", "Dos."]);
    expect(releaseNotesFor(notes, "1.3.5")?.items).toEqual(["Uno.", "Dos."]);
    expect(releaseNotesFor(notes, undefined)?.items).toEqual(["Uno.", "Dos."]);
  });

  it("splits bold text and links out of a point", () => {
    expect(parseInline("En **Datos personales** lo explican los [términos](https://x.es/t).")).toEqual([
      { text: "En " },
      { bold: "Datos personales" },
      { text: " lo explican los " },
      { link: "términos", href: "https://x.es/t" },
      { text: "." },
    ]);
  });
});
