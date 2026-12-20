import { dateLabels } from "@/i18n/dates";
import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import {
  ChevronDown,
  CircleDollarSign,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Tag,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { periodKey, periodMonths, sumBy, type Cents, type Period } from "@cuentalibre/core";
import type { Expense, OtherPayee } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { Input, SearchField } from "@cuentalibre/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@cuentalibre/ui/components/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { AnimatedAmount } from "@/components/animated-amount";
import { HelpTip, Page, PageHeader, Toolbar } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import {
  ActionsMenu,
  EmptyState,
  FiltersButton,
  ToolbarButton,
  FiltersSheet,
  IconAction,
  MoreActionsTrigger,
  SortHeader,
  downloadCsv,
  useIsDesktop,
  type Action,
} from "@/features/sales/list-parts";
import { GroupedSelect } from "@/features/sales/form-fields";
import { formatDate, formatShortDate, parseEuros, periodCode } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { paymentMethodName } from "@/features/settings/settings-model";
import { TagChips } from "@/features/settings/tag-chip";
import { attachmentUrl, canOpenAttachment } from "@/data/files";
import { AttachmentsDialog } from "./form-parts";
import { ImportWithAiButton } from "./reading";
import { ExpenseLink } from "./expense-detail";
import { ExpensePaymentDialog } from "./payment-dialogs";
import {
  BulkPaymentDialog,
  BulkTagsDialog,
  SelectAllHeader,
  SelectCell,
  SelectionBar,
  useSelection,
  withTags,
  type Selection,
} from "@/features/sales/selection";
import {
  EXPENSE_STATUS,
  EXPENSE_STATUS_ORDER,
  NEW_EXPENSE_PATH,
  deductibleOf,
  expensePath,
  expenseStatus,
  payeeKey,
  payeeOf,
  type ExpenseStatus,
} from "./expenses-model";
import { expensesStore, useExpenses } from "./expenses-store";
import { EXPENSE_TYPE_GROUPS, expenseTypeLabel, expenseTypeShortLabel } from "./purchases-model";

const ALL = "all";
/** Social security of the self-employed owner (PGC 6422). */
const SOCIAL_SECURITY_TYPE = "6422";

interface Row {
  doc: Expense;
  payee: OtherPayee | null;
  payeeKey: string;
  status: ExpenseStatus;
  amount: Cents;
  deductible: Cents;
}

function inPeriod(isoDate: string, period: Period): boolean {
  const [year, month] = isoDate.split("-").map(Number);
  return year === period.year && periodMonths(period).includes(month! - 1);
}

function sum(rows: Row[], key: "amount" | "deductible") {
  return sumBy(rows, (r) => r[key]);
}

interface Filters {
  query: string;
  status: string;
  expenseType: string;
  payee: string;
  /** Zero-based month within the period, or ALL. */
  month: string;
  tag: string;
  amountFrom: string;
  amountTo: string;
}

const NO_FILTERS: Filters = {
  query: "",
  status: ALL,
  expenseType: ALL,
  payee: ALL,
  month: ALL,
  tag: ALL,
  amountFrom: "",
  amountTo: "",
};

function matches(r: Row, f: Filters): boolean {
  const q = f.query.trim().toLowerCase();
  const from = parseEuros(f.amountFrom);
  const to = parseEuros(f.amountTo);
  return (
    (f.status === ALL || r.status === f.status) &&
    (f.expenseType === ALL || r.doc.expenseType === f.expenseType) &&
    (f.payee === ALL || r.payeeKey === f.payee) &&
    (f.month === ALL || Number(r.doc.date.slice(5, 7)) - 1 === Number(f.month)) &&
    (f.tag === ALL || (r.doc.tags ?? []).includes(f.tag)) &&
    (from === null || r.amount >= from) &&
    (to === null || r.amount <= to) &&
    (!q ||
      [r.doc.number, r.doc.concept, r.payee?.name ?? "", r.payee?.taxId ?? "", r.doc.privateNotes].some((v) =>
        v.toLowerCase().includes(q),
      ))
  );
}

export function ExpensesListPage() {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const [filters, setFilters] = useState(NO_FILTERS);
  const desktop = useIsDesktop();
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState(DEFAULT_SORT);
  const expenses = useExpenses();

  const periodRows = useMemo(
    () =>
      expenses
        .filter((e) => inPeriod(e.date, period))
        .map((doc): Row => ({
          doc,
          payee: payeeOf(doc),
          payeeKey: payeeKey(doc),
          status: expenseStatus(doc),
          amount: doc.amount,
          deductible: deductibleOf(doc),
        })),
    [expenses, period],
  );

  const rows = useMemo(
    () =>
      sortRows(
        periodRows.filter((r) => matches(r, filters)),
        sort,
      ),
    [periodRows, filters, sort],
  );

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  // Filters other than search and status live behind the "Filtros" button
  const extraFilters = (["expenseType", "payee", "month", "tag", "amountFrom", "amountTo"] as const).filter(
    (k) => filters[k] !== NO_FILTERS[k],
  ).length;
  const filtered = extraFilters > 0 || filters.query.trim() !== "" || filters.status !== ALL;

  const tags = [...new Set(expenses.flatMap((e) => e.tags ?? []))].sort();
  const payees = [
    ...new Map(periodRows.filter((r) => r.payee).map((r) => [r.payeeKey, { value: r.payeeKey, label: r.payee!.name }])),
  ]
    .map(([, option]) => option)
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
  const exportName = `gastos-${periodCode(period)}`.toLowerCase();
  // A new period or filter starts with nothing marked
  const selection = useSelection(
    rows.map((r) => r.doc.id),
    JSON.stringify([periodKey(period), filters]),
  );
  const selectedRows = rows.filter((r) => selection.has(r.doc.id));

  const filterByPayee = (key: string) => {
    set("payee", key);
    setShowFilters(true);
  };

  // On phones the status sits in the filter panel, so the toolbar fits on one line
  const statusFilter = (
    <Select value={filters.status} onValueChange={(v) => set("status", v)}>
      <SelectTrigger aria-label={t("purchases.expensesList.statusFilter.status")} className="min-w-44">
        <span className="flex-1 text-left">
          <SelectValue />
        </span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t("purchases.expensesList.statusFilter.message")}</SelectItem>
        {EXPENSE_STATUS_ORDER.map((s) => (
          <SelectItem key={s} value={s}>
            {EXPENSE_STATUS[s].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          title={t("navigation.labels.expenses")}
          inline={<HelpTip side="bottom">{t("purchases.expensesList.overview")}</HelpTip>}
          actions={
            <>
              <ImportWithAiButton kind="expense" />
              <Link to={NEW_EXPENSE_PATH} className={cn(buttonVariants(), "max-lg:size-10 max-lg:px-0")}>
                <Plus strokeWidth={2} aria-hidden="true" />
                <span className="max-lg:sr-only">{t("purchases.expensesList.newExpense")}</span>
              </Link>
            </>
          }
        />

        <ExpenseSummary rows={periodRows} />

        <section
          aria-label={t("purchases.expensesList.expensesListPage.listExpenses")}
          className="flex animate-rise-in flex-col lg:overflow-hidden lg:surface"
          style={{ "--i": 1 } as CSSProperties}
        >
          {desktop && selectedRows.length > 0 ? (
            <SelectionBar
              label={t("sales.selection.countMasculine", { count: selectedRows.length })}
              onClear={selection.clear}
            >
              <ExpensesBulkActions rows={selectedRows} exportName={exportName} onDone={selection.clear} />
            </SelectionBar>
          ) : (
            <Toolbar>
              <SearchField
                value={filters.query}
                onChange={(e) => set("query", e.target.value)}
                placeholder={
                  desktop
                    ? t("purchases.expensesList.expensesListPage.conceptSupplierTaxIdPlaceholder")
                    : t("common.search")
                }
                aria-label={t("common.search")}
              />
              <div className="max-lg:hidden">{statusFilter}</div>
              <PeriodSelect
                compact
                value={period}
                onChange={(p) => {
                  setPeriod(p);
                  // The month belongs to the old period
                  set("month", ALL);
                }}
                years={availableYears}
                today={today}
              />
              <FiltersButton
                open={showFilters}
                controls="expense-filters"
                count={extraFilters}
                phoneCount={extraFilters + (filters.status !== ALL ? 1 : 0)}
                onToggle={() => setShowFilters((s) => !s)}
              />
              <ToolbarButton
                icon={Download}
                text={t("purchases.expensesList.expensesListPage.text")}
                label={t("purchases.expensesList.expensesListPage.download")}
                className="max-lg:hidden lg:ml-auto"
                disabled={rows.length === 0}
                onClick={() => exportCsv(rows, exportName)}
              />
            </Toolbar>
          )}

          <FiltersSheet open={showFilters} onOpenChange={setShowFilters} results={rows.length}>
            <FiltersPanel
              lead={
                <div className="flex min-w-0 flex-col gap-1 lg:hidden">
                  <span className="field-label">{t("common.status")}</span>
                  {statusFilter}
                </div>
              }
              filters={filters}
              period={period}
              payees={payees}
              tags={tags}
              onChange={set}
              // On phones the status is one of the panel's filters, so it goes too
              onClear={() => setFilters((f) => ({ ...NO_FILTERS, query: f.query, status: desktop ? f.status : ALL }))}
            />
          </FiltersSheet>

          {rows.length === 0 ? (
            <EmptyState
              message={
                filtered
                  ? t("purchases.expensesList.expensesListPage.expenseFilters")
                  : t("purchases.expensesList.expensesListPage.expensesPeriod")
              }
              hint={
                filtered
                  ? t("purchases.expensesList.expensesListPage.hint")
                  : t("purchases.expensesList.expensesListPage.changePeriodHint")
              }
              action={
                !filtered && (
                  <Link to={NEW_EXPENSE_PATH} className={cn(buttonVariants({ variant: "secondary" }), "mt-3")}>
                    <Plus strokeWidth={2} aria-hidden="true" />
                    {t("purchases.expensesList.newExpense")}
                  </Link>
                )
              }
            />
          ) : (
            <>
              {/* Keyed by period so the rows replay their entrance when it changes, like the dashboard */}
              <ExpensesTable
                key={`table-${periodKey(period)}`}
                rows={rows}
                sort={sort}
                onSort={setSort}
                onFilterPayee={filterByPayee}
                selection={selection}
              />
              <ExpensesList key={`list-${periodKey(period)}`} rows={rows} />
            </>
          )}
        </section>
      </Page>
    </TooltipProvider>
  );
}

function ExpenseSummary({ rows }: { rows: Row[] }) {
  const { t } = useTranslation();
  const count = (n: number) =>
    n === 1 ? t("purchases.expensesList.count.expense") : t("purchases.expensesList.count.expenses", { n });
  const pending = rows.filter((r) => r.status === "pending");
  const socialSecurity = rows.filter((r) => r.doc.expenseType === SOCIAL_SECURITY_TYPE);
  const stats: { label: string; value: Cents; detail: ReactNode }[] = [
    {
      label: t("purchases.expensesList.stats.expenseDeductible"),
      value: sum(rows, "deductible"),
      detail: t("purchases.expensesList.stats.apply"),
    },
    {
      label: t("purchases.expensesList.stats.totalExpenses"),
      value: sum(rows, "amount"),
      detail: t("purchases.expensesList.stats.taxes", { value: count(rows.length) }),
    },
    {
      label: t("purchases.expensesList.stats.contribution"),
      value: sum(socialSecurity, "amount"),
      detail:
        socialSecurity.length === 1
          ? t("purchases.expensesList.stats.contributionPeriod")
          : t("purchases.expensesList.stats.contributionsPeriod", { length: socialSecurity.length }),
    },
    {
      label: t("purchases.expensesList.stats.pendingPayment"),
      value: sum(pending, "amount"),
      detail: t("purchases.expensesList.stats.withoutPay", { value: count(pending.length) }),
    },
  ];
  // Phones already get these figures on Inicio: the list starts right away
  return (
    <dl className="m-0 hidden animate-rise-in gap-3 lg:grid lg:grid-cols-2 @5xl:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col surface">
          <dt className="border-b border-divider px-4 py-3 text-md font-semibold text-foreground lg:text-lg">
            {s.label}
          </dt>
          <dd className="m-0 px-4 pt-4 amount text-xl font-semibold lg:text-[2rem] lg:leading-10 lg:font-medium">
            <AnimatedAmount value={s.value} />
          </dd>
          <dd className="m-0 px-4 pt-1.5 pb-4 text-sm text-muted-foreground">{s.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

function FiltersPanel({
  lead,
  filters,
  period,
  payees,
  tags,
  onChange,
  onClear,
}: {
  /** Phones: the filters the toolbar has no room for, before the rest. */
  lead?: ReactNode;
  filters: Filters;
  period: Period;
  payees: { value: string; label: string }[];
  tags: string[];
  onChange: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const label = "field-label";
  const all = (text: string) => ({ value: ALL, label: text });
  return (
    <div
      id="expense-filters"
      className="grid gap-3 sm:grid-cols-2 lg:animate-fade-in lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end lg:border-y lg:border-border lg:bg-muted/50 lg:px-4 lg:py-3 lg:[&_:is(input,button)]:text-base"
    >
      {lead}
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("navigation.labels.supplier")}</span>
        <GroupedSelect
          id="filter-payee"
          value={filters.payee}
          onChange={(v) => onChange("payee", v)}
          groups={[{ options: [all(t("common.all")), ...payees] }]}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("purchases.expensesList.filtersPanel.typeExpense")}</span>
        <GroupedSelect
          id="filter-expense-type"
          value={filters.expenseType}
          onChange={(v) => onChange("expenseType", v)}
          groups={[{ options: [all(t("common.all"))] }, ...EXPENSE_TYPE_GROUPS]}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("purchases.expensesList.filtersPanel.month")}</span>
        <GroupedSelect
          id="filter-month"
          value={filters.month}
          onChange={(v) => onChange("month", v)}
          groups={[
            {
              options: [
                all(t("common.wholePeriod")),
                ...periodMonths(period).map((m) => ({ value: String(m), label: dateLabels.month(m) })),
              ],
            },
          ]}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("purchases.expensesList.filtersPanel.tag")}</span>
        <GroupedSelect
          id="filter-tag"
          value={filters.tag}
          onChange={(v) => onChange("tag", v)}
          disabled={tags.length === 0}
          groups={[
            {
              options: [
                all(tags.length ? t("common.allFeminine") : t("contacts.contactsList.contactsListPage.withoutTags")),
                ...tags.map((t) => ({ value: t, label: t })),
              ],
            },
          ]}
        />
      </label>
      <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
        <legend className={cn(label, "mb-1 p-0")}>{t("purchases.expensesList.filtersPanel.amount")}</legend>
        <div className="flex items-center gap-1.5">
          <Input
            inputMode="decimal"
            placeholder={t("purchases.expensesList.filtersPanel.placeholder")}
            aria-label={t("purchases.expensesList.filtersPanel.amount2")}
            value={filters.amountFrom}
            onChange={(e) => onChange("amountFrom", e.target.value)}
            aria-invalid={filters.amountFrom && parseEuros(filters.amountFrom) === null ? true : undefined}
            className="px-2.5 text-right amount"
          />
          <span className="text-muted-foreground">–</span>
          <Input
            inputMode="decimal"
            placeholder={t("purchases.expensesList.filtersPanel.placeholder2")}
            aria-label={t("purchases.expensesList.filtersPanel.amount3")}
            value={filters.amountTo}
            onChange={(e) => onChange("amountTo", e.target.value)}
            aria-invalid={filters.amountTo && parseEuros(filters.amountTo) === null ? true : undefined}
            className="px-2.5 text-right amount"
          />
        </div>
      </fieldset>
      <Button variant="secondary" onClick={onClear} className="justify-self-start">
        <X strokeWidth={1.8} aria-hidden="true" />
        {t("common.clearFilters")}
      </Button>
    </div>
  );
}

type SortKey = "date" | "concept" | "payee" | "type" | "status" | "amount" | "deductible";
type SortDir = "asc" | "desc";
interface Sort {
  key: SortKey;
  dir: SortDir;
}

/** Columns marked `wide` only show when the page is wide, so the table fits on small laptops. */
const COLUMNS: { key: SortKey; label: string; numeric?: boolean; wide?: boolean }[] = [
  {
    key: "date",
    get label() {
      return t("common.date");
    },
  },
  {
    key: "concept",
    get label() {
      return t("common.concept");
    },
  },
  {
    key: "payee",
    get label() {
      return t("navigation.labels.supplier");
    },
  },
  {
    key: "type",
    get label() {
      return t("purchases.expensesList.typeLabel");
    },
    wide: true,
  },
  {
    key: "status",
    get label() {
      return t("common.status");
    },
  },
  {
    key: "amount",
    get label() {
      return t("common.amount");
    },
    numeric: true,
  },
  {
    key: "deductible",
    get label() {
      return t("purchases.expensesList.deductibleLabel");
    },
    numeric: true,
    wide: true,
  },
];
const { wideOnly } = table;

const byText = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });

const COMPARE: Record<SortKey, (a: Row, b: Row) => number> = {
  date: (a, b) => a.doc.date.localeCompare(b.doc.date),
  concept: (a, b) => byText(a.doc.concept, b.doc.concept),
  payee: (a, b) => byText(a.payee?.name ?? "", b.payee?.name ?? ""),
  type: (a, b) => byText(expenseTypeShortLabel(a.doc.expenseType), expenseTypeShortLabel(b.doc.expenseType)),
  status: (a, b) => byText(EXPENSE_STATUS[a.status].label, EXPENSE_STATUS[b.status].label),
  amount: (a, b) => a.amount - b.amount,
  deductible: (a, b) => a.deductible - b.deductible,
};

const DEFAULT_SORT: Sort = { key: "date", dir: "desc" };

function sortRows(rows: Row[], sort: Sort): Row[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * COMPARE[sort.key](a, b));
}

/** Clicking the active column flips it; a new column starts with the most useful direction. */
function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: key === "date" || key === "amount" || key === "deductible" ? "desc" : "asc" };
}

