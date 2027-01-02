import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, ChevronDown, CircleCheck, Loader2 } from "lucide-react";
import {
  SAMPLE_MAX_SHEETS,
  isReadableSheet,
  parsePeriod,
  periodKey,
  type ImportKind,
  type Period,
  type SpreadsheetSheet,
} from "@cuentalibre/core";
import type { ImportStructure } from "@cuentalibre/contracts";
import { Badge, type BadgeProps } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import { Checkbox } from "@cuentalibre/ui/components/input";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { Section, WithHelpTip, cardTitleClass } from "@/components/page";
import { closingStore } from "@/features/closing/closing-store";
import { CheckField, GroupedSelect } from "@/features/sales/form-fields";
import { useDateLabels } from "@/i18n/dates";
import { formatDate } from "@/lib/format";
import {
  REVIEW_KINDS,
  documentName,
  type Decision,
  type DocumentStatus,
  type QuarterCheck,
  type ReviewDocument,
  type Settled,
} from "./import-review";
import { defaultTypeOf, typeGroupsOf } from "./review-decision-dialog";

/* The blocks of the review of another app's spreadsheet, from top to bottom. */

export function DecisionList({
  decisions,
  settled,
  canUndo,
  onFix,
  onLeave,
  onUndo,
}: {
  decisions: Decision[];
  settled: Settled[];
  canUndo: (decision: Settled) => boolean;
  onFix: (decision: Decision) => void;
  onLeave: (decision: Decision) => void;
  onUndo: (id: string) => void;
}) {
  const { t } = useTranslation();
  const documentsOf = (kind: ImportKind, count: number) => t(`importReview.documents.${kind}`, { count });

  const question = ({ code, kind, documents }: Decision) => {
    const count = documents.length;
    const values = { documents: documentsOf(kind, count), count };
    if (code === "foreign")
      return t(`importReview.decisions.open.foreign.${kind === "sales" ? "sales" : "purchases"}`, values);
    return t(`importReview.decisions.open.${code}`, values);
  };
  const answer = ({ code, kind, how, documents }: Settled) => {
    const count = documents.length;
    const values = { documents: documentsOf(kind, count), count };
    if (how === "fixed") return t(`importReview.decisions.${kind === "expenses" ? "fixedExpenses" : "fixed"}`, values);
    const type = typeGroupsOf(kind)
      .flatMap((g) => g.options)
      .find((o) => o.value === defaultTypeOf(kind));
    return t(`importReview.decisions.left.${code}`, { ...values, category: type?.label ?? "" });
  };

  return (
    <Section
      id="import-decisions"
      title={
        decisions.length
          ? t("importReview.decisions.title", { count: decisions.length })
          : t("importReview.decisions.settledTitle")
      }
      bodyClassName="gap-0 py-0"
    >
      <ul className="m-0 flex list-none flex-col p-0">
        {decisions.map((decision) => (
          <DecisionRow key={decision.id} text={question(decision)}>
            <Button variant="secondary" size="sm" onClick={() => onLeave(decision)}>
              {t("importReview.decisions.leave")}
            </Button>
            <Button size="sm" onClick={() => onFix(decision)}>
              {t("importReview.decisions.fix")}
            </Button>
          </DecisionRow>
        ))}
        {settled.map((decision) => (
          <DecisionRow key={decision.id} text={answer(decision)} settled>
            {canUndo(decision) && (
              <Button variant="link" onClick={() => onUndo(decision.id)}>
                {t("importReview.decisions.undo")}
              </Button>
            )}
          </DecisionRow>
        ))}
      </ul>
    </Section>
  );
}

