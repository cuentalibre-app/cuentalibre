import source from "./locales/es.json";

/** A language's texts: nested keys down to each string. */
export type Messages = { [key: string]: string | Messages };

/** Every text as `path.to.key` → text. */
export function flatten(messages: Messages, prefix = ""): Map<string, string> {
  const entries = Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "string" ? [[prefix + key, value] as const] : [...flatten(value, `${prefix}${key}.`)],
  );
  return new Map(entries);
}

/** Languages split plurals into different forms (`_one`, `_few`…), so keys compare without them. */
export const baseKey = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, "");

/** The plural forms a language uses for the counts the app shows, as i18next picks them. */
function pluralForms(language: string) {
  const rules = new Intl.PluralRules(language);
  return [...new Set(Array.from({ length: 1001 }, (_, n) => rules.select(n)))];
}

/**
 * The keys a complete translation has: every text of the Spanish source, each plural in every form the
 * language uses, plus the `_zero` text the source gives for a count of 0 (i18next picks it in any language).
 */
export function requiredKeys(language: string): string[] {
  const keys = new Set(flatten(source).keys());
  const forms = pluralForms(language);
  return [...new Set([...keys].map(baseKey))].flatMap((key) =>
    keys.has(key) ? [key] : [...forms, ...(keys.has(`${key}_zero`) ? ["zero"] : [])].map((form) => `${key}_${form}`),
  );
}

/** How much of the app a translation covers, rounded down so that only a complete one reaches 100. */
export function translatedPercent(language: string, messages: Messages): number {
  const translated = flatten(messages);
  const required = requiredKeys(language);
  return Math.floor((required.filter((key) => translated.has(key)).length / required.length) * 100);
}
