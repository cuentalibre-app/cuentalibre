import { describe, expect, it } from "vitest";
import { baseKey, flatten, requiredKeys, translatedPercent, type Messages } from "./catalog";
import { DRAFT_LANGUAGES, LANGUAGES, byProgress, draftProgress, parseLanguage } from "./index";

const locales = import.meta.glob<Messages>("./locales/*.json", { eager: true, import: "default" });
const read = (file: string) => locales[`./locales/${file}`]!;

const variables = (text: string) => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort();
const tags = (text: string) => (text.match(/<[^<>]+>/g) ?? []).sort();

const source = flatten(read("es.json"));
const sourceKeys = new Set([...source.keys()].map(baseKey));
const files = Object.keys(locales)
  .map((path) => path.replace("./locales/", ""))
  .filter((file) => file !== "es.json");

describe("translations", () => {
  it("has a file for every published language", () => {
    for (const { code } of LANGUAGES) {
      expect(read(`${code}.json`)).toBeDefined();
    }
  });

  // Drafts may lag behind, but a published language must translate every text
  it("translates every text in published languages", () => {
    for (const { code } of LANGUAGES) {
      const keys = new Set(flatten(read(`${code}.json`)).keys());
      expect(
        requiredKeys(code).filter((key) => !keys.has(key)),
        code,
      ).toEqual([]);
    }
  });

  it("lists every language once, as published or as a draft", () => {
    const codes: string[] = [...LANGUAGES, ...DRAFT_LANGUAGES].map(({ code }) => code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(files.filter((file) => !codes.includes(file.replace(".json", "")))).toEqual([]);
  });

  it("offers a draft once it has a file", () => {
    expect(parseLanguage("gl")).toBe("gl");
    expect(parseLanguage("eu")).toBe("es");
    expect(parseLanguage(null)).toBe("es");
  });

  it("measures how much of each draft is translated", async () => {
    const progress = await draftProgress();
    expect([...progress.keys()]).toEqual(DRAFT_LANGUAGES.map(({ code }) => code));
    expect(progress.get("gl")).toBeGreaterThan(0);
    expect(translatedPercent("es", read("es.json"))).toBe(100);
    expect(translatedPercent("eu", {})).toBe(0);
  });

  it("puts the most translated languages first and keeps the order of the rest", () => {
    const languages = [{ code: "ca" }, { code: "eu" }, { code: "en" }, { code: "gl" }];
    const order = byProgress(
      languages,
      new Map([
        ["en", 3],
        ["gl", 8],
        ["ca", 0],
        ["eu", 0],
      ]),
    );
    expect(order.map(({ code }) => code)).toEqual(["gl", "en", "ca", "eu"]);
  });

  // A language may be partial (missing texts show in Spanish), but never invent keys or variables
  describe.each(files)("%s", (file) => {
    const translation = flatten(read(file));

    it("only translates keys the Spanish source has", () => {
      expect([...translation.keys()].filter((key) => !sourceKeys.has(baseKey(key)))).toEqual([]);
    });

    it("keeps the variables and component tags of each text", () => {
      for (const [key, text] of translation) {
        const original = source.get(key) ?? source.get(`${baseKey(key)}_other`) ?? "";
        expect(variables(text), key).toEqual(variables(original));
        expect(tags(text), key).toEqual(tags(original));
      }
    });
  });
});
