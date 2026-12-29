import type { Language } from "@/i18n";
import installmentsDark from "./shots/installments-dark.webp";
import installmentsLight from "./shots/installments-light.webp";
import selectionDark from "./shots/selection-dark.webp";
import selectionLight from "./shots/selection-light.webp";
import templatesDark from "./shots/templates-dark.webp";
import templatesLight from "./shots/templates-light.webp";

/** A capture of the demo in both themes, taken by scripts/announcement-shots.ts. */
export interface Shot {
  light: string;
  dark: string;
}

/**
 * What a version announces inside the app; the maintainer decides which ones do. How to write the
 * next one: .agents/skills/announce-version/SKILL.md.
 */
export interface Announcement {
  /** Always in full: `1.7.0`. */
  version: string;
  /**
   * Most useful first, in every published language. Their texts are here, not in the locales, so
   * that CODEOWNERS covers all an announcement says.
   */
  items: Record<Language, { title: string; detail: string }>[];
  /** Two captures of a computer's screen, one behind the other, and one of a phone's in front. */
  shots: { back: Shot; middle: Shot; phone: Shot };
}

/** The latest announcement; someone who skipped several versions only sees this one. */
export const ANNOUNCEMENT: Announcement = {
  version: "1.7.0",
  items: [
    {
      es: {
        title: "El modelo 130 de 2027",
        detail: "Al 19 %, o al 20 % si dos años antes facturaste 250.000 € o más.",
      },
    },
    {
      es: {
        title: "Más gastos de difícil justificación",
        detail: "Del 5 % al 10 % en 2026, desde el 130 del 4.º trimestre.",
      },
    },
    {
      es: {
        title: "El fichero del modelo 303 para 2027",
        detail: "Con el nuevo diseño de la Agencia Tributaria.",
      },
    },
    {
      es: {
        title: "Varios documentos a la vez",
        detail: "En el ordenador: cóbralos, etiquétalos o descárgalos.",
      },
    },
    {
      es: {
        title: "Intereses de demora",
        detail: "Calcula los de una factura vencida y registra su cobro.",
      },
    },
    {
      es: {
        title: "Plantillas de factura con su aspecto real",
        detail: "Y vista previa de tus cambios antes de guardarlos.",
      },
    },
  ],
  shots: {
    back: { light: selectionLight, dark: selectionDark },
    middle: { light: installmentsLight, dark: installmentsDark },
    phone: { light: templatesLight, dark: templatesDark },
  },
};
