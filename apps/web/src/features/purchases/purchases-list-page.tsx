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
  FileX2,
  Tag,
  Filter,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  amortizationBetween,
  cents,
  newId,
  periodKey,
  periodMonths,
  sumBy,
  type Cents,
  type Period,
} from "@cuentalibre/core";
import type { Contact, ExpenseType, PurchaseInvoice } from "@cuentalibre/contracts";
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
import { TagChips } from "@/features/settings/tag-chip";
import { formatDate, formatShortDate, parseEuros, periodCode } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { attachmentUrl, canOpenAttachment } from "@/data/files";
import { ImportWithAiButton } from "./reading";
import { AttachmentsDialog } from "./form-parts";
import { PurchaseLink } from "./purchase-detail";
import { PurchasePaymentsDialog } from "./payment-dialogs";
import {
  assetCategoryLabel,
  EXPENSE_TYPE_GROUPS,
  NEW_ASSET_PATH,
  NEW_PURCHASE_PATH,
  PURCHASE_STATUS,
  PURCHASE_STATUS_ORDER,
  assetOf,
  deductible,
  expenseTypeLabel,
  outstanding,
  purchaseStatus,
  purchasePath,
  purchaseTotals,
  supplierOf,
  type PurchaseStatus,
} from "./purchases-model";
import { purchasesStore, usePurchaseInvoices } from "./purchases-store";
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

const ALL = "all";

/** The list serves both received invoices and investment goods, which are received invoices too. */
export type PurchaseListKind = "invoice" | "asset";

const LIST_KINDS: Record<
  PurchaseListKind,
  { title: string; help: string; newLabel: string; newPath: string; export: string; empty: string; filtered: string }
> = {
  invoice: {
    get title() {
      return t("navigation.labels.receivedInvoices");
    },
    get help() {
      return t("purchases.purchasesList.listKinds.invoiceHelp");
    },
    get newLabel() {
      return t("purchases.purchasesList.listKinds.invoiceNewLabel");
    },
    newPath: NEW_PURCHASE_PATH,
    export: "facturas-recibidas",
    get empty() {
      return t("purchases.purchasesList.listKinds.invoiceEmpty");
    },
    get filtered() {
      return t("purchases.purchasesList.listKinds.invoiceFiltered");
    },
  },
  asset: {
    get title() {
      return t("navigation.labels.assets");
    },
    get help() {
      return t("purchases.purchasesList.listKinds.assetHelp");
    },
    get newLabel() {
      return t("purchases.purchasesList.listKinds.assetNewLabel");
    },
    newPath: NEW_ASSET_PATH,
    export: "bienes-de-inversion",
    get empty() {
      return t("purchases.purchasesList.listKinds.assetEmpty");
    },
    get filtered() {
      return t("purchases.purchasesList.listKinds.assetFiltered");
    },
  },
};