function DecisionRow({ text, settled, children }: { text: string; settled?: boolean; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-divider py-3 [&+&]:border-t">
      <span className={cn("flex min-w-0 flex-[1_1_18rem] gap-2", settled && "text-muted-foreground")}>
        {settled && <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" strokeWidth={2} aria-hidden="true" />}
        {text}
      </span>
      <span className="flex gap-2">{children}</span>
    </li>
  );
}

const STATUS_TONES: Record<DocumentStatus, BadgeProps["tone"]> = {
  ready: "success",
  pending: "warning",
  saving: "neutral",
  imported: "primary",
  owned: "neutral",
  noTaxId: "danger",
  blocked: "danger",
};

/** Rows shown at first, and added each time more are asked for. */
const PAGE = 50;

export function DocumentList({
  documents,
  unchecked,
  onCheck,
  onFilter,
}: {
  documents: ReviewDocument[];
  unchecked: ReadonlySet<string>;
  onCheck: (keys: string[], check: boolean) => void;
  /** Told what the filters show, or null without any. */
  onFilter: (visible: ReviewDocument[] | null) => void;
}) {
  const { t } = useTranslation();
  const { periodLabel } = useDateLabels();
  const [kind, setKind] = useState<ImportKind | "all">("all");
  const [quarter, setQuarter] = useState("all");
  const [shown, setShown] = useState(PAGE);

  const matches = (d: ReviewDocument, k: typeof kind, q: string) =>
    (k === "all" || d.kind === k) && (q === "all" || (d.period !== null && periodKey(d.period) === q));
  const filter = (k: typeof kind, q: string) => {
    setKind(k);
    setQuarter(q);
    setShown(PAGE);
    onFilter(k === "all" && q === "all" ? null : documents.filter((d) => matches(d, k, q)));
  };
  const visible = documents.filter((d) => matches(d, kind, quarter));
  const ready = visible.filter((d) => d.status === "ready");
  const kinds = REVIEW_KINDS.filter((k) => documents.some((d) => d.kind === k));
  const quarters = [...new Set(documents.flatMap((d) => (d.period ? [periodKey(d.period)] : [])))].sort().reverse();

  return (
    <Section id="import-documents" title={t("importReview.list.title")} bodyClassName="gap-0 p-0 max-lg:p-0">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-divider px-4 py-3">
        {kinds.length > 1 && (
          <SegmentedControl
            label={t("importReview.list.kindFilter")}
            options={[
              { value: "all" as const, label: t("importReview.list.all") },
              ...kinds.map((k) => ({ value: k, label: t(`importReview.kinds.${k}`) })),
            ]}
            value={kind}
            onChange={(k) => filter(k, quarter)}
            className="max-sm:w-full max-sm:*:flex-1 max-sm:[&>button]:px-1 max-sm:[&>span]:flex-none"
          />
        )}
        {quarters.length > 1 && (
          <GroupedSelect
            id="import-quarter"
            aria-label={t("importReview.list.quarterFilter")}
            value={quarter}
            onChange={(q) => filter(kind, q)}
            className="sm:w-52"
            groups={[
              {
                options: [
                  { value: "all", label: t("importReview.list.allQuarters") },
                  ...quarters.map((q) => ({ value: q, label: periodLabel(parsePeriod(q)!) })),
                ],
              },
            ]}
          />
        )}
        {ready.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2.5 text-sm sm:ml-auto">
            <Checkbox
              checked={ready.every((d) => !unchecked.has(d.key))}
              onChange={(e) =>
                onCheck(
                  ready.map((d) => d.key),
                  e.target.checked,
                )
              }
            />
            {t("importReview.list.selectAll")}
          </label>
        )}
      </div>
      {visible.length === 0 && <p className="m-0 px-4 py-6 text-muted-foreground">{t("importReview.list.empty")}</p>}
      <ul className="m-0 flex list-none flex-col p-0">
        {visible.slice(0, shown).map((d) => (
          <DocumentRow
            key={d.key}
            document={d}
            checked={d.status === "ready" && !unchecked.has(d.key)}
            onCheck={(check) => onCheck([d.key], check)}
          />
        ))}
      </ul>
      {visible.length > shown && (
        <Button variant="link" className="self-center py-3" onClick={() => setShown(shown + PAGE)}>
          {t("importReview.list.more")}
        </Button>
      )}
    </Section>
  );
}

function DocumentRow({
  document,
  checked,
  onCheck,
}: {
  document: ReviewDocument;
  checked: boolean;
  onCheck: (check: boolean) => void;
}) {
  const { t } = useTranslation();
  const { kind, item, status } = document;
  const name = documentName(document) || t("importReview.list.unnamed");
  const label =
    kind === "expenses" && (status === "ready" || status === "imported" || status === "owned")
      ? t(`importReview.statusExpense.${status}`)
      : t(`importReview.status.${status}`);
  return (
    <li className="border-divider [&+&]:border-t">
      <label
        className={cn(
          "grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5",
          "lg:grid-cols-[18px_minmax(0,1fr)_minmax(0,10rem)_6rem_5.5rem_7rem_6.5rem]",
          status === "ready" && "cursor-pointer hover:bg-muted",
        )}
      >
        <Checkbox
          aria-label={t("importReview.list.select", { name: [name, item.number].filter(Boolean).join(", ") })}
          checked={checked}
          disabled={status !== "ready"}
          onChange={(e) => onCheck(e.target.checked)}
          className="disabled:cursor-default disabled:opacity-40"
        />
        <span className="truncate font-medium">{name}</span>
        {/* Phones put the amount beside the name, and the rest on a second line */}
        <span className="text-right amount lg:order-5">{formatEUR(item.total)}</span>
        <span className="col-start-2 flex min-w-0 gap-x-3 text-sm text-muted-foreground lg:contents lg:text-base">
          <span className="min-w-0 truncate tabular-nums max-lg:empty:hidden lg:order-2">{item.number}</span>
          <span className="shrink-0 whitespace-nowrap lg:order-3">{item.date && formatDate(item.date)}</span>
          <span className="shrink-0 text-sm max-lg:hidden lg:order-4">{t(`importReview.kinds.${kind}`)}</span>
        </span>
        <span className="justify-self-end lg:order-6">
          <Badge tone={STATUS_TONES[status]}>{label}</Badge>
        </span>
      </label>
    </li>
  );
}

