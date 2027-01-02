import i18n, { type ParseKeys } from "i18next";
import { initReactI18next } from "react-i18next";
import { translatedPercent, type Messages } from "./catalog";
import es from "./locales/es.json";

/*
 * The app's language. Spanish is the source: every text is written in `locales/es.json` first, and a
 * text another language hasn't translated yet shows in Spanish. A per-device preference, like the
 * theme, so it lives in localStorage rather than the account.
 */

/** Published languages, each named in itself. */
export const LANGUAGES = [{ code: "es", name: "Español" }] as const;

/**
 * Languages that need translators, each with the GitHub issue that explains how to help. One with a file in
 * `locales/` can already be picked, shown with how much of it is translated. Move one to LANGUAGES when its translation is complete.
 */
export const DRAFT_LANGUAGES = [
  { code: "gl", name: "Galego", issue: 279 },
  { code: "ca", name: "Català", issue: 165 },
  { code: "ca-valencia", name: "Valencià", issue: 170 },
  { code: "eu", name: "Euskara", issue: 166 },
  { code: "en", name: "English", issue: 164 },
] as const;

/** A published language. */
export type Language = (typeof LANGUAGES)[number]["code"];
/** Any language the app can show, finished or not. */
export type AppLanguage = Language | (typeof DRAFT_LANGUAGES)[number]["code"];

export const SOURCE_LANGUAGE: Language = "es";
const STORAGE_KEY = "cuentalibre:language";

/** Only Spanish ships in the main bundle; the others load when picked. */
const translations = import.meta.glob<{ default: Messages }>(["./locales/*.json", "!./locales/es.json"]);

/** Draft languages with some text translated, so they can be picked. */
export const STARTED_LANGUAGES = DRAFT_LANGUAGES.filter(({ code }) => `./locales/${code}.json` in translations);

/** Reads a stored value, taking Spanish for anything missing or unknown. */
export function parseLanguage(raw: string | null): AppLanguage {
  return [...LANGUAGES, ...STARTED_LANGUAGES].find(({ code }) => code === raw)?.code ?? SOURCE_LANGUAGE;
}

function readStorage(): AppLanguage {
  try {
    return parseLanguage(localStorage.getItem(STORAGE_KEY));
  } catch {
    return SOURCE_LANGUAGE;
  }
}

async function load(language: AppLanguage) {
  if (i18n.hasResourceBundle(language, "translation")) return;
  const module = await translations[`./locales/${language}.json`]?.();
  if (module) i18n.addResourceBundle(language, "translation", module.default);
}

/** How much of each draft language is translated, as code → percent. */
export async function draftProgress(): Promise<Map<string, number>> {
  const entries = DRAFT_LANGUAGES.map(async ({ code }) => {
    const module = await translations[`./locales/${code}.json`]?.();
    return [code, module ? translatedPercent(code, module.default) : 0] as const;
  });
  return new Map(await Promise.all(entries));
}

/** The languages with the most translated first; those level, or not measured yet, keep their order. */
export function byProgress<T extends { code: string }>(languages: readonly T[], progress?: Map<string, number>): T[] {
  const percent = ({ code }: T) => progress?.get(code) ?? 0;
  return [...languages].sort((a, b) => percent(b) - percent(a));
}

// Non-React code can read the bundled source language as soon as the module is loaded.
void i18n.use(initReactI18next).init({
  lng: SOURCE_LANGUAGE,
  fallbackLng: SOURCE_LANGUAGE,
  resources: { es: { translation: es } },
  partialBundledLanguages: true,
  initAsync: false,
  // React already escapes what it renders
  interpolation: { escapeValue: false },
});

export const t = i18n.t.bind(i18n) as typeof i18n.t;
/** Text that leaves the app in Spanish whatever the device language: emails, re-importable files. */
export const sourceT = i18n.getFixedT(SOURCE_LANGUAGE, "translation");

export interface LocalizedOption<Value extends string> {
  value: Value;
  label: string;
  sourceLabel: string;
}

export interface LocalizedOptionGroup<Value extends string> {
  label?: string;
  options: LocalizedOption<Value>[];
}

/** Keep the Spanish label available for spreadsheet formats that read and write it. */
export function localizedOption<Value extends string>(value: Value, key: ParseKeys): LocalizedOption<Value>;
export function localizedOption<Value extends string>(
  value: Value,
  key: ParseKeys,
  hint: ParseKeys,
): LocalizedOption<Value> & { hint: string };
export function localizedOption<Value extends string>(value: Value, key: ParseKeys, hint?: ParseKeys) {
  return {
    value,
    get label() {
      return t(key);
    },
    get sourceLabel() {
      return sourceT(key);
    },
    get hint() {
      return hint && t(hint);
    },
  };
}

/** Starts translation in the stored language; the app renders once it's ready. */
export async function startI18n() {
  i18n.on("languageChanged", (language) => {
    document.documentElement.lang = language;
  });
  const language = readStorage();
  if (language !== SOURCE_LANGUAGE) await setLanguage(language);
}

export async function setLanguage(language: AppLanguage) {
  await load(language);
  await i18n.changeLanguage(language);
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Storage unavailable (private mode): the choice lasts until reload
  }
}