/** First and last day (ISO) of a period. */
function periodBounds(period: Period): [string, string] {
  const months = periodMonths(period);
  const first = months[0]! + 1;
  const last = months.at(-1)! + 1;
  const lastDay = new Date(Date.UTC(period.year, last, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return [`${period.year}-${pad(first)}-01`, `${period.year}-${pad(last)}-${pad(lastDay)}`];
}

interface Row {
  doc: PurchaseInvoice;
  supplier: Contact;
  status: PurchaseStatus;
  base: Cents;
  vat: Cents;
  withholding: Cents;
  total: Cents;
  outstanding: Cents;
  deductibleBase: Cents;
  deductibleVat: Cents;
  /** Investment goods: amortization of the period shown. */
  amortization: Cents;
}

type Amount =
  "base" | "vat" | "withholding" | "total" | "outstanding" | "deductibleBase" | "deductibleVat" | "amortization";

function inPeriod(isoDate: string, period: Period): boolean {
  const [year, month] = isoDate.split("-").map(Number);
  return year === period.year && periodMonths(period).includes(month! - 1);
}

function sum(rows: Row[], key: Amount) {
  return sumBy(rows, (r) => r[key]);
}

interface Filters {
  query: string;
  status: string;
  expenseType: string;
  supplierId: string;
  /** Zero-based month within the period, or ALL. */
  month: string;
  tag: string;
  totalFrom: string;
  totalTo: string;
}

const NO_FILTERS: Filters = {
  query: "",
  status: ALL,
  expenseType: ALL,
  supplierId: ALL,
  month: ALL,
  tag: ALL,
  totalFrom: "",
  totalTo: "",
};

function matches(r: Row, f: Filters): boolean {
  const q = f.query.trim().toLowerCase();
  const from = parseEuros(f.totalFrom);
  const to = parseEuros(f.totalTo);
  return (
    (f.status === ALL || r.status === f.status) &&
    (f.expenseType === ALL || r.doc.expenseType === f.expenseType) &&
    (f.supplierId === ALL || r.doc.supplierId === f.supplierId) &&
    (f.month === ALL || Number(r.doc.bookedOn.slice(5, 7)) - 1 === Number(f.month)) &&
    (f.tag === ALL || (r.doc.tags ?? []).includes(f.tag)) &&
    (from === null || r.total >= from) &&
    (to === null || r.total <= to) &&
    (!q ||
      [r.doc.number, r.supplier.name, r.supplier.taxId, r.doc.privateNotes, ...r.doc.lines.map((l) => l.concept)].some(
        (v) => v.toLowerCase().includes(q),
      ))
  );
}

export function PurchasesListPage({ kind = "invoice" }: { kind?: PurchaseListKind }) {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const [filters, setFilters] = useState(NO_FILTERS);
  const desktop = useIsDesktop();
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState(DEFAULT_SORT);
  const all = usePurchaseInvoices();
  const invoices = useMemo(() => all.filter((d) => Boolean(d.asset) === (kind === "asset")), [all, kind]);
  const copy = LIST_KINDS[kind];

  const periodRows = useMemo(() => {
    const [from, to] = periodBounds(period);
    return invoices
      .filter((d) => inPeriod(d.bookedOn, period))
      .map((doc): Row => {
        const totals = purchaseTotals(doc);
        const ded = deductible(doc);
        return {
          doc,
          supplier: supplierOf(doc),
          status: purchaseStatus(doc, today),
          ...totals,
          outstanding: outstanding(doc),
          deductibleBase: ded.base,
          deductibleVat: ded.vat,
          amortization: doc.asset ? amortizationBetween(assetOf(doc), from, to) : cents(0),
        };
      });
  }, [invoices, period, today]);

  // What every investment good amortizes in the period, also those bought earlier
  const periodAmortization = useMemo(() => {
    if (kind !== "asset") return cents(0);
    const [from, to] = periodBounds(period);
    return sumBy(invoices, (doc) => amortizationBetween(assetOf(doc), from, to));
  }, [invoices, kind, period]);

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
  const extraFilters = (["expenseType", "supplierId", "month", "tag", "totalFrom", "totalTo"] as const).filter(
    (k) => filters[k] !== NO_FILTERS[k],
  ).length;
  const filtered = extraFilters > 0 || filters.query.trim() !== "" || filters.status !== ALL;

  const tags = [...new Set(invoices.flatMap((d) => d.tags ?? []))].sort();
  const periodSuppliers = [...new Map(periodRows.map((r) => [r.supplier.id, r.supplier])).values()].sort((a, b) =>
    a.name.localeCompare(b.name, "es"),
  );
  const exportName = `${copy.export}-${periodCode(period)}`.toLowerCase();
  // A new period or filter starts with nothing marked
  const selection = useSelection(
    rows.map((r) => r.doc.id),
    JSON.stringify([kind, periodKey(period), filters]),
  );
  const selectedRows = rows.filter((r) => selection.has(r.doc.id));

  const filterBySupplier = (supplierId: string) => {
    set("supplierId", supplierId);
    setShowFilters(true);
  };

  // On phones the status sits in the filter panel, so the toolbar fits on one line
  const statusFilter = (
    <Select value={filters.status} onValueChange={(v) => set("status", v)}>
      <SelectTrigger aria-label={t("purchases.purchasesList.statusFilter.status")} className="min-w-44">
        <span className="flex-1 text-left">
          <SelectValue />
        </span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t("purchases.purchasesList.statusFilter.message")}</SelectItem>
        {PURCHASE_STATUS_ORDER.map((s) => (
          <SelectItem key={s} value={s}>
            {PURCHASE_STATUS[s].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          title={copy.title}
          inline={<HelpTip side="bottom">{copy.help}</HelpTip>}
          actions={
            <>
              {kind === "invoice" && <ImportWithAiButton kind="invoice" />}
              <Link to={copy.newPath} className={cn(buttonVariants(), "max-lg:size-10 max-lg:px-0")}>
                <Plus strokeWidth={2} aria-hidden="true" />
                <span className="max-lg:sr-only">{copy.newLabel}</span>
              </Link>
            </>
          }
        />

        {kind === "asset" ? (
          <AssetSummary rows={periodRows} amortization={periodAmortization} />
        ) : (
          <PurchaseSummary rows={periodRows} />
        )}

        <section
          aria-label={t("purchases.purchasesList.purchasesListPage.list", { lowerCase: copy.title.toLowerCase() })}
          className="flex animate-rise-in flex-col lg:overflow-hidden lg:surface"
          style={{ "--i": 1 } as CSSProperties}
        >
          {desktop && selectedRows.length > 0 ? (
            <SelectionBar
              label={t(kind === "asset" ? "sales.selection.countMasculine" : "sales.selection.countFeminine", {
                count: selectedRows.length,
              })}
              onClear={selection.clear}
            >
              <PurchasesBulkActions kind={kind} rows={selectedRows} exportName={exportName} onDone={selection.clear} />
            </SelectionBar>
          ) : (
            <Toolbar>
              <SearchField
                value={filters.query}
                onChange={(e) => set("query", e.target.value)}
                placeholder={
                  desktop
                    ? t("purchases.purchasesList.purchasesListPage.numberSupplierTaxIdPlaceholder")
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
                controls="purchase-filters"
                count={extraFilters}
                phoneCount={extraFilters + (filters.status !== ALL ? 1 : 0)}
                onToggle={() => setShowFilters((s) => !s)}
              />
              <ToolbarButton
                icon={Download}
                text={t("purchases.purchasesList.purchasesListPage.text")}
                label={t("purchases.purchasesList.purchasesListPage.download")}
                className="max-lg:hidden lg:ml-auto"
                disabled={rows.length === 0}
                onClick={() => exportCsv(rows, exportName, kind)}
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
              suppliers={periodSuppliers}
              tags={tags}
              onChange={set}
              // On phones the status is one of the panel's filters, so it goes too
              onClear={() => setFilters((f) => ({ ...NO_FILTERS, query: f.query, status: desktop ? f.status : ALL }))}
            />
          </FiltersSheet>

          {rows.length === 0 ? (
            <EmptyState
              message={filtered ? copy.filtered : copy.empty}
              hint={
                filtered
                  ? t("purchases.purchasesList.purchasesListPage.hint")
                  : t("purchases.purchasesList.purchasesListPage.changePeriodHint")
              }
              action={
                !filtered && (
                  <Link to={copy.newPath} className={cn(buttonVariants({ variant: "secondary" }), "mt-3")}>
                    <Plus strokeWidth={2} aria-hidden="true" />
                    {copy.newLabel}
                  </Link>
                )
              }
            />
          ) : (
            <>
              {/* Keyed by period so the rows replay their entrance when it changes, like the dashboard */}
              <PurchasesTable
                key={`table-${periodKey(period)}`}
                kind={kind}
                rows={rows}
                sort={sort}
                onSort={setSort}
                onFilterSupplier={filterBySupplier}
                selection={selection}
              />
              <PurchasesList key={`list-${periodKey(period)}`} rows={rows} />
            </>
          )}
        </section>
      </Page>
    </TooltipProvider>
  );
}

/** Deductible figures first: they are what lowers the taxes (forms 303 and 130). */
function PurchaseSummary({ rows }: { rows: Row[] }) {
  const { t } = useTranslation();
  const invoices = (n: number) =>
    n === 1 ? t("purchases.purchasesList.invoices.invoice") : t("purchases.purchasesList.invoices.invoices", { n });
  const unpaid = rows.filter((r) => r.status !== "paid");
  const overdue = sum(
    rows.filter((r) => r.status === "overdue"),
    "outstanding",
  );
  const base = sum(rows, "base");
  const vat = sum(rows, "vat");
  const stats: { label: string; value: Cents; detail: ReactNode }[] = [
    {
      label: t("purchases.purchasesList.stats.expenseDeductible"),
      value: sum(rows, "deductibleBase"),
      detail: t("purchases.purchasesList.stats.withoutVatBaseTotal", { eUR: formatEUR(base) }),
    },
    {
      label: t("purchases.purchasesList.stats.vatDeductible"),
      value: sum(rows, "deductibleVat"),
      detail: t("purchases.purchasesList.stats.vatInvoices", { eUR: formatEUR(vat) }),
    },
    {
      label: t("purchases.purchasesList.stats.totalInvoices"),
      value: sum(rows, "total"),
      detail: t("purchases.purchasesList.stats.vatWithholding", { invoices: invoices(rows.length) }),
    },
    {
      label: t("purchases.purchasesList.stats.pendingPayment"),
      value: sum(unpaid, "outstanding"),
      detail:
        overdue > 0 ? (
          <span className="text-destructive">
            {t("purchases.purchasesList.stats.detail", { eUR: formatEUR(overdue) })}
          </span>
        ) : (
          t("purchases.purchasesList.stats.withoutPay", { invoices: invoices(unpaid.length) })
        ),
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

/** Investment goods: what they cost and what they lower the income tax by through amortization. */
function AssetSummary({ rows, amortization }: { rows: Row[]; amortization: Cents }) {
  const { t } = useTranslation();
  const goods = (n: number) =>
    n === 1 ? t("purchases.purchasesList.goods.message") : t("purchases.purchasesList.goods.message2", { n });
  const unpaid = rows.filter((r) => r.status !== "paid");
  const stats: { label: string; value: Cents; detail: ReactNode }[] = [
    {
      label: t("purchases.purchasesList.stats.amortizationLabel"),
      value: amortization,
      detail: t("purchases.purchasesList.stats.amortizationDetail"),
    },
    {
      label: t("purchases.purchasesList.stats.vatDeductible"),
      value: sum(rows, "deductibleVat"),
      detail: t("purchases.purchasesList.stats.detail2"),
    },
    {
      label: t("purchases.purchasesList.stats.period"),
      value: sum(rows, "base"),
      detail: t("purchases.purchasesList.stats.withoutVat", { goods: goods(rows.length) }),
    },
    {
      label: t("purchases.purchasesList.stats.pendingPayment"),
      value: sum(unpaid, "outstanding"),
      detail: t("purchases.purchasesList.stats.withoutPay2", { goods: goods(unpaid.length) }),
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
  suppliers,
  tags,
  onChange,
  onClear,
}: {
  /** Phones: the filters the toolbar has no room for, before the rest. */
  lead?: ReactNode;
  filters: Filters;
  period: Period;
  suppliers: Contact[];
  tags: string[];
  onChange: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const label = "field-label";
  const all = (text: string) => ({ value: ALL, label: text });
  return (
    <div
      id="purchase-filters"
      className="grid gap-3 sm:grid-cols-2 lg:animate-fade-in lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end lg:border-y lg:border-border lg:bg-muted/50 lg:px-4 lg:py-3 lg:[&_:is(input,button)]:text-base"
    >
      {lead}
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("navigation.labels.supplier")}</span>
        <GroupedSelect
          id="filter-supplier"
          value={filters.supplierId}
          onChange={(v) => onChange("supplierId", v)}
          groups={[{ options: [all(t("common.all")), ...suppliers.map((s) => ({ value: s.id, label: s.name }))] }]}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("purchases.purchasesList.filtersPanel.typeExpense")}</span>
        <GroupedSelect
          id="filter-expense-type"
          value={filters.expenseType}
          onChange={(v) => onChange("expenseType", v)}
          groups={[{ options: [all(t("common.all"))] }, ...EXPENSE_TYPE_GROUPS]}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("purchases.purchasesList.filtersPanel.month")}</span>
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
        <span className={label}>{t("purchases.purchasesList.filtersPanel.tag")}</span>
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
        <legend className={cn(label, "mb-1 p-0")}>{t("purchases.purchasesList.filtersPanel.total")}</legend>
        <div className="flex items-center gap-1.5">
          <Input
            inputMode="decimal"
            placeholder={t("purchases.purchasesList.filtersPanel.placeholder")}
            aria-label={t("purchases.purchasesList.filtersPanel.total2")}
            value={filters.totalFrom}
            onChange={(e) => onChange("totalFrom", e.target.value)}
            aria-invalid={filters.totalFrom && parseEuros(filters.totalFrom) === null ? true : undefined}
            className="px-2.5 text-right amount"
          />
          <span className="text-muted-foreground">–</span>
          <Input
            inputMode="decimal"
            placeholder={t("purchases.purchasesList.filtersPanel.placeholder2")}
            aria-label={t("purchases.purchasesList.filtersPanel.total3")}
            value={filters.totalTo}
            onChange={(e) => onChange("totalTo", e.target.value)}
            aria-invalid={filters.totalTo && parseEuros(filters.totalTo) === null ? true : undefined}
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

type SortKey = "number" | "date" | "supplier" | "status" | "base" | "vat" | "withholding" | "amortization" | "total";
type SortDir = "asc" | "desc";
interface Sort {
  key: SortKey;
  dir: SortDir;
}

/** Columns marked `wide` only show when the page is wide; on small laptops the total is enough. */
const COLUMNS: { key: SortKey; label: string; numeric?: boolean; wide?: boolean }[] = [
  {
    key: "number",
    get label() {
      return t("common.number");
    },
  },
  {
    key: "date",
    get label() {
      return t("common.date");
    },
  },
  {
    key: "supplier",
    get label() {
      return t("navigation.labels.supplier");
    },
  },
  {
    key: "status",
    get label() {
      return t("common.status");
    },
  },
  {
    key: "base",
    get label() {
      return t("purchases.purchasesList.baseLabel");
    },
    numeric: true,
    wide: true,
  },
  {
    key: "vat",
    get label() {
      return t("common.vat");
    },
    numeric: true,
    wide: true,
  },
  {
    key: "withholding",
    get label() {
      return t("common.withholding");
    },
    numeric: true,
    wide: true,
  },
  {
    key: "total",
    get label() {
      return t("common.total");
    },
    numeric: true,
  },
];
const { wideOnly } = table;

/** Investment goods show the period's amortization where invoices show the withholding. */
const ASSET_COLUMNS = COLUMNS.map((c) =>
  c.key === "withholding"
    ? {
        key: "amortization" as const,
        get label() {
          return t("purchases.purchasesList.assetColumns.period");
        },
        numeric: true,
        wide: true,
      }
    : c,
);

const byText = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });

const COMPARE: Record<SortKey, (a: Row, b: Row) => number> = {
  number: (a, b) => byText(a.doc.number, b.doc.number),
  date: (a, b) => a.doc.bookedOn.localeCompare(b.doc.bookedOn) || a.doc.issuedOn.localeCompare(b.doc.issuedOn),
  supplier: (a, b) => byText(a.supplier.name, b.supplier.name),
  status: (a, b) => byText(PURCHASE_STATUS[a.status].label, PURCHASE_STATUS[b.status].label),
  base: (a, b) => a.base - b.base,
  vat: (a, b) => a.vat - b.vat,
  withholding: (a, b) => a.withholding - b.withholding,
  amortization: (a, b) => a.amortization - b.amortization,
  total: (a, b) => a.total - b.total,
};

const DEFAULT_SORT: Sort = { key: "date", dir: "desc" };

function sortRows(rows: Row[], sort: Sort): Row[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * COMPARE[sort.key](a, b));
}

/** Clicking the active column flips it; a new column starts with the most useful direction. */
function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: key === "supplier" || key === "status" ? "asc" : "desc" };
}

const newPathFor = (doc: PurchaseInvoice) => (doc.asset ? NEW_ASSET_PATH : NEW_PURCHASE_PATH);

/** "Vence el 02 oct 2026 · contabilizada el 06 oct 2026" */
function dateHint(doc: PurchaseInvoice): string | null {
  const parts = [
    doc.bookedOn !== doc.issuedOn && t("purchases.purchasesList.parts.dateInvoice", { date: formatDate(doc.issuedOn) }),
    doc.dueOn && t("purchases.purchasesList.parts.dueDate", { date: formatDate(doc.dueOn) }),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

function PurchasesTable({
  kind,
  rows,
  sort,
  onSort,
  onFilterSupplier,
  selection,
}: {
  kind: PurchaseListKind;
  rows: Row[];
  sort: Sort;
  onSort: (sort: Sort) => void;
  onFilterSupplier: (supplierId: string) => void;
  selection: Selection;
}) {
  const { t } = useTranslation();
  // Tighter than the default so ten columns fit on a laptop screen
  const th = cn(table.th, "px-2");
  const td = cn(table.td, "px-2");
  return (
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full border-collapse @5xl:min-w-[1020px]">
        <thead>
          <tr className={table.headRow}>
            <SelectAllHeader selection={selection} />
            {(kind === "asset" ? ASSET_COLUMNS : COLUMNS).map((c) => (
              <SortHeader
                key={c.key}
                label={c.label}
                numeric={c.numeric}
                dir={sort.key === c.key ? sort.dir : null}
                onClick={() => onSort(nextSort(sort, c.key))}
                className={cn(th, c.wide && wideOnly)}
              />
            ))}
            <th scope="col" className={cn(th, wideOnly, "text-right")}>
              {t("purchases.purchasesList.purchasesTable.message")}
            </th>
            <th scope="col" className={cn(th, "text-center")}>
              {t("common.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const hint = dateHint(r.doc);
            return (
              <tr
                key={r.doc.id}
                className={cn(
                  table.row,
                  "animate-row-in",
                  selection.has(r.doc.id) ? "bg-primary-soft" : r.status === "overdue" && "bg-destructive-soft/40",
                )}
                style={{ "--i": i } as CSSProperties}
              >
                <SelectCell selection={selection} id={r.doc.id} label={`${r.doc.number} · ${r.supplier.name}`} />
                <td className={cn(td, "whitespace-nowrap tabular-nums")}>
                  <PurchaseLink doc={r.doc} className="text-foreground no-underline hover:text-primary">
                    {r.doc.number}
                  </PurchaseLink>
                  <TagChips tags={r.doc.tags} className="mt-1 max-w-48" />
                  {r.doc.asset && (
                    <span
                      className="block max-w-36 truncate font-sans text-xs text-muted-foreground"
                      title={assetCategoryLabel(r.doc.asset.category)}
                    >
                      {assetCategoryLabel(r.doc.asset.category)}
                    </span>
                  )}
                </td>
                <td className={cn(td, "whitespace-nowrap text-muted-foreground")}>
                  {hint ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span tabIndex={0} className="cursor-default underline decoration-dotted underline-offset-4">
                          {formatDate(r.doc.bookedOn)}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>{hint}</TooltipContent>
                    </Tooltip>
                  ) : (
                    formatDate(r.doc.bookedOn)
                  )}
                </td>
                <td className={td}>
                  <div className="group relative flex items-center">
                    <div className="flex min-w-0 flex-col">
                      <span className="max-w-36 truncate font-medium whitespace-nowrap" title={r.supplier.name}>
                        {r.supplier.name}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">{r.supplier.taxId}</span>
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={t("purchases.purchasesList.purchasesTable.viewInvoices", {
                            name: r.supplier.name,
                          })}
                          onClick={() => onFilterSupplier(r.supplier.id)}
                          className="absolute -right-1.5 size-7 bg-card px-0 opacity-0 shadow-sm group-hover:opacity-100 focus-visible:opacity-100"
                        >
                          <Filter className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("purchases.purchasesList.purchasesTable.supplier")}</TooltipContent>
                    </Tooltip>
                  </div>
                </td>
                <td className={td}>
                  <StatusBadge row={r} />
                </td>
                <td className={cn(td, wideOnly, "text-right")}>
                  <span className="amount">{formatEUR(r.base)}</span>
                </td>
                <td className={cn(td, wideOnly, "text-right amount text-muted-foreground")}>{formatEUR(r.vat)}</td>
                {kind === "asset" ? (
                  <td className={cn(td, wideOnly, "text-right amount text-muted-foreground")}>
                    {r.amortization ? formatEUR(r.amortization) : "—"}
                  </td>
                ) : (
                  <td className={cn(td, wideOnly, "text-right amount text-muted-foreground")}>
                    {r.withholding ? formatEUR(cents(-r.withholding)) : "—"}
                  </td>
                )}
                <td className={cn(td, "text-right amount font-semibold")}>{formatEUR(r.total)}</td>
                <td className={cn(td, wideOnly, "text-right")}>
                  <Imputation row={r} />
                </td>
                <td className={cn(td, "px-1.5 first:pl-1.5 last:pr-1.5")}>
                  <QuickActions row={r} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-border bg-muted font-semibold">
            <td colSpan={5} className={cn(td, "text-sm text-muted-foreground")}>
              {rows.length}{" "}
              {kind === "asset"
                ? rows.length === 1
                  ? "bien"
                  : "bienes"
                : rows.length === 1
                  ? t("purchases.purchasesList.purchasesTable.invoice")
                  : t("purchases.purchasesList.purchasesTable.invoices")}
            </td>
            <td className={cn(td, wideOnly, "text-right amount")}>
              <AnimatedAmount value={sum(rows, "base")} />
            </td>
            <td className={cn(td, wideOnly, "text-right amount")}>
              <AnimatedAmount value={sum(rows, "vat")} />
            </td>
            <td className={cn(td, wideOnly, "text-right amount")}>
              <AnimatedAmount value={kind === "asset" ? sum(rows, "amortization") : cents(-sum(rows, "withholding"))} />
            </td>
            <td className={cn(td, "text-right amount")}>
              <AnimatedAmount value={sum(rows, "total")} />
            </td>
            <td className={cn(td, wideOnly, "text-right")}>
              <ImputableAmounts
                base={kind === "asset" ? null : sum(rows, "deductibleBase")}
                vat={sum(rows, "deductibleVat")}
              />
            </td>
            <td className={td} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** The status of a row; clicking it opens the payments, as the dollar does. */
function StatusBadge({ row }: { row: Row }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const status = PURCHASE_STATUS[row.status];
  return (
    <>
      <button
        type="button"
        aria-label={`${status.label}: ${t("purchases.purchasesList.primary.payments")}`}
        onClick={() => setOpen(true)}
        className="cursor-pointer rounded-md border-0 bg-transparent p-0 transition-opacity hover:opacity-75"
      >
        <Badge tone={status.tone}>{status.label}</Badge>
      </button>
      {open && <PurchasePaymentsDialog doc={row.doc} onOpenChange={setOpen} />}
    </>
  );
}

/** What share of the invoice counts for taxes, and the deductible amounts it leaves. */
function Imputation({ row }: { row: Row }) {
  const { t } = useTranslation();
  const { imputation, vatImputation } = row.doc;
  const partial = imputation !== 100 || (vatImputation !== null && vatImputation !== 100);
  return (
    <>
      <span className={cn("block text-sm font-medium whitespace-nowrap", partial && "text-warning")}>
        {imputation} %
        {vatImputation !== null &&
          vatImputation !== imputation &&
          t("purchases.purchasesList.imputation.vat", { vatImputation })}
      </span>
      {/* Investment goods deduct their base through the amortization, not here */}
      <ImputableAmounts base={row.doc.asset ? null : row.deductibleBase} vat={row.deductibleVat} />
    </>
  );
}

function ImputableAmounts({ base, vat }: { base: Cents | null; vat: Cents }) {
  const { t } = useTranslation();
  return (
    <span className="block text-xs leading-tight font-normal whitespace-nowrap text-muted-foreground">
      {base !== null && (
        <span className="block amount">
          {t("purchases.purchasesList.imputableAmounts.message", { eUR: formatEUR(base) })}
        </span>
      )}
      <span className="block amount">{t("purchases.purchasesList.imputableAmounts.vat", { eUR: formatEUR(vat) })}</span>
    </span>
  );
}

function PurchasesList({ rows }: { rows: Row[] }) {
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
            to={purchasePath(r.doc)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-3 text-foreground no-underline transition-opacity duration-150 active:opacity-60"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium">{r.supplier.name}</span>
              <span className="truncate text-sm text-muted-foreground">
                {r.doc.number} · {formatShortDate(r.doc.bookedOn)}
              </span>
              <TagChips tags={r.doc.tags} className="mt-0.5" />
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="amount text-base">{formatEUR(r.total)}</span>
              <Badge tone={PURCHASE_STATUS[r.status].tone}>{PURCHASE_STATUS[r.status].label}</Badge>
            </div>
          </Link>
          <RowActions row={r} />
        </li>
      ))}
      <li className="flex justify-between py-3 text-sm text-muted-foreground">
        <span>
          {rows.length}{" "}
          {rows.length === 1 ? t("purchases.purchasesList.invoice") : t("purchases.purchasesList.invoicesText")}
        </span>
        <span>
          {t("purchases.purchasesList.total")}{" "}
          <AnimatedAmount value={sum(rows, "total")} className="amount font-semibold text-foreground" />
        </span>
      </li>
    </ul>
  );
}

/** Every operation available on a received invoice, grouped so the menu can split them with separators. */
function usePurchaseActions(row: Row) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const lockedQuarterOf = useLockedQuarter();
  const { doc } = row;
  const attachments = doc.attachments ?? [];
  const viewable = attachments.find(canOpenAttachment);

  const [dialog, setDialog] = useState<"documents" | "payments" | null>(null);
  const attach: Action = {
    label:
      attachments.length > 0
        ? t("purchases.purchasesList.attach.documentsAttachments", { length: attachments.length })
        : t("purchases.purchasesList.attach.attachDocuments"),
    icon: Paperclip,
    run: () => setDialog("documents"),
  };
  const close = (open: boolean) => !open && setDialog(null);
  const dialogs =
    dialog === "documents" ? (
      <AttachmentsDialog
        title={t("purchases.purchasesList.dialogs.documentsInvoice", { number: doc.number })}
        attachments={attachments}
        examples={t("purchases.purchasesList.dialogs.examples")}
        onChange={(next) => purchasesStore.update(doc.id, { attachments: next })}
        onOpenChange={close}
      />
    ) : dialog === "payments" ? (
      <PurchasePaymentsDialog doc={doc} onOpenChange={close} />
    ) : null;

  const view: Action = {
    label: viewable
      ? t("purchases.purchasesList.view.viewReceipt")
      : attachments.length > 0
        ? t("purchases.purchasesList.view.receiptSession")
        : t("purchases.purchasesList.view.withoutReceiptAttachment"),
    icon: ExternalLink,
    run: viewable ? () => window.open(attachmentUrl(viewable), "_blank", "noopener") : undefined,
  };

  // As with issued invoices, the dollar opens the payments: nothing is booked without confirming it
  const primary: Action = {
    label: t("purchases.purchasesList.primary.payments"),
    icon: CircleDollarSign,
    run: () => setDialog("payments"),
  };

  const locked = lockedQuarterOf(doc.bookedOn) !== null;
  // A credit note names the invoice it corrects, so the invoice stays while it does
  const blocker = locked
    ? t("purchases.purchasesList.blocker.quarterClosed")
    : purchasesStore.all().some((d) => d.rectifiesId === doc.id)
      ? t("purchases.purchasesList.blocker.message")
      : null;
  const groups: Action[][] = [
    [
      {
        label: locked
          ? t("purchases.purchasesList.groups.viewInvoice")
          : t("purchases.purchasesList.groups.editInvoice"),
        icon: Pencil,
        run: () => navigate(purchasePath(doc)),
      },
      {
        label: t("purchases.purchasesList.groups.create"),
        icon: Copy,
        run: () => navigate(`${newPathFor(doc)}?desde=${doc.id}`),
      },
    ],
    [primary, attach, view],
    [
      {
        label: t("purchases.purchasesList.groups.recordInvoice"),
        icon: FileX2,
        run: () => navigate(`${newPathFor(doc)}?desde=${doc.id}&abono=1`),
      },
    ],
    [
      {
        label:
          t("purchases.purchasesList.groups.deleteInvoice", { number: doc.number }) + (blocker ? ` (${blocker})` : ""),
        icon: Trash2,
        danger: true,
        run: blocker
          ? undefined
          : () => {
              if (
                window.confirm(
                  t("purchases.purchasesList.groups.deleteInvoice2", { number: doc.number, name: row.supplier.name }),
                )
              )
                purchasesStore.remove(doc.id);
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
    label: t("purchases.purchasesList.purchaseActions.invoice", { number: doc.number }),
  };
}

/** Desktop: the usual operations one click away, the rest behind the ellipsis. */
function QuickActions({ row }: { row: Row }) {
  const { t } = useTranslation();
  const { attach, primary, groups, dialogs, attachments, label } = usePurchaseActions(row);
  return (
    <div className="flex items-center justify-center gap-0.5">
      {dialogs}
      <IconAction action={attach} badge={attachments} />
      <IconAction action={primary} />
      <ActionsMenu
        groups={groups}
        trigger={<MoreActionsTrigger label={t("purchases.purchasesList.quickActions.label", { label })} tooltip />}
      />
    </div>
  );
}

/** Mobile: the everyday actions first, everything else one tap further. */
function RowActions({ row }: { row: Row }) {
  const { t } = useTranslation();
  const { groups, essentials, dialogs, label } = usePurchaseActions(row);
  return (
    <>
      {dialogs}
      <ActionsMenu
        groups={groups}
        essentials={essentials}
        trigger={<MoreActionsTrigger label={t("purchases.purchasesList.rowActions.label", { label })} />}
      />
    </>
  );
}

/** What can be done with the marked invoices at once (desktop). */
function PurchasesBulkActions({
  kind,
  rows,
  exportName,
  onDone,
}: {
  kind: PurchaseListKind;
  rows: Row[];
  exportName: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<"tags" | "pay" | null>(null);
  const pending = rows.filter((r) => r.outstanding > 0);
  const close = (open: boolean) => !open && setDialog(null);
  return (
    <>
      <ToolbarButton
        icon={Download}
        text={t("sales.selection.actions.csv")}
        label={t("sales.selection.actions.csvLabel")}
        onClick={() => exportCsv(rows, exportName, kind)}
      />
      <ToolbarButton
        icon={Tag}
        text={t("sales.selection.actions.tags")}
        label={t("sales.selection.actions.tagsLabel")}
        onClick={() => setDialog("tags")}
      />
      <ToolbarButton
        icon={CircleDollarSign}
        text={t("purchases.selection.pay")}
        label={pending.length > 0 ? t("purchases.selection.pay") : t("sales.selection.actions.nothingPending")}
        disabled={pending.length === 0}
        onClick={() => setDialog("pay")}
      />
      {dialog === "tags" && (
        <BulkTagsDialog
          onSave={(tags) => {
            for (const { doc } of rows) purchasesStore.update(doc.id, { tags: withTags(doc.tags, tags) });
            onDone();
          }}
          onOpenChange={close}
        />
      )}
      {dialog === "pay" && (
        <BulkPaymentDialog
          title={t("purchases.selection.pay")}
          description={t("purchases.selection.payDescription", { count: pending.length })}
          dateLabel={t("sales.selection.payment.paidOn")}
          items={pending.map((r) => ({
            id: r.doc.id,
            label: r.doc.number,
            party: r.supplier.name,
            date: r.doc.issuedOn,
            amount: r.outstanding,
          }))}
          onConfirm={(settlements) => {
            for (const { doc, outstanding: amount } of pending) {
              const settlement = settlements[doc.id];
              if (!settlement) continue;
              purchasesStore.update(doc.id, { payments: [...doc.payments, { id: newId(), amount, ...settlement }] });
            }
            onDone();
          }}
          onOpenChange={close}
        />
      )}
    </>
  );
}

function exportCsv(rows: Row[], name: string, kind: PurchaseListKind) {
  const asset = kind === "asset";
  downloadCsv(
    [
      t("purchases.purchasesList.exportCsv.number"),
      t("purchases.purchasesList.exportCsv.dateInvoice"),
      t("purchases.purchasesList.exportCsv.date"),
      t("navigation.labels.supplier"),
      t("common.taxId"),
      asset ? t("purchases.purchasesList.exportCsv.type") : t("purchases.purchasesList.exportCsv.typeExpense"),
      t("common.status"),
      t("common.taxableBase"),
      t("common.vat"),
      t("common.withholding"),
      t("common.total"),
      t("common.pending"),
      t("purchases.purchasesList.exportCsv.message"),
      asset ? t("purchases.purchasesList.exportCsv.period") : t("purchases.purchasesList.exportCsv.baseDeductible"),
      t("common.deductibleVat"),
    ],
    rows.map((r) => [
      r.doc.number,
      r.doc.issuedOn,
      r.doc.bookedOn,
      r.supplier.name,
      r.supplier.taxId,
      r.doc.asset ? assetCategoryLabel(r.doc.asset.category) : expenseTypeLabel(r.doc.expenseType as ExpenseType),
      PURCHASE_STATUS[r.status].label,
      r.base,
      r.vat,
      r.withholding,
      r.total,
      r.outstanding,
      String(r.doc.imputation),
      asset ? r.amortization : r.deductibleBase,
      r.deductibleVat,
    ]),
    name,
  );
}