/** Which sheet and column became what, with an example, folded. */
export function SheetsRead({
  sheets,
  structure,
}: {
  sheets: SpreadsheetSheet[];
  structure: ImportStructure["sheets"];
}) {
  const { t } = useTranslation();
  return (
    <details className="group surface">
      <summary className="flex cursor-pointer list-none items-center gap-3 border-divider px-4 py-3 group-open:border-b [&::-webkit-details-marker]:hidden">
        <h2 className={cardTitleClass}>{t("importReview.sheets.title")}</h2>
        <ChevronDown
          className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </summary>
      <div className="flex flex-col">
        {structure.map((found) => {
          const sheet = sheets[found.sheet]!;
          const { kind, headerRow, columns } = found;
          const read = isReadableSheet(found) || ((kind === "clients" || kind === "suppliers") && headerRow !== null);
          const why =
            kind === "other"
              ? "other"
              : kind === "assets" || kind === "quotes" || kind === "catalog"
                ? "notYet"
                : "unreadable";
          const body = headerRow === null ? [] : sheet.rows.slice(headerRow + 1);
          return (
            <section key={found.sheet} className="flex flex-col gap-2 border-divider px-4 py-4 [&+&]:border-t">
              <h3 className="m-0 flex flex-wrap items-baseline gap-x-2.5 font-medium">
                {sheet.name}
                <span className="text-sm font-normal text-muted-foreground">
                  {t(`importReview.sheets.kind.${kind}`)}
                </span>
              </h3>
              {read ? (
                <ul className="m-0 grid list-none gap-x-8 gap-y-1.5 p-0 text-sm lg:grid-cols-2">
                  {Object.entries(columns).map(([column, at]) => (
                    <li key={column} className="grid grid-cols-[minmax(0,1fr)_1rem_minmax(0,1fr)] gap-3">
                      <span className="min-w-0 break-words">
                        {sheet.rows[headerRow!]![at]}
                        <span className="block truncate text-muted-foreground">
                          {body.find((row) => row[at]?.trim())?.[at]}
                        </span>
                      </span>
                      <ArrowRight
                        className="mt-0.5 size-4 text-muted-foreground"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">{column}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-sm text-muted-foreground">{t(`importReview.sheets.${why}`)}</p>
              )}
            </section>
          );
        })}
        {sheets.length > structure.length && (
          <p className="m-0 border-t border-divider px-4 py-4 text-sm text-muted-foreground">
            {t("importReview.sheets.tooMany", { max: SAMPLE_MAX_SHEETS })}
          </p>
        )}
      </div>
    </details>
  );
}

/** What can be imported now, always in view: on phones, over the navigation bar. */
export function ImportBar({
  ready,
  visible,
  waiting,
  saving,
  sent,
  onImport,
  onImportVisible,
}: {
  ready: number;
  /** Those ready among the filter's, or null without a filter. */
  visible: number | null;
  waiting: number;
  saving: number;
  sent: number;
  onImport: () => void;
  onImportVisible: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="sticky bottom-[calc(max(16px,env(safe-area-inset-bottom)+4px)+4.5rem)] z-5 flex flex-wrap items-center justify-end gap-2.5 rounded-2xl border border-border bg-popover px-4 py-3 shadow-floating lg:bottom-4">
      <p
        role="status"
        className="m-0 flex min-w-0 flex-[1_1_12rem] items-center gap-2 text-sm text-muted-foreground empty:hidden"
      >
        {saving > 0 ? (
          <>
            <Loader2 className="size-4 shrink-0 animate-spin text-primary" strokeWidth={2} aria-hidden="true" />
            {t("importReview.bar.saving", { done: sent - saving, total: sent })}
          </>
        ) : waiting > 0 ? (
          t("importReview.bar.waiting", { count: waiting })
        ) : (
          ready === 0 && t("importReview.bar.nothing")
        )}
      </p>
      {visible !== null && visible > 0 && visible < ready && (
        <Button variant="secondary" className="max-sm:w-full" disabled={saving > 0} onClick={onImportVisible}>
          {t("importReview.bar.visible", { count: visible })}
        </Button>
      )}
      {ready > 0 && (
        <Button className="max-sm:w-full" disabled={saving > 0} onClick={onImport}>
          {t("importReview.bar.import", { count: ready })}
        </Button>
      )}
    </div>
  );
}

/** The file against cuentalibre, quarter by quarter, when nothing is left to import. */
export function QuarterChecks({ checks }: { checks: QuarterCheck[] }) {
  const { t } = useTranslation();
  const { periodLabel } = useDateLabels();
  return (
    <Section
      id="import-check"
      title={
        <span>
          <WithHelpTip text={t("importReview.check.title")} help={t("importReview.check.help")} />
        </span>
      }
      bodyClassName="gap-0 p-0 max-lg:p-0"
    >
      <ul className="m-0 flex list-none flex-col p-0 sm:hidden">
        {checks.map((check) => (
          <li key={periodKey(check.period)} className="flex flex-col gap-2 border-divider px-4 py-3 [&+&]:border-t">
            <span className="flex items-center justify-between gap-3 font-medium">
              {periodLabel(check.period)}
              <Missing count={check.missing} />
            </span>
            <dl className="m-0 grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="col-start-2 text-right text-muted-foreground">{t("importReview.check.file")}</dt>
              <dt className="text-right text-muted-foreground">{t("importReview.check.app")}</dt>
              {(["income", "expenses"] as const).map((side) => (
                <div key={side} className="contents">
                  <dt className="text-muted-foreground">{t(`importReview.check.${side}`)}</dt>
                  <dd className="m-0 text-right amount">{formatEUR(check[side].file)}</dd>
                  <dd className="m-0 text-right amount">{formatEUR(check[side].app)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <table className="w-full border-collapse max-sm:hidden">
        <thead>
          <tr className={table.headRow}>
            <th scope="col" className={table.th}>
              {t("importReview.check.quarter")}
            </th>
            {(["income", "expenses"] as const).flatMap((side) =>
              (["file", "app"] as const).map((where) => (
                <th key={`${side}-${where}`} scope="col" className={cn(table.th, "text-right")}>
                  {t(`importReview.check.${side}`)}
                  <span className="block font-normal text-muted-foreground normal-case">
                    {t(`importReview.check.${where}`)}
                  </span>
                </th>
              )),
            )}
            <th scope="col" className={table.th}>
              {t("common.status")}
            </th>
          </tr>
        </thead>
        <tbody>
          {checks.map((check) => (
            <tr key={periodKey(check.period)} className={table.row}>
              <th scope="row" className={cn(table.td, "text-left font-medium whitespace-nowrap")}>
                {periodLabel(check.period)}
              </th>
              {[check.income.file, check.income.app, check.expenses.file, check.expenses.app].map((amount, i) => (
                <td key={i} className={cn(table.td, "text-right amount")}>
                  {formatEUR(amount)}
                </td>
              ))}
              <td className={table.td}>
                <Missing count={check.missing} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function Missing({ count }: { count: number }) {
  const { t } = useTranslation();
  return count === 0 ? (
    <Badge tone="success">{t("importReview.check.complete")}</Badge>
  ) : (
    <Badge tone="warning">{t("importReview.check.missing", { count })}</Badge>
  );
}

/** Closes the quarters whose taxes were filed from the other app, so cuentalibre doesn't ask for them. */
export function FiledQuarters({ quarters }: { quarters: { period: Period; due: boolean }[] }) {
  const { t } = useTranslation();
  const { periodLabel } = useDateLabels();
  // Those past their deadline were most likely filed
  const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map());
  if (quarters.length === 0) return null;
  const isFiled = ({ period, due }: (typeof quarters)[number]) => changed.get(periodKey(period)) ?? due;
  const filed = quarters.filter(isFiled);
  return (
    <Section
      id="import-filed"
      title={
        <span>
          <WithHelpTip text={t("importReview.filed.title")} help={t("importReview.filed.help")} />
        </span>
      }
    >
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {quarters.map((quarter) => (
          <CheckField
            key={periodKey(quarter.period)}
            label={periodLabel(quarter.period)}
            checked={isFiled(quarter)}
            onChange={(check) => setChanged(new Map(changed).set(periodKey(quarter.period), check))}
          />
        ))}
      </div>
      <Button
        className="self-start max-sm:w-full"
        disabled={filed.length === 0}
        onClick={() => filed.forEach(({ period }) => void closingStore.close(period, new Date(), []))}
      >
        {t("importReview.filed.action", { count: filed.length })}
      </Button>
    </Section>
  );
}
