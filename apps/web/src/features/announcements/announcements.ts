import type es from "@/i18n/locales/es.json";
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
  /** As people read it: `1.7`, or `1.7.2` for a patch. */
  version: string;
  /** Most useful first; their texts are under `announcements.items` in the locales. */
  items: (keyof typeof es.announcements.items)[];
  /** Two captures of a computer's screen, one behind the other, and one of a phone's in front. */
  shots: { back: Shot; middle: Shot; phone: Shot };
}

/** The latest announcement; someone who skipped several versions only sees this one. */
export const ANNOUNCEMENT: Announcement = {
  version: "1.7",
  items: ["form130", "hardToJustify", "form303", "bulk", "lateInterest", "templates"],
  shots: {
    back: { light: selectionLight, dark: selectionDark },
    middle: { light: installmentsLight, dark: installmentsDark },
    phone: { light: templatesLight, dark: templatesDark },
  },
};
