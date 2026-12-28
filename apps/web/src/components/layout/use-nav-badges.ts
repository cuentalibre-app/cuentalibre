import { daysUntil, upcomingDeadlines } from "@cuentalibre/core";
import { useSalesDocuments } from "@/features/sales/sales-store";
import { paysInstallments } from "@/features/settings/settings-model";
import { useSettings } from "@/features/settings/settings-store";
import type { BadgeKey } from "./nav";

/** Counters shown next to navigation items. */
export function useNavBadges(): Record<BadgeKey, number> {
  const today = new Date();
  const drafts = useSalesDocuments().filter((d) => d.kind === "draft").length;
  const settings = useSettings();
  const installments = (year: number) => paysInstallments(settings, year);
  const filingsSoon = upcomingDeadlines(today, 10, { installments }).filter(
    (d) => d.kind !== "social-security" && daysUntil(today, d.date) <= 30,
  ).length;
  return { drafts, filingsSoon };
}
