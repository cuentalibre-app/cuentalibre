import { dateLabels } from "@/i18n/dates";
import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useMemo, useState, type CSSProperties } from "react";
import { Download } from "lucide-react";
import {
  PNL_EXPENSE_LINES,
  PNL_INCOME_LINES,
  profitAndLoss,
  rankCounterparties,
  relativeChange,
  toIsoDate,
  yearToQuarter,
  type Period,
  type PnlLine,
  type ProfitAndLoss,
} from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { BackLink, HelpTip, Page, PageHeader } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { TopCounterparties } from "@/features/home/top-counterparties";
import { businessName } from "@/features/settings/settings-model";
import { useSettings } from "@/features/settings/settings-store";
import { formatDate, formatPercent } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { pnlRows, type PnlRow } from "./pnl-rows";
import { pnlGroupLabel, REPORTS_PATH, useReportSources } from "./reports-model";

type Version = "summary" | "extended";

/** A year counts as the full year; a quarter as from January to its end. */
const lastQuarter = (period: Period) => period.quarter ?? 4;

/** "1 de enero – 30 de septiembre de 2026" */
function rangeLabel(to: string): string {
  const [year, month, day] = to.split("-").map(Number);
  return t("reports.profitLoss.rangeLabel.message", { day, lowerCase: dateLabels.monthInSentence(month! - 1), year });
}

function Variation({ current, previous }: { current: number; previous: number }) {
  const change = relativeChange(current, previous);
  if (change === null || (current === 0 && previous === 0)) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="text-muted-foreground">
      {change > 0 ? "+" : change < 0 ? "−" : ""}
      {formatPercent(Math.abs(change) * 100)}
    </span>
  );
}

/**
 * Phones lay each row out as a grid: the label across the full width and the two years under it, so long labels
 * ("68. Dotaciones para amortizaciones") keep one line instead of wrapping beside the amounts.
 */
const phoneRow = "max-sm:grid max-sm:grid-cols-2";
const phoneLabel = "max-sm:col-span-2 max-sm:border-l-0";
/** No column rules on phones: the years sit right under their label. */
const phoneYear = "max-sm:border-l-0";

