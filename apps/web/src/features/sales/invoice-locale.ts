import { t } from "@/i18n";
import type { Option } from "./sales-model";

/** Languages a document can be printed in. Empty means the client's default. */
export const LANGUAGES: Option[] = [
  {
    value: "es",
    get label() {
      return t("sales.invoiceLocale.languages.es");
    },
  },
  {
    value: "ca",
    get label() {
      return t("sales.invoiceLocale.languages.ca");
    },
  },
  {
    value: "en",
    get label() {
      return t("sales.invoiceLocale.languages.en");
    },
  },
  {
    value: "gl",
    get label() {
      return t("sales.invoiceLocale.languages.gl");
    },
  },
  {
    value: "de",
    get label() {
      return t("sales.invoiceLocale.languages.de");
    },
  },
  {
    value: "fr",
    get label() {
      return t("sales.invoiceLocale.languages.fr");
    },
  },
  {
    value: "eu",
    get label() {
      return t("sales.invoiceLocale.languages.eu");
    },
  },
];

/** Number and date formats (regions) available for each language. */
export const NUMBER_FORMATS: Record<string, Option[]> = {
  es: [
    {
      value: "ES",
      get label() {
        return t("sales.invoiceLocale.regions.es");
      },
    },
    {
      value: "MX",
      get label() {
        return t("sales.invoiceLocale.regions.mx");
      },
    },
    {
      value: "GT",
      get label() {
        return t("sales.invoiceLocale.regions.gt");
      },
    },
    {
      value: "CR",
      get label() {
        return t("sales.invoiceLocale.regions.cr");
      },
    },
    {
      value: "PA",
      get label() {
        return t("sales.invoiceLocale.regions.pa");
      },
    },
    {
      value: "DO",
      get label() {
        return t("sales.invoiceLocale.regions.do");
      },
    },
    {
      value: "VE",
      get label() {
        return t("sales.invoiceLocale.regions.ve");
      },
    },
    {
      value: "CO",
      get label() {
        return t("sales.invoiceLocale.regions.co");
      },
    },
    {
      value: "PE",
      get label() {
        return t("sales.invoiceLocale.regions.pe");
      },
    },
    {
      value: "AR",
      get label() {
        return t("sales.invoiceLocale.regions.ar");
      },
    },
    {
      value: "EC",
      get label() {
        return t("sales.invoiceLocale.regions.ec");
      },
    },
    {
      value: "CL",
      get label() {
        return t("sales.invoiceLocale.regions.cl");
      },
    },
    {
      value: "UY",
      get label() {
        return t("sales.invoiceLocale.regions.uy");
      },
    },
    {
      value: "PY",
      get label() {
        return t("sales.invoiceLocale.regions.py");
      },
    },
    {
      value: "BO",
      get label() {
        return t("sales.invoiceLocale.regions.bo");
      },
    },
    {
      value: "SV",
      get label() {
        return t("sales.invoiceLocale.regions.sv");
      },
    },
    {
      value: "HN",
      get label() {
        return t("sales.invoiceLocale.regions.hn");
      },
    },
    {
      value: "NI",
      get label() {
        return t("sales.invoiceLocale.regions.ni");
      },
    },
    {
      value: "PR",
      get label() {
        return t("sales.invoiceLocale.regions.pr");
      },
    },
    {
      value: "US",
      get label() {
        return t("sales.invoiceLocale.regions.us");
      },
    },
  ],
  ca: [
    {
      value: "ES",
      get label() {
        return t("sales.invoiceLocale.regions.es");
      },
    },
  ],
  en: [
    {
      value: "US",
      get label() {
        return t("sales.invoiceLocale.regions.us");
      },
    },
    {
      value: "GB",
      get label() {
        return t("sales.invoiceLocale.regions.gb");
      },
    },
    {
      value: "AU",
      get label() {
        return t("sales.invoiceLocale.regions.au");
      },
    },
    {
      value: "CA",
      get label() {
        return t("sales.invoiceLocale.regions.ca");
      },
    },
    {
      value: "NZ",
      get label() {
        return t("sales.invoiceLocale.regions.nz");
      },
    },
    {
      value: "IE",
      get label() {
        return t("sales.invoiceLocale.regions.ie");
      },
    },
    {
      value: "ZA",
      get label() {
        return t("sales.invoiceLocale.regions.za");
      },
    },
    {
      value: "JM",
      get label() {
        return t("sales.invoiceLocale.regions.jm");
      },
    },
    {
      value: "BZ",
      get label() {
        return t("sales.invoiceLocale.regions.bz");
      },
    },
    {
      value: "TT",
      get label() {
        return t("sales.invoiceLocale.regions.tt");
      },
    },
    {
      value: "ZW",
      get label() {
        return t("sales.invoiceLocale.regions.zw");
      },
    },
    {
      value: "PH",
      get label() {
        return t("sales.invoiceLocale.regions.ph");
      },
    },
    {
      value: "MY",
      get label() {
        return t("sales.invoiceLocale.regions.my");
      },
    },
    {
      value: "IN",
      get label() {
        return t("sales.invoiceLocale.regions.in");
      },
    },
    {
      value: "HK",
      get label() {
        return t("sales.invoiceLocale.regions.hk");
      },
    },
    {
      value: "SG",
      get label() {
        return t("sales.invoiceLocale.regions.sg");
      },
    },
  ],
  gl: [
    {
      value: "ES",
      get label() {
        return t("sales.invoiceLocale.regions.es");
      },
    },
  ],
  de: [
    {
      value: "DE",
      get label() {
        return t("sales.invoiceLocale.regions.de");
      },
    },
    {
      value: "CH",
      get label() {
        return t("sales.invoiceLocale.regions.ch");
      },
    },
    {
      value: "AT",
      get label() {
        return t("sales.invoiceLocale.regions.at");
      },
    },
    {
      value: "LU",
      get label() {
        return t("sales.invoiceLocale.regions.lu");
      },
    },
    {
      value: "LI",
      get label() {
        return t("sales.invoiceLocale.regions.li");
      },
    },
  ],
  fr: [
    {
      value: "FR",
      get label() {
        return t("sales.invoiceLocale.regions.fr");
      },
    },
    {
      value: "BE",
      get label() {
        return t("sales.invoiceLocale.regions.be");
      },
    },
    {
      value: "CA",
      get label() {
        return t("sales.invoiceLocale.regions.ca");
      },
    },
    {
      value: "LU",
      get label() {
        return t("sales.invoiceLocale.regions.lu");
      },
    },
    {
      value: "MC",
      get label() {
        return t("sales.invoiceLocale.regions.mc");
      },
    },
    {
      value: "CH",
      get label() {
        return t("sales.invoiceLocale.regions.ch");
      },
    },
  ],
  eu: [
    {
      value: "ES",
      get label() {
        return t("sales.invoiceLocale.regions.es");
      },
    },
  ],
};

/** First format of a language, used when the language changes. */
export const defaultNumberFormat = (language: string) => NUMBER_FORMATS[language]?.[0]?.value ?? "";

export interface FormatSample {
  negative: string;
  positive: string;
  date: string;
}

/** How amounts and dates print with a language and region, e.g. "en-US" → "(€108.52)". */
export function formatSample(language: string, region: string, today: Date): FormatSample | null {
  if (!language || !region) return null;
  const locale = `${language}-${region}`;
  try {
    const money = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", currencySign: "accounting" });
    const date = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
    return { negative: money.format(-108.52), positive: money.format(10_846.52), date: date.format(today) };
  } catch {
    return null;
  }
}