function ExpensesTable({
  rows,
  sort,
  onSort,
  onFilterPayee,
  selection,
}: {
  rows: Row[];
  sort: Sort;
  onSort: (sort: Sort) => void;
  onFilterPayee: (key: string) => void;
  selection: Selection;
}) {
  const { t } = useTranslation();
  const th = cn(table.th, "px-2.5");
  const td = cn(table.td, "px-2.5");
  return (
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full border-collapse @5xl:min-w-[980px]">
        <thead>
          <tr className={table.headRow}>
            <SelectAllHeader selection={selection} />
            {COLUMNS.map((c) => (
              <SortHeader
                key={c.key}
                label={c.label}
                numeric={c.numeric}
                dir={sort.key === c.key ? sort.dir : null}
                onClick={() => onSort(nextSort(sort, c.key))}
                className={cn(th, c.wide && wideOnly)}
              />
            ))}
            <th scope="col" className={cn(th, "text-center")}>
              {t("common.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={r.doc.id}
              className={cn(table.row, "animate-row-in", selection.has(r.doc.id) && "bg-primary-soft")}
              style={{ "--i": i } as CSSProperties}
            >
              <SelectCell selection={selection} id={r.doc.id} label={r.doc.concept} />
              <td className={cn(td, "whitespace-nowrap text-muted-foreground")}>{formatDate(r.doc.date)}</td>
              <td className={td}>
                <div className="flex min-w-0 flex-col">
                  <ExpenseLink
                    doc={r.doc}
                    title={r.doc.concept}
                    className="block max-w-48 truncate font-medium text-foreground no-underline hover:text-primary"
                  >
                    {r.doc.concept}
                  </ExpenseLink>
                  {r.doc.number && <span className="text-xs text-muted-foreground tabular-nums">{r.doc.number}</span>}
                  <TagChips tags={r.doc.tags} className="mt-1 max-w-48" />
                </div>
              </td>
              <td className={td}>
                {r.payee ? (
                  <div className="group relative flex items-center">
                    <div className="flex min-w-0 flex-col">
                      <span className="max-w-36 truncate whitespace-nowrap" title={r.payee.name}>
                        {r.payee.name}
                      </span>
                      {r.payee.taxId && (
                        <span className="text-xs text-muted-foreground tabular-nums">{r.payee.taxId}</span>
                      )}
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={t("purchases.expensesList.expensesTable.viewExpenses", { name: r.payee.name })}
                          onClick={() => onFilterPayee(r.payeeKey)}
                          className="absolute -right-1.5 size-7 bg-card px-0 opacity-0 shadow-sm group-hover:opacity-100 focus-visible:opacity-100"
                        >
                          <Filter className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("purchases.expensesList.expensesTable.supplier")}</TooltipContent>
                    </Tooltip>
                  </div>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
              <td className={cn(td, wideOnly, "text-sm")}>
                <span className="block max-w-32 truncate" title={expenseTypeLabel(r.doc.expenseType)}>
                  {expenseTypeShortLabel(r.doc.expenseType)}
                </span>
              </td>
              <td className={td}>
                <StatusBadge row={r} />
              </td>
              <td className={cn(td, "text-right amount font-semibold")}>{formatEUR(r.amount)}</td>
              <td className={cn(td, wideOnly, "text-right")}>
                <span
                  className={cn(
                    "block text-sm font-medium whitespace-nowrap",
                    r.doc.imputation !== 100 && "text-warning",
                  )}
                >
                  {r.doc.imputation} %
                </span>
                <span className="block amount text-xs text-muted-foreground">{formatEUR(r.deductible)}</span>
              </td>
              <td className={cn(td, "px-1.5 first:pl-1.5 last:pr-1.5")}>
                <QuickActions row={r} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-border bg-muted font-semibold">
            <td colSpan={4} className={cn(td, "text-sm text-muted-foreground")}>
              {rows.length}{" "}
              {rows.length === 1
                ? t("purchases.expensesList.expensesTable.expense")
                : t("purchases.expensesList.expensesTable.expenses")}
            </td>
            <td className={cn(td, wideOnly)} />
            <td className={td} />
            <td className={cn(td, "text-right amount")}>
              <AnimatedAmount value={sum(rows, "amount")} />
            </td>
            <td className={cn(td, wideOnly, "text-right amount")}>
              <AnimatedAmount value={sum(rows, "deductible")} />
            </td>
            <td className={td} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** The status of a row; clicking it opens the payment, as the dollar does. */
function StatusBadge({ row }: { row: Row }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const status = EXPENSE_STATUS[row.status];
  return (
    <>
      <button
        type="button"
        aria-label={`${status.label}: ${t("purchases.expensesList.primary.payment")}`}
        onClick={() => setOpen(true)}
        className="cursor-pointer rounded-md border-0 bg-transparent p-0 transition-opacity hover:opacity-75"
      >
        <Badge tone={status.tone}>{status.label}</Badge>
      </button>
      {open && <ExpensePaymentDialog doc={row.doc} onOpenChange={setOpen} />}
    </>
  );
}

function ExpensesList({ rows }: { rows: Row[] }) {
  const { t } = useTranslation();
  return (
    <ul className="m-0 flex list-none flex-col overflow-hidden surface px-4 py-0 lg:hidden">
      {rows.map((r, i) => (
        <li
          key={r.doc.id}
          className="flex animate-row-in items-center gap-1 border-b border-divider"
          style={{ "--i": i } as CSSProperties}
        >
          <Link
            to={expensePath(r.doc)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-3 text-foreground no-underline transition-opacity duration-150 active:opacity-60"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium">{r.doc.concept}</span>
              <span className="truncate text-sm text-muted-foreground">
                {[r.payee?.name, formatShortDate(r.doc.date)].filter(Boolean).join(" · ")}
              </span>
              <TagChips tags={r.doc.tags} className="mt-0.5" />
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="amount text-base">{formatEUR(r.amount)}</span>
              <Badge tone={EXPENSE_STATUS[r.status].tone}>{EXPENSE_STATUS[r.status].label}</Badge>
            </div>
          </Link>
          <RowActions row={r} />
        </li>
      ))}
      <li className="flex justify-between py-3 text-sm text-muted-foreground">
        <span>
          {rows.length} {rows.length === 1 ? t("purchases.expensesList.expense") : t("purchases.expensesList.expenses")}
        </span>
        <span>
          {t("purchases.expensesList.total")}{" "}
          <AnimatedAmount value={sum(rows, "amount")} className="amount font-semibold text-foreground" />
        </span>
      </li>
    </ul>
  );
}

/** Every operation available on an expense, grouped so the menu can split them with separators. */
function useExpenseActions(row: Row) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const lockedQuarterOf = useLockedQuarter();
  const { doc } = row;
  const attachments = doc.attachments ?? [];
  const viewable = attachments.find(canOpenAttachment);

  const [dialog, setDialog] = useState<"documents" | "payment" | null>(null);
  const attach: Action = {
    label:
      attachments.length > 0
        ? t("purchases.expensesList.attach.documentsAttachments", { length: attachments.length })
        : t("purchases.expensesList.attach.attachDocuments"),
    icon: Paperclip,
    run: () => setDialog("documents"),
  };
  const close = (open: boolean) => !open && setDialog(null);
  const dialogs =
    dialog === "documents" ? (
      <AttachmentsDialog
        title={t("purchases.expensesList.dialogs.documentsExpense", { concept: doc.concept })}
        attachments={attachments}
        examples={t("purchases.expensesList.dialogs.examples")}
        onChange={(next) => expensesStore.update(doc.id, { attachments: next })}
        onOpenChange={close}
      />
    ) : dialog === "payment" ? (
      <ExpensePaymentDialog doc={doc} onOpenChange={close} />
    ) : null;

  const view: Action = {
    label: viewable
      ? t("purchases.expensesList.view.viewReceipt")
      : attachments.length > 0
        ? t("purchases.expensesList.view.receiptSession")
        : t("purchases.expensesList.view.withoutReceiptAttachment"),
    icon: ExternalLink,
    run: viewable ? () => window.open(attachmentUrl(viewable), "_blank", "noopener") : undefined,
  };

  // As with issued invoices, the dollar opens the payment: nothing is booked without confirming it
  const primary: Action = {
    label: t("purchases.expensesList.primary.payment"),
    icon: CircleDollarSign,
    run: () => setDialog("payment"),
  };

  const locked = lockedQuarterOf(doc.date) !== null;
  const groups: Action[][] = [
    [
      {
        label: locked ? t("purchases.expensesList.groups.viewExpense") : t("purchases.expensesList.groups.editExpense"),
        icon: Pencil,
        run: () => navigate(expensePath(doc)),
      },
      {
        label: t("purchases.expensesList.groups.create"),
        icon: Copy,
        run: () => navigate(`${NEW_EXPENSE_PATH}?desde=${doc.id}`),
      },
    ],
    [primary, attach, view],
    [
      {
        label: locked
          ? t("purchases.expensesList.groups.deleteExpenseQuarterClosed")
          : t("purchases.expensesList.groups.deleteExpense"),
        icon: Trash2,
        danger: true,
        run: locked
          ? undefined
          : () => {
              if (
                window.confirm(
                  t("purchases.expensesList.groups.deleteExpense2", {
                    concept: doc.concept,
                    eUR: formatEUR(doc.amount),
                  }),
                )
              )
                expensesStore.remove(doc.id);
            },
      },
    ],
  ];

  // Phones open on the everyday few; the rest stays behind "Más acciones"
  const essentials: Action[] = [primary, view, attach];

  return {
    attach,
    primary,
    groups,
    essentials,
    dialogs,
    attachments: attachments.length,
    label: t("purchases.expensesList.expenseActions.expense", { concept: doc.concept }),
  };
}

/** Desktop: the usual operations one click away, the rest behind the ellipsis. */
function QuickActions({ row }: { row: Row }) {
  const { t } = useTranslation();
  const { attach, primary, groups, dialogs, attachments, label } = useExpenseActions(row);
  return (
    <div className="flex items-center justify-center gap-0.5">
      {dialogs}
      <IconAction action={attach} badge={attachments} />
      <IconAction action={primary} />
      <ActionsMenu
        groups={groups}
        trigger={<MoreActionsTrigger label={t("purchases.expensesList.quickActions.label", { label })} tooltip />}
      />
    </div>
  );
}

/** Mobile: the everyday actions first, everything else one tap further. */
function RowActions({ row }: { row: Row }) {
  const { t } = useTranslation();
  const { groups, essentials, dialogs, label } = useExpenseActions(row);
  return (
    <>
      {dialogs}
      <ActionsMenu
        groups={groups}
        essentials={essentials}
        trigger={<MoreActionsTrigger label={t("purchases.expensesList.rowActions.label", { label })} />}
      />
    </>
  );
}

/** What can be done with the marked expenses at once (desktop). */
function ExpensesBulkActions({ rows, exportName, onDone }: { rows: Row[]; exportName: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<"tags" | "pay" | null>(null);
  const pending = rows.filter((r) => !r.doc.payment);
  const close = (open: boolean) => !open && setDialog(null);
  return (
    <>
      <ToolbarButton
        icon={Download}
        text={t("sales.selection.actions.csv")}
        label={t("sales.selection.actions.csvLabel")}
        onClick={() => exportCsv(rows, exportName)}
      />
      <ToolbarButton
        icon={Tag}
        text={t("sales.selection.actions.tags")}
        label={t("sales.selection.actions.tagsLabel")}
        onClick={() => setDialog("tags")}
      />
      <ToolbarButton
        icon={CircleDollarSign}
        text={t("purchases.selection.payExpenses")}
        label={pending.length > 0 ? t("purchases.selection.payExpenses") : t("sales.selection.actions.nothingPending")}
        disabled={pending.length === 0}
        onClick={() => setDialog("pay")}
      />
      {dialog === "tags" && (
        <BulkTagsDialog
          onSave={(tags) => {
            for (const { doc } of rows) expensesStore.update(doc.id, { tags: withTags(doc.tags, tags) });
            onDone();
          }}
          onOpenChange={close}
        />
      )}
      {dialog === "pay" && (
        <BulkPaymentDialog
          title={t("purchases.selection.payExpenses")}
          description={t("purchases.selection.payExpensesDescription", { count: pending.length })}
          dateLabel={t("sales.selection.payment.paidOn")}
          items={pending.map((r) => ({
            id: r.doc.id,
            label: r.doc.concept,
            party: r.payee?.name,
            date: r.doc.date,
            amount: r.amount,
          }))}
          onConfirm={(settlements) => {
            for (const { doc } of pending) {
              const payment = settlements[doc.id];
              if (payment) expensesStore.update(doc.id, { payment });
            }
            onDone();
          }}
          onOpenChange={close}
        />
      )}
    </>
  );
}

function exportCsv(rows: Row[], name: string) {
  // Spanish headers whatever the app language: the expense import reads them back
  downloadCsv(
    [
      "Fecha",
      "Número",
      "Concepto",
      "Proveedor",
      "NIF",
      "Tipo de gasto",
      "Estado",
      "Fecha de pago",
      "Método de pago",
      "Importe",
      "Imputación %",
      "Deducible",
    ],
    rows.map((r) => [
      r.doc.date,
      r.doc.number,
      r.doc.concept,
      r.payee?.name ?? "",
      r.payee?.taxId ?? "",
      expenseTypeLabel(r.doc.expenseType, true),
      EXPENSE_STATUS[r.status].sourceLabel,
      r.doc.payment?.date ?? "",
      r.doc.payment ? (paymentMethodName(r.doc.payment.paymentMethodId) ?? "") : "",
      r.amount,
      String(r.doc.imputation),
      r.deductible,
    ]),
    name,
  );
}