function ReportTable({ rows, years }: { rows: PnlRow[]; years: [number, number] }) {
  const { t } = useTranslation();
  return (
    <table className="w-full border-collapse text-sm max-sm:block sm:text-base">
      <thead className="max-sm:block">
        <tr className={cn("bg-foreground text-background", phoneRow)}>
          <th
            scope="col"
            className="border-l border-border px-3 py-2 text-left font-semibold first:border-l-0 max-sm:hidden"
          >
            <span className="sr-only">{t("common.concept")}</span>
          </th>
          {years.map((y) => (
            <th
              key={y}
              scope="col"
              className={cn(
                "border-l border-border px-3 py-2 text-right amount font-semibold first:border-l-0",
                "max-sm:border-l-0",
              )}
            >
              {y}
            </th>
          ))}
          <th
            scope="col"
            className="hidden w-20 border-l border-border px-3 py-2 text-right text-xs font-medium first:border-l-0 sm:table-cell"
          >
            {t("reports.profitLoss.reportTable.message")}
          </th>
        </tr>
      </thead>
      <tbody className="max-sm:block">
        {rows.map((row, i) => {
          const [current, previous] = row.values;
          const isTotal = row.kind === "section" || row.kind === "result";
          return (
            <tr
              key={`${row.kind}-${row.label}`}
              className={cn(
                "animate-row-in",
                phoneRow,
                row.kind === "section" && "border-b border-border [&>*]:pt-5",
                row.kind === "result" && "[&>*]:py-3.5",
                // Phones: the section and result spacing goes above the label, not between it and its amounts
                "max-sm:[&>td]:pt-0.5 max-sm:[&>th]:pb-0",
                row.kind === "result" && row.final && "border-t-2 border-foreground",
              )}
              style={{ "--i": i } as CSSProperties}
            >
              <th
                scope="row"
                className={cn(
                  "border-l border-border px-3 py-1.5 text-left font-normal first:border-l-0",
                  phoneLabel,
                  row.kind === "section" && "text-md font-medium",
                  row.kind === "line" && "pl-6",
                  row.kind === "account" && "pl-10 text-sm text-muted-foreground",
                  row.kind === "result" && "font-semibold",
                )}
              >
                {row.label}
              </th>
              {row.values.map((v, j) => (
                <td
                  key={j}
                  className={cn(
                    "border-l border-border px-3 py-1.5 text-right amount whitespace-nowrap first:border-l-0",
                    phoneYear,
                    isTotal ? "font-semibold" : "pr-5",
                    row.kind === "account" && "text-sm text-muted-foreground",
                    v === 0 && row.kind === "line" && "text-muted-foreground",
                    row.kind === "result" && v < 0 && "text-destructive",
                  )}
                >
                  {formatEUR(v)}
                </td>
              ))}
              <td className="hidden border-l border-border px-3 py-1.5 text-right amount text-xs first:border-l-0 sm:table-cell">
                {row.kind !== "account" && <Variation current={current} previous={previous} />}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The report's lines as ranked bars, readable on a phone. */
function Distribution({ pnl, year }: { pnl: ProfitAndLoss; year: number }) {
  const { t } = useTranslation();
  const ranking = (keys: readonly PnlLine[]) =>
    rankCounterparties(
      keys.map((k) => ({ name: pnlGroupLabel(k), amount: pnl.lines[k] })),
      6,
    );
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <TopCounterparties
        id="income-distribution"
        title={t("reports.profitLoss.distribution.income", { year })}
        noun="partidas"
        ranking={ranking([...PNL_INCOME_LINES, "76"])}
        barClass="bg-chart-income"
        empty={t("reports.profitLoss.distribution.income2", { year })}
      />
      <TopCounterparties
        id="expense-distribution"
        title={t("reports.profitLoss.distribution.expenses", { year })}
        noun="partidas"
        ranking={ranking([...PNL_EXPENSE_LINES, "68", "66"])}
        barClass="bg-chart-expense"
        empty={t("reports.profitLoss.distribution.expenses2", { year })}
      />
    </div>
  );
}

export function ProfitLossPage() {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const [version, setVersion] = useState<Version>("summary");
  const { profile } = useSettings();
  const { books } = useReportSources();

  const year = period.year;
  const quarter = lastQuarter(period);
  const years: [number, number] = [year, year - 1];
  const [chartYear, setChartYear] = useState<"current" | "previous">("current");

  const { current, previous, rows } = useMemo(() => {
    const now = yearToQuarter(year, quarter);
    const before = yearToQuarter(year - 1, quarter);
    const current = profitAndLoss(books, now.from, now.to);
    const previous = profitAndLoss(books, before.from, before.to);
    return { current, previous, rows: pnlRows(current, previous, version === "extended") };
  }, [books, year, quarter, version, t]);

  const range = yearToQuarter(year, quarter);
  const generatedOn = formatDate(toIsoDate(today));
  const empty = [current, previous].every((p) => p.income === 0 && p.expenses === 0 && p.financial === 0);

  const exportPdf = () =>
    void import("./pnl-pdf").then((m) =>
      m.downloadPnlPdf({
        business: businessName(profile),
        taxId: profile.taxId,
        generatedOn,
        periodLabel: rangeLabel(range.to),
        years,
        rows,
        fileName: `perdidas-y-ganancias-${year}-${quarter}T.pdf`,
      }),
    );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          back={<BackLink to={REPORTS_PATH} label={t("reports.profitLoss.profitLossPage.backReports")} />}
          title={t("navigation.labels.profitAndLoss")}
          inline={<HelpTip side="bottom">{t("reports.profitLoss.overview")}</HelpTip>}
          actions={
            <>
              <SegmentedControl
                label={t("reports.profitLoss.profitLossPage.versionReport")}
                value={version}
                onChange={setVersion}
                options={[
                  { value: "summary", label: t("reports.profitLoss.profitLossPage.summary") },
                  { value: "extended", label: t("reports.profitLoss.profitLossPage.extended") },
                ]}
              />
              <PeriodSelect value={period} onChange={setPeriod} years={availableYears} today={today} compact />
              {/* An icon on phones, so the version, the period and the export share the row under the title */}
              <Button variant="secondary" onClick={exportPdf} className="max-lg:size-10 max-lg:px-0">
                <Download strokeWidth={1.8} aria-hidden="true" />
                <span className="max-lg:sr-only">{t("reports.profitLoss.exportPdf")}</span>
              </Button>
            </>
          }
        />

        <article aria-labelledby="pnl-title" className="flex animate-rise-in flex-col gap-5 surface p-4 sm:p-6 lg:p-8">
          <div className="flex flex-col gap-2 border-b border-foreground pb-3">
            <h2 id="pnl-title" className="m-0 text-lg font-semibold tracking-tight">
              {t("reports.profitLoss.profitLossPage.reportLosses")}
            </h2>
            <dl className="m-0 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">{t("reports.profitLoss.profitLossPage.business")}</dt>
                <dd className="m-0 font-medium">{businessName(profile)}</dd>
              </div>
              <div className="flex gap-1.5 sm:justify-end">
                <dt className="text-muted-foreground">{t("reports.profitLoss.profitLossPage.message")}</dt>
                <dd className="m-0 font-medium">{generatedOn}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">{t("reports.profitLoss.profitLossPage.taxId")}</dt>
                <dd className="m-0 font-medium tabular-nums">{profile.taxId}</dd>
              </div>
              <div className="flex gap-1.5 sm:justify-end">
                <dt className="text-muted-foreground">{t("reports.profitLoss.profitLossPage.period")}</dt>
                <dd className="m-0 font-medium">{rangeLabel(range.to)}</dd>
              </div>
            </dl>
          </div>

          {empty ? (
            <p className="m-0 py-10 text-center text-muted-foreground">
              {t("reports.profitLoss.profitLossPage.invoicesExpenses", { year, value: year - 1 })}
            </p>
          ) : (
            // Scrolls only sideways: the rows' entrance slides them up from below, and Chrome keeps that overflow
            // after the animation, which left the box a few pixels of vertical scroll
            <div className="-mx-3 overflow-x-auto overflow-y-hidden sm:mx-0">
              <ReportTable rows={rows} years={years} />
            </div>
          )}
          <p className="m-0 text-xs text-muted-foreground">
            {t("reports.profitLoss.profitLossPage.incomeBaseExpenses")}
          </p>
        </article>

        {!empty && (
          <section
            aria-label={t("reports.profitLoss.profitLossPage.ariaLabel")}
            className="flex animate-rise-in flex-col gap-3"
            style={{ "--i": 2 } as CSSProperties}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="m-0 text-lg font-semibold tracking-tight">
                {t("reports.profitLoss.profitLossPage.year")}
              </h2>
              <SegmentedControl
                label={t("reports.profitLoss.profitLossPage.year2")}
                value={chartYear}
                onChange={setChartYear}
                options={[
                  { value: "current", label: String(year) },
                  { value: "previous", label: String(year - 1) },
                ]}
              />
            </div>
            <Distribution
              pnl={chartYear === "current" ? current : previous}
              year={chartYear === "current" ? year : year - 1}
            />
          </section>
        )}
      </Page>
    </TooltipProvider>
  );
}
