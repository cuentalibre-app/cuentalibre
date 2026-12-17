import { t } from "@/i18n";
import { dateLabels } from "@/i18n/dates";
import { centsToEuros, eurosToCents, type Cents, type Deadline, type Period } from "@cuentalibre/core";

export const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export const MONTHS_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

export const MONTHS_INITIAL = ["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"] as const;

/** "3T 2026" or "Año 2026". */
export function periodLabel(period: Period): string {
  return dateLabels.periodLabel(period);
}

/** periodLabel inside a sentence: "3T 2026" or "año 2026". */
export function periodInSentence(period: Period): string {
  return dateLabels.periodInSentence(period);
}

/** Compact code: "2026-3T" for a quarter, "2026" for a year. */
export function periodCode(period: Period): string {
  return period.quarter === null ? String(period.year) : `${period.year}-${period.quarter}T`;
}

/** "3T" or "4T 2025" when it's not the reference year; "2025" for a whole year. */
export function periodShortLabel(period: Period, referenceYear: number): string {
  return dateLabels.periodShortLabel(period, referenceYear);
}

export function periodRange(period: Period): string {
  const first = period.quarter === null ? 0 : (period.quarter - 1) * 3;
  const last = period.quarter === null ? 11 : first + 2;
  return t("date.range", {
    start: dateLabels.monthShort(first).toLowerCase(),
    end: dateLabels.monthShort(last).toLowerCase(),
  });
}

/** "28 sep 2026" */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return t("date.full", {
    day: String(d).padStart(2, "0"),
    month: dateLabels.monthShort(m! - 1).toLowerCase(),
    year: y,
  });
}

/** "12 KB", "1,4 MB", "1 GB": a file's size. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const [value, unit] = bytes < 1024 ** 3 ? [bytes / 1024 ** 2, "MB"] : [bytes / 1024 ** 3, "GB"];
  return `${value.toFixed(1).replace(/\.0$/, "").replace(".", ",")} ${unit}`;
}

/** "28 sep" */
export function formatShortDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-").map(Number);
  return t("date.short", {
    day: String(day).padStart(2, "0"),
    month: dateLabels.monthShort(month! - 1).toLowerCase(),
  });
}

/** Compact axis label: 0, "4k €", "7,5k €". */
export function formatThousands(amount: Cents): string {
  if (amount === 0) return "0";
  return `${String(centsToEuros(amount) / 1000).replace(".", ",")}k €`;
}

/** 462300 cents → "4,6k €"; under a thousand, whole euros: "380 €". For labels over chart bars. */
export function formatCompactEUR(amount: Cents): string {
  const euros = centsToEuros(amount);
  const abs = Math.abs(euros);
  // A few cents round to nothing: no sign on a zero
  const sign = euros < 0 && Math.round(abs) > 0 ? "−" : "";
  if (abs < 1000) return `${sign}${Math.round(abs)} €`;
  const k = Math.round(abs / 100) / 10;
  return `${sign}${String(k).replace(".", ",")}k €`;
}

export function formatPercent(value: number): string {
  return `${Math.round(value)} %`;
}

export function deadlineTitle(deadline: Deadline): string {
  switch (deadline.kind) {
    case "vat-303":
      return `Modelo 303 · IVA ${deadline.quarter}T`;
    case "irpf-130":
      return `Modelo 130 · IRPF ${deadline.quarter}T`;
    case "vat-390":
      return "Modelo 390 · Resumen IVA";
    case "social-security":
      return "Cuota de autónomos";
  }
}

export function daysLeftLabel(days: number): string {
  return t("home.calendar.daysLeft", { count: days });
}

/**
 * Parses a number typed in Spanish format: "1.250,5" → 1250.5, also "1250.5".
 * Returns null when it isn't a number.
 */
export function parseDecimal(input: string): number | null {
  let text = input.trim().replace(/\s|€|%/g, "");
  if (text === "") return null;
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** 1250.5 → "1250,5", for prefilling inputs. */
export function formatDecimalInput(value: number): string {
  return String(value).replace(".", ",");
}

/** A money amount typed in euros ("1.250,5") as cents; null when it isn't a number. */
export function parseEuros(input: string): Cents | null {
  const value = parseDecimal(input);
  return value === null ? null : eurosToCents(value);
}

/** 125050 cents → "1250,5", for prefilling money inputs. */
export function formatEurosInput(amount: Cents): string {
  return formatDecimalInput(centsToEuros(amount));
}
