import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScanText } from "lucide-react";
import type { ExtractionUsage } from "@cuentalibre/contracts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { currentBackend } from "@/data/backend";
import { nextMonthName } from "@/data/extraction";
import { signInMethods } from "@/features/auth/auth-api";

/**
 * Documents read with AI this month, where the server reads them and has a monthly limit;
 * null otherwise. Read again whenever `refresh` changes.
 */
export function useReadingUsage(refresh?: unknown): ExtractionUsage | null {
  const [usage, setUsage] = useState<ExtractionUsage | null>(null);
  useEffect(() => {
    const read = currentBackend().extractionUsage;
    if (!read) return;
    let active = true;
    void signInMethods()
      .then(({ ai }) => (ai ? read() : null))
      .then((next) => active && setUsage(next))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [refresh]);
  return usage?.limit ? usage : null;
}

/** The month's readings as a small gauge for a page header, explained on hover or tap. */
export function ReadingUsageGauge({ usage }: { usage: ExtractionUsage }) {
  const { t } = useTranslation();
  const limit = usage.limit!;
  const used = Math.min(usage.used, limit);
  const full = used >= limit;
  const month = nextMonthName();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-help-tip=""
          aria-label={t("readingUsage.label", { used, limit })}
          className="inline-flex h-10 cursor-help items-center gap-2 rounded-full border border-border bg-card px-3 text-sm transition-colors duration-150 hover:bg-muted"
        >
          <ScanText className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
          <span className="amount font-medium whitespace-nowrap">
            {used}
            <span className="text-muted-foreground">/{limit}</span>
          </span>
          <span className="h-1 w-10 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span
              className={cn("block h-full rounded-full", full ? "bg-warning" : "bg-primary")}
              style={{ width: `${(used / limit) * 100}%` }}
            />
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="block max-w-72 leading-snug font-normal">
        {t("readingUsage.label", { used, limit })}.{" "}
        {full ? t("readingUsage.full", { month }) : t("readingUsage.renews", { month })}
      </TooltipContent>
    </Tooltip>
  );
}
