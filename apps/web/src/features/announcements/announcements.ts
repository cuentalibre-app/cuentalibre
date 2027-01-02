import { SOURCE_LANGUAGE, type Language } from "@/i18n";
import installmentsDark from "./shots/1.7.0/installments-dark.webp";
import installmentsLight from "./shots/1.7.0/installments-light.webp";
import selectionDark from "./shots/1.7.0/selection-dark.webp";
import selectionLight from "./shots/1.7.0/selection-light.webp";
import templatesDark from "./shots/1.7.0/templates-dark.webp";
import templatesLight from "./shots/1.7.0/templates-light.webp";
import activationDark from "./shots/1.8.0/activation-dark.webp";
import activationLight from "./shots/1.8.0/activation-light.webp";
import invoiceDark from "./shots/1.8.0/invoice-dark.webp";
import invoiceLight from "./shots/1.8.0/invoice-light.webp";
import recordsDark from "./shots/1.8.0/records-dark.webp";
import recordsLight from "./shots/1.8.0/records-light.webp";

/** A capture of the demo in both themes, taken by scripts/announcement-shots.ts. */
export interface Shot {
  light: string;
  dark: string;
}

/**
 * What a version announces inside the app; the maintainer decides which ones do. How to write the
 * next one: .agents/skills/announce-version/SKILL.md.
 */
/** A piece of news in every published language, and in English. */
type LocalizedNews = Record<Language | "en", { title: string; detail: string }>;

/** The news in the app's language, or in Spanish when that language is still a draft without it. */
export function localizedNews(news: LocalizedNews, language: string) {
  return (news as Partial<Record<string, LocalizedNews[Language]>>)[language] ?? news[SOURCE_LANGUAGE];
}

export interface Announcement {
  /** Always in full: `1.7.0`. */
  version: string;
  /** For a version with a single piece of news: what it is. `items` are then its details. */
  headline?: LocalizedNews;
  /**
   * Most useful first, in every published language. Their texts are here, not in the locales, so
   * that CODEOWNERS covers all an announcement says. Also in English, for the changelog's picture.
   */
  items: LocalizedNews[];
  /** Two captures of a computer's screen, one behind the other, and one of a phone's in front. */
  shots: { back: Shot; middle: Shot; phone: Shot };
}

const v1_8_0: Announcement = {
  version: "1.8.0",
  headline: {
    es: {
      title: "VERI*FACTU ya está en cuentalibre",
      detail:
        "Envía a la AEAT el registro de cada factura al emitirla. No es obligatorio hasta el 6 de octubre de 2028.",
    },
    en: {
      title: "VERI*FACTU is now in cuentalibre",
      detail: "Send each invoice's record to the AEAT as you issue it. Not required until 6 October 2028.",
    },
  },
  items: [
    {
      es: {
        title: "Con tu propio certificado",
        detail: "Hay vídeos para sacarlo o exportarlo desde Mac o Windows.",
      },
      en: {
        title: "With your own certificate",
        detail: "There are videos on getting one or exporting it from a Mac or Windows.",
      },
    },
    {
      es: {
        title: "Código QR en cada factura",
        detail: "Tu cliente puede escanearlo para comprobarla en la AEAT.",
      },
      en: {
        title: "A QR code on each invoice",
        detail: "Your client can scan it to check the invoice with the AEAT.",
      },
    },
    {
      es: {
        title: "La respuesta de la AEAT, a la vista",
        detail: "Si hay algún error, verás cuál es y qué puedes hacer.",
      },
      en: {
        title: "The AEAT's answer, in plain sight",
        detail: "If there is an error, you see what it is and what you can do.",
      },
    },
    {
      es: {
        title: "Lo activas cuando quieras",
        detail: "En Datos de la empresa. Por ahora, solo en Península y Baleares.",
      },
      en: {
        title: "Turn it on when you want",
        detail: "In Business details. For now, only in mainland Spain and the Balearic Islands.",
      },
    },
  ],
  shots: {
    back: { light: recordsLight, dark: recordsDark },
    middle: { light: activationLight, dark: activationDark },
    phone: { light: invoiceLight, dark: invoiceDark },
  },
};

const v1_7_0: Announcement = {
  version: "1.7.0",
  items: [
    {
      es: {
        title: "El modelo 130 de 2027",
        detail: "Al 19 %, o al 20 % si dos años antes facturaste 250.000 € o más.",
      },
      en: {
        title: "Form 130 for 2027",
        detail: "19%, or 20% if you invoiced €250,000 or more two years earlier.",
      },
    },
    {
      es: {
        title: "Más gastos de difícil justificación",
        detail: "Del 5 % al 10 % en 2026, desde el 130 del 4.º trimestre.",
      },
      en: {
        title: "Higher allowance for hard-to-justify expenses",
        detail: "From 5% to 10% in 2026, starting with the Q4 form 130.",
      },
    },
    {
      es: {
        title: "El fichero del modelo 303 para 2027",
        detail: "Con el nuevo diseño de la Agencia Tributaria.",
      },
      en: {
        title: "The form 303 file for 2027",
        detail: "In the Spanish Tax Agency's new layout.",
      },
    },
    {
      es: {
        title: "Varios documentos a la vez",
        detail: "En el ordenador: cóbralos, etiquétalos o descárgalos.",
      },
      en: {
        title: "Several documents at once",
        detail: "On a computer: mark them as paid, tag them or download them.",
      },
    },
    {
      es: {
        title: "Intereses de demora",
        detail: "Calcula los de una factura vencida y registra su cobro.",
      },
      en: {
        title: "Late payment interest",
        detail: "Work it out for an overdue invoice and record its payment.",
      },
    },
    {
      es: {
        title: "Plantillas de factura con su aspecto real",
        detail: "Y vista previa de tus cambios antes de guardarlos.",
      },
      en: {
        title: "Invoice templates as they really look",
        detail: "And a preview of your changes before you save them.",
      },
    },
  ],
  shots: {
    back: { light: selectionLight, dark: selectionDark },
    middle: { light: installmentsLight, dark: installmentsDark },
    phone: { light: templatesLight, dark: templatesDark },
  },
};

/** Latest first, three at most: only the first pops up; the rest wait among the notices of whoever hasn't removed them. */
export const ANNOUNCEMENTS: [Announcement, ...Announcement[]] = [v1_8_0, v1_7_0];
