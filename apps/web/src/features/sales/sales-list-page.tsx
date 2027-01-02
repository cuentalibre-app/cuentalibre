import { stockShortageMessage } from "@/features/catalog/catalog-store";
import { checkIssuance, registrationProblem } from "./issuance";
import { IssueConfirmDialog, type IssueSummary } from "./issue-confirm-dialog";
import { dateLabels } from "@/i18n/dates";
import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import i18n from "i18next";
import { Link, useNavigate } from "react-router";
import {
  ExternalLink,
  ChevronDown,
  CircleDollarSign,
  CircleDot,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  FileDown,
  FileX2,
  Mail,
  Paperclip,
  Pencil,
  Plus,
  ReceiptText,
  Settings,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { RecordStatus } from "./verifactu";
import {
  verifactuNeedsAttention,
  claimBalance,
  cents,
  periodKey,
  periodMonths,
  sumBy,
  toIsoDate,
  type Cents,
  type Period,
} from "@cuentalibre/core";
import { countsAsInvoice, type Contact, type SalesDocument, type SalesKind } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { Input, SearchField } from "@cuentalibre/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@cuentalibre/ui/components/select";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { useLockedQuarter } from "@/features/closing/closing-store";
import {
  DELIVERY_NOTE_SETTINGS_PATH,
  DRAFT_SETTINGS_PATH,
  INVOICE_SETTINGS_PATH,
  missingIssuerData,
  PREFERENCES_PATH,
  QUOTE_SETTINGS_PATH,
} from "@/features/settings/settings-model";
import { SettingsLink } from "@/features/settings/settings-parts";
import { settingsStore } from "@/features/settings/settings-store";
import { TagChips } from "@/features/settings/tag-chip";
import { AnimatedAmount } from "@/components/animated-amount";
import { HelpTip, Page, PageHeader, Toolbar } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { formatDate, formatPercent, formatShortDate, parseEuros, periodCode } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import {
  INCOME_TYPE_GROUPS,
  KINDS,
  STATUS,
  clientOf,
  displayStatus,
  currentClaim,
  rectifyingInvoicesOf,
  documentTotals,
  defaultSeries,
  deleteBlocker,
  isFullyRectified,
  laterInvoice,
  originalToRectify,
  seriesOf,
  seriesRefOf,
  nextNumber,
  outstandingOf,
  periodKeyOf,
  settlingPayment,
  withPayments,
  type StatusKey,
} from "./sales-model";
import { canSendEmail } from "@/data/email";
import { SalesDocumentLink } from "./document-detail";
import { GroupedSelect } from "./form-fields";
import { PaymentDialog, SendDialog, sendWithMailClient, TagsDialog } from "./document-dialogs";
import { IssuerDialog } from "./issuer-dialog";
import { AttachmentsDialog } from "@/features/purchases/form-parts";
import { userStore } from "@/features/settings/user-store";
import {
  ActionsMenu,
  EmptyState,
  FiltersButton,
  ToolbarButton,
  ToolbarTip,
  FiltersSheet,
  IconAction,
  MoreActionsTrigger,
  SortHeader,
  downloadCsv,
  useIsDesktop,
  type Action,
} from "./list-parts";
import { salesStore, useSalesDocuments } from "./sales-store";
import { contactsStore } from "@/features/contacts/contacts-store";
import { clientFailsVies } from "@/features/contacts/vies";
import { invoiceSettingsStore } from "./invoice-settings";
import {
  BulkPaymentDialog,
  BulkSendDialog,
  BulkTagsDialog,
  SelectAllHeader,
  SelectCell,
  SelectionBar,
  useSelection,
  withTags,
  type Selection,
} from "./selection";

const ALL = "all";
/** Status filter for the quotes and delivery notes not invoiced or rejected yet. */
const OPEN = "open";

interface Row {
  doc: SalesDocument;
  client: { name: string; taxId: string };
  status: StatusKey;
  base: Cents;
  vat: Cents;
  withholding: Cents;
  total: Cents;
  /** What is still to be collected of an invoice. */
  outstanding: Cents;
}

const MONTH_NAME = new Intl.DateTimeFormat("es-ES", { month: "long" });

/** Filters behind the "Filtros" button; search and status stay in the toolbar. */
interface Filters {
  /** A client as the documents show it, by `clientKey`. */
  client: string;
  incomeType: string;
  /** Zero-based month within the period, or ALL. */
  month: string;
  tag: string;
  totalFrom: string;
  totalTo: string;
}

const NO_FILTERS: Filters = { client: ALL, incomeType: ALL, month: ALL, tag: ALL, totalFrom: "", totalTo: "" };

/** Contacts with the same name and tax ID are one client to filter by. */
const clientKey = (r: Row) => `${r.client.name}\u0000${r.client.taxId}`;

function matches(r: Row, f: Filters): boolean {
  const from = parseEuros(f.totalFrom);
  const to = parseEuros(f.totalTo);
  return (
    (f.client === ALL || clientKey(r) === f.client) &&
    (f.incomeType === ALL || r.doc.incomeType === f.incomeType) &&
    (f.month === ALL || Number(r.doc.issuedOn.slice(5, 7)) - 1 === Number(f.month)) &&
    (f.tag === ALL || (r.doc.tags ?? []).includes(f.tag)) &&
    (from === null || r.total >= from) &&
    (to === null || r.total <= to)
  );
}

/** Statuses a quote or delivery note is still pending in. */
const OPEN_STATUSES: StatusKey[] = ["created", "sent", "accepted"];
const isOpen = (status: StatusKey) => OPEN_STATUSES.includes(status);

function inPeriod(isoDate: string, period: Period): boolean {
  const [year, month] = isoDate.split("-").map(Number);
  return year === period.year && periodMonths(period).includes(month! - 1);
}

function sum(rows: Row[], key: "base" | "vat" | "withholding" | "total" | "outstanding") {
  // Voided invoices are listed, but add up nowhere
  return sumBy(rows, (r) => (r.status === "voided" ? cents(0) : r[key]));
}

const SETTINGS_PATHS: Record<SalesKind, string> = {
  invoice: INVOICE_SETTINGS_PATH,
  draft: DRAFT_SETTINGS_PATH,
  quote: QUOTE_SETTINGS_PATH,
  deliveryNote: DELIVERY_NOTE_SETTINGS_PATH,
};

export function SalesListPage({ kind }: { kind: SalesKind }) {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const config = KINDS[kind];
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const [query, setQuery] = useState("");
  // Quotes and delivery notes open with the filters chosen in "Filtros de listados"
  const defaults = kind === "quote" || kind === "deliveryNote" ? userStore.get().lists[kind] : null;
  const [status, setStatus] = useState<string>(defaults?.status === "open" ? OPEN : ALL);
  const [attention, setAttention] = useState(false);
  const [thisMonth, setThisMonth] = useState(defaults?.date === "month");
  const [filters, setFilters] = useState(NO_FILTERS);
  const desktop = useIsDesktop();
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState(DEFAULT_SORT);
  const documents = useSalesDocuments();

  // The month filter replaces the period until another period is picked
  const monthPrefix = toIsoDate(today).slice(0, 7);
  const periodRows = useMemo(
    () =>
      documents
        .filter(
          (d) => d.kind === kind && (thisMonth ? d.issuedOn.startsWith(monthPrefix) : inPeriod(d.issuedOn, period)),
        )
        .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn) || (b.number ?? "").localeCompare(a.number ?? ""))
        .map((doc): Row => ({
          doc,
          client: clientOf(doc),
          status: displayStatus(doc, today),
          ...documentTotals(doc),
          outstanding: countsAsInvoice(doc) ? outstandingOf(doc) : cents(0),
        })),
    [documents, kind, period, today, thisMonth, monthPrefix],
  );

  const [now, setNow] = useState(Date.now);
  const hasPending = periodRows.some((r) => r.doc.verifactu?.status === "pending");
  useEffect(() => {
    if (!hasPending) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [hasPending]);
  const issues = useMemo(
    () => periodRows.filter(({ doc }) => doc.verifactu && verifactuNeedsAttention(doc.verifactu, now)),
    [periodRows, now],
  );
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = (attention ? issues : periodRows).filter(
      (r) =>
        (status === ALL || r.status === status || (status === OPEN && isOpen(r.status))) &&
        matches(r, filters) &&
        (!q || [r.doc.number ?? "", r.client.name, r.client.taxId].some((v) => v.toLowerCase().includes(q))),
    );
    return sortRows(matching, sort);
  }, [periodRows, issues, attention, query, status, filters, sort]);

  // A new period, search or filter starts with nothing marked
  const selection = useSelection(
    rows.map((r) => r.doc.id),
    JSON.stringify([kind, periodKey(period), thisMonth, attention, query, status, filters]),
  );
  const selectedRows = rows.filter((r) => selection.has(r.doc.id));

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const extraFilters = (Object.keys(NO_FILTERS) as (keyof Filters)[]).filter(
    (k) => filters[k] !== NO_FILTERS[k],
  ).length;
  const filtered = attention || query.trim() !== "" || status !== ALL || thisMonth || extraFilters > 0;
  const tags = [...new Set(documents.filter((d) => d.kind === kind).flatMap((d) => d.tags ?? []))].sort();
  const periodClients = [...new Map(periodRows.map((r) => [clientKey(r), r.client.name]))].sort(([, a], [, b]) =>
    a.localeCompare(b, "es"),
  );
  const exportName = `${config.title} ${periodCode(period)}`.toLowerCase().replaceAll(" ", "-");
  const [exporting, setExporting] = useState(false);
  const downloadCsvFile = () => exportCsv(rows, exportName);
  const downloadPdfs = async () => {
    setExporting(true);
    try {
      const { downloadPdfZip } = await import("./sales-pdf");
      downloadPdfZip(
        rows.map((r) => r.doc),
        exportName,
      );
    } finally {
      setExporting(false);
    }
  };
  const canExport = rows.length > 0;
  // On phones the status sits in the filter panel, so the toolbar fits on one line
  const statusFilter = config.statuses.length > 0 && (
    <Select value={status} onValueChange={setStatus}>
      <SelectTrigger aria-label={t("sales.salesList.statusFilter.status")} className="min-w-44">
        <span className="flex-1 text-left">
          <SelectValue />
        </span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t("sales.salesList.statusFilter.message")}</SelectItem>
        {defaults && <SelectItem value={OPEN}>{t("sales.salesList.statusFilter.pending")}</SelectItem>}
        {config.statuses.map((s) => (
          <SelectItem key={s} value={s}>
            {STATUS[s].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          title={config.title}
          inline={<HelpTip side="bottom">{config.help}</HelpTip>}
          actions={
            <>
              <SettingsLink
                to={SETTINGS_PATHS[kind]}
                from={config.title.toLowerCase()}
                aria-label={t("sales.salesList.salesListPage.configure", { lowerCase: config.title.toLowerCase() })}
                title={t("sales.salesList.salesListPage.configure", { lowerCase: config.title.toLowerCase() })}
                // Off on phones, where it crowded the new-document button; the menu still reaches it
                className={cn(buttonVariants({ variant: "secondary", size: "icon" }), "max-lg:hidden")}
              >
                <Settings strokeWidth={1.8} aria-hidden="true" />
              </SettingsLink>
              <Link to={config.newPath} className={cn(buttonVariants(), "max-lg:size-10 max-lg:px-0")}>
                <Plus strokeWidth={2} aria-hidden="true" />
                <span className="max-lg:sr-only">{config.newLabel}</span>
              </Link>
            </>
          }
        />

        {kind === "invoice" && <InvoiceSummary rows={periodRows} />}

        <section
          aria-label={t("sales.salesList.salesListPage.list", { lowerCase: config.title.toLowerCase() })}
          className="flex animate-rise-in flex-col lg:overflow-hidden lg:surface"
          style={{ "--i": 1 } as CSSProperties}
        >
          {desktop && selectedRows.length > 0 ? (
            <SelectionBar
              label={t(kind === "invoice" ? "sales.selection.countFeminine" : "sales.selection.countMasculine", {
                count: selectedRows.length,
              })}
              onClear={selection.clear}
            >
              <SalesBulkActions kind={kind} rows={selectedRows} exportName={exportName} onDone={selection.clear} />
            </SelectionBar>
          ) : (
            <Toolbar>
              <SearchField
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  desktop ? t("sales.salesList.salesListPage.numberClientTaxIdPlaceholder") : t("common.search")
                }
                aria-label={t("common.search")}
              />
              {statusFilter && <div className="max-lg:hidden">{statusFilter}</div>}
              <PeriodSelect
                compact
                value={period}
                onChange={(p) => {
                  setPeriod(p);
                  setAttention(false);
                  setThisMonth(false);
                  // The month belongs to the old period
                  set("month", ALL);
                }}
                years={availableYears}
                today={today}
              />
              {thisMonth && (
                <Button
                  variant="secondary"
                  onClick={() => setThisMonth(false)}
                  aria-label={t("sales.salesList.salesListPage.removeFilterMonth")}
                >
                  {t("sales.salesList.salesListPage.action", { format: MONTH_NAME.format(today) })}
                  <X aria-hidden="true" />
                </Button>
              )}
              {defaults && (
                <ToolbarTip label={t("sales.salesList.salesListPage.filtersDefault")}>
                  <SettingsLink
                    to={PREFERENCES_PATH}
                    from={config.title.toLowerCase()}
                    aria-label={t("sales.salesList.salesListPage.filtersDefault")}
                    className={buttonVariants({ variant: "secondary", size: "icon" })}
                  >
                    <SlidersHorizontal strokeWidth={1.8} aria-hidden="true" />
                  </SettingsLink>
                </ToolbarTip>
              )}
              <FiltersButton
                open={showFilters}
                controls="sales-filters"
                count={extraFilters}
                phoneCount={extraFilters + (statusFilter && status !== ALL ? 1 : 0)}
                onToggle={() => setShowFilters((s) => !s)}
              />
              <ToolbarButton
                icon={Download}
                text={t("sales.salesList.salesListPage.text")}
                label={t("sales.salesList.salesListPage.download")}
                className="max-lg:hidden lg:ml-auto"
                disabled={!canExport}
                onClick={downloadCsvFile}
              />
              <ToolbarButton
                icon={FileArchive}
                text={t("sales.salesList.salesListPage.text2")}
                label={t("sales.salesList.salesListPage.download2")}
                className="max-lg:hidden"
                disabled={!canExport || exporting}
                onClick={downloadPdfs}
              />
            </Toolbar>
          )}

          <FiltersSheet open={showFilters} onOpenChange={setShowFilters} results={rows.length}>
            <FiltersPanel
              lead={
                statusFilter && (
                  <div className="flex min-w-0 flex-col gap-1 lg:hidden">
                    <span className="field-label">{t("common.status")}</span>
                    {statusFilter}
                  </div>
                )
              }
              filters={filters}
              // Within the current month only that month can be picked
              months={thisMonth ? [today.getMonth()] : periodMonths(period)}
              clients={periodClients}
              tags={tags}
              incomeTypes={kind === "invoice" || kind === "draft"}
              onChange={set}
              onClear={() => {
                setFilters(NO_FILTERS);
                // On phones the status is one of the panel's filters, so it goes too
                if (!desktop) setStatus(ALL);
              }}
            />
          </FiltersSheet>

          {(issues.length > 0 || attention) && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-lg bg-warning-soft px-4 py-2 text-sm text-warning lg:rounded-none"
            >
              <span className="font-medium">{t("verifactu.attention", { count: issues.length })}</span>
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={attention}
                onClick={() => {
                  setAttention(!attention);
                  setQuery("");
                  setStatus(ALL);
                  setFilters(NO_FILTERS);
                }}
              >
                {attention ? t("verifactu.all") : t("verifactu.filter")}
              </Button>
            </div>
          )}
          {rows.length === 0 ? (
            <EmptyState
              message={filtered ? t("sales.salesList.salesListPage.message") : config.empty}
              hint={
                filtered ? t("sales.salesList.salesListPage.hint") : t("sales.salesList.salesListPage.changePeriodHint")
              }
              action={
                !filtered && (
                  <Link to={config.newPath} className={cn(buttonVariants({ variant: "secondary" }), "mt-3")}>
                    <Plus strokeWidth={2} aria-hidden="true" />
                    {config.newLabel}
                  </Link>
                )
              }
            />
          ) : (
            <>
              {/* Keyed by period so the rows replay their entrance when it changes, like the dashboard */}
              <DocumentsTable
                key={`table-${periodKey(period)}`}
                rows={rows}
                sort={sort}
                onSort={setSort}
                selection={selection}
              />
              <DocumentsList key={`list-${periodKey(period)}`} rows={rows} />
            </>
          )}
        </section>
      </Page>
    </TooltipProvider>
  );
}

function FiltersPanel({
  lead,
  filters,
  months,
  clients,
  tags,
  incomeTypes,
  onChange,
  onClear,
}: {
  /** Phones: the filters the toolbar has no room for, before the rest. */
  lead?: ReactNode;
  filters: Filters;
  months: number[];
  /** Clients of the period's documents, as [key, name]. */
  clients: [string, string][];
  tags: string[];
  /** Whether the documents carry an income type to filter by. */
  incomeTypes: boolean;
  onChange: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const label = "field-label";
  const all = (text: string) => ({ value: ALL, label: text });
  return (
    <div
      id="sales-filters"
      className={cn(
        "grid gap-3 sm:grid-cols-2 lg:animate-fade-in lg:items-end lg:border-y lg:border-border lg:bg-muted/50 lg:px-4 lg:py-3 lg:[&_:is(input,button)]:text-base",
        incomeTypes ? "lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]" : "lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]",
      )}
    >
      {lead}
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("navigation.labels.client")}</span>
        <GroupedSelect
          id="filter-client"
          value={filters.client}
          onChange={(v) => onChange("client", v)}
          groups={[{ options: [all(t("common.all")), ...clients.map(([key, name]) => ({ value: key, label: name }))] }]}
        />
      </label>
      {incomeTypes && (
        <label className="flex min-w-0 flex-col gap-1">
          <span className={label}>{t("sales.salesList.filtersPanel.typeIncome")}</span>
          <GroupedSelect
            id="filter-income-type"
            value={filters.incomeType}
            onChange={(v) => onChange("incomeType", v)}
            groups={[{ options: [all(t("common.all"))] }, ...INCOME_TYPE_GROUPS]}
          />
        </label>
      )}
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("sales.salesList.filtersPanel.month")}</span>
        <GroupedSelect
          id="filter-month"
          value={filters.month}
          onChange={(v) => onChange("month", v)}
          groups={[
            {
              options: [
                all(t("common.wholePeriod")),
                ...months.map((m) => ({ value: String(m), label: dateLabels.month(m) })),
              ],
            },
          ]}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={label}>{t("sales.salesList.filtersPanel.tag")}</span>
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
        <legend className={cn(label, "mb-1 p-0")}>{t("sales.salesList.filtersPanel.total")}</legend>
        <div className="flex items-center gap-1.5">
          <Input
            inputMode="decimal"
            placeholder={t("sales.salesList.filtersPanel.placeholder")}
            aria-label={t("sales.salesList.filtersPanel.total2")}
            value={filters.totalFrom}
            onChange={(e) => onChange("totalFrom", e.target.value)}
            aria-invalid={filters.totalFrom && parseEuros(filters.totalFrom) === null ? true : undefined}
            className="px-2.5 text-right amount"
          />
          <span className="text-muted-foreground">–</span>
          <Input
            inputMode="decimal"
            placeholder={t("sales.salesList.filtersPanel.placeholder2")}
            aria-label={t("sales.salesList.filtersPanel.total3")}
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

/**
 * Same figures as the dashboard for the same period: "Ingresos" is the taxable base (as in
 * Inicio) and the collection cards use totals with VAT (as in its "Estado de cobro").
 */
function InvoiceSummary({ rows }: { rows: Row[] }) {
  const { t } = useTranslation();
  const of = (statuses: StatusKey[]) => rows.filter((r) => statuses.includes(r.status));
  const invoices = (n: number) =>
    n === 1 ? t("sales.salesList.invoices.invoice") : t("sales.salesList.invoices.invoices", { n });
  const total = sum(rows, "total");
  const pending = sum(rows, "outstanding");
  const paid = cents(total - pending);
  const overdue = sum(of(["overdue"]), "outstanding");
  const stats: { label: string; value: Cents; detail: ReactNode }[] = [
    {
      label: t("sales.salesList.stats.income"),
      value: sum(rows, "base"),
      detail: t("sales.salesList.stats.withoutVatVat", { eUR: formatEUR(sum(rows, "vat")) }),
    },
    {
      label: t("sales.salesList.stats.totalLabel"),
      value: total,
      detail: t("sales.salesList.stats.totalDetail", {
        invoices: invoices(rows.filter((r) => r.status !== "voided").length),
      }),
    },
    {
      label: t("sales.salesList.stats.paidLabel"),
      value: paid,
      detail: `${invoices(of(["paid"]).length)} · ${formatPercent(total ? (paid / total) * 100 : 0)}`,
    },
    {
      label: t("sales.salesList.stats.pendingLabel"),
      value: pending,
      detail:
        overdue > 0 ? (
          <span className="text-destructive">
            {t("sales.salesList.stats.pendingDetail", { eUR: formatEUR(overdue) })}
          </span>
        ) : (
          t("sales.salesList.stats.pendingDetail2", { invoices: invoices(of(["pending", "partial"]).length) })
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

type SortKey = "number" | "date" | "client" | "status" | "base" | "vat" | "withholding" | "total";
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
    key: "client",
    get label() {
      return t("navigation.labels.client");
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
      return t("sales.salesList.baseLabel");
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

const byText = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });

const COMPARE: Record<SortKey, (a: Row, b: Row) => number> = {
  number: (a, b) => byText(a.doc.number ?? "", b.doc.number ?? ""),
  // Invoices of the same day in the order they were issued, whatever their series
  date: (a, b) =>
    a.doc.issuedOn.localeCompare(b.doc.issuedOn) ||
    issueOrder(a.doc).localeCompare(issueOrder(b.doc)) ||
    byText(a.doc.number ?? "", b.doc.number ?? ""),
  client: (a, b) => byText(a.client.name, b.client.name),
  status: (a, b) => byText(STATUS[a.status].label, STATUS[b.status].label),
  base: (a, b) => a.base - b.base,
  vat: (a, b) => a.vat - b.vat,
  withholding: (a, b) => a.withholding - b.withholding,
  total: (a, b) => a.total - b.total,
};

/** When a document was issued; one being issued now goes last, and other documents first. */
const issueOrder = (doc: SalesDocument) => (doc.kind === "invoice" ? (doc.issued?.issuedAt ?? "~") : "");

const DEFAULT_SORT: Sort = { key: "date", dir: "desc" };

function sortRows(rows: Row[], sort: Sort): Row[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * COMPARE[sort.key](a, b));
}

/** Clicking the active column flips it; a new column starts with the most useful direction. */
function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  const textual = key === "client" || key === "status" || key === "number";
  return { key, dir: textual && key !== "number" ? "asc" : "desc" };
}

function DocumentsTable({
  rows,
  sort,
  onSort,
  selection,
}: {
  rows: Row[];
  sort: Sort;
  onSort: (sort: Sort) => void;
  selection: Selection;
}) {
  const { t } = useTranslation();
  // Tighter than the default so nine columns fit on a laptop screen, and six beside the assistant
  const wideOnly = rows.some((r) => r.doc.verifactu) ? "@max-6xl:hidden" : table.wideOnly;
  const th = cn(table.th, "px-3 @max-5xl:px-2");
  const td = cn(table.td, "px-3 @max-5xl:px-2");
  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full border-collapse @5xl:min-w-[960px]">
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
                className={cn(
                  table.row,
                  "animate-row-in",
                  selection.has(r.doc.id) ? "bg-primary-soft" : r.status === "overdue" && "bg-destructive-soft/40",
                )}
                style={{ "--i": i } as CSSProperties}
              >
                <SelectCell
                  selection={selection}
                  id={r.doc.id}
                  label={`${r.doc.number ?? t("sales.salesList.label.withoutNumber")} · ${r.client.name}`}
                />
                <td className={cn(td, "whitespace-nowrap tabular-nums")}>
                  <SalesDocumentLink doc={r.doc} className="text-foreground no-underline hover:text-primary">
                    {r.doc.number ?? (
                      <span className="font-sans text-muted-foreground">
                        {t("sales.salesList.documentsTable.withoutNumber")}
                      </span>
                    )}
                  </SalesDocumentLink>
                  {r.doc.verifactu && <RecordStatus compact record={r.doc.verifactu} />}
                  <TagChips tags={r.doc.tags} className="mt-1 max-w-48" />
                </td>
                <td className={cn(td, "whitespace-nowrap text-muted-foreground")}>{formatDate(r.doc.issuedOn)}</td>
                <td className={td}>
                  <div className="flex flex-col">
                    <span className="font-medium whitespace-nowrap">{r.client.name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{r.client.taxId}</span>
                  </div>
                </td>
                <td className={td}>
                  <StatusBadge doc={r.doc} status={r.status} />
                </td>
                <td className={cn(td, wideOnly, "text-right amount")}>{formatEUR(r.base)}</td>
                <td className={cn(td, wideOnly, "text-right amount text-muted-foreground")}>{formatEUR(r.vat)}</td>
                <td className={cn(td, wideOnly, "text-right amount text-muted-foreground")}>
                  {r.withholding ? formatEUR(cents(-r.withholding)) : "—"}
                </td>
                <td className={cn(td, "text-right amount font-semibold")}>{formatEUR(r.total)}</td>
                <td className={cn(td, "px-1.5 first:pl-1.5 last:pr-1.5")}>
                  <QuickActions doc={r.doc} status={r.status} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border bg-muted font-semibold">
              <td colSpan={5} className={cn(td, "text-sm text-muted-foreground")}>
                {rows.length} {rows.length === 1 ? "documento" : "documentos"}
              </td>
              <td className={cn(td, wideOnly, "text-right amount")}>
                <AnimatedAmount value={sum(rows, "base")} />
              </td>
              <td className={cn(td, wideOnly, "text-right amount")}>
                <AnimatedAmount value={sum(rows, "vat")} />
              </td>
              <td className={cn(td, wideOnly, "text-right amount")}>
                <AnimatedAmount value={cents(-sum(rows, "withholding"))} />
              </td>
              <td className={cn(td, "text-right amount")}>
                <AnimatedAmount value={sum(rows, "total")} />
              </td>
              <td className={td} />
            </tr>
          </tfoot>
        </table>
      </div>
    </TooltipProvider>
  );
}

/** The status of a row; an invoice's opens its collections. */
function StatusBadge({ doc, status }: { doc: SalesDocument; status: StatusKey }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const badge = <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>;
  if (!countsAsInvoice(doc)) return badge;
  return (
    <>
      <button
        type="button"
        aria-label={`${STATUS[status].label}: ${t("sales.salesList.extras.paymentsLabel")}`}
        onClick={() => setOpen(true)}
        className="cursor-pointer rounded-md border-0 bg-transparent p-0 transition-opacity hover:opacity-75"
      >
        <span className="flex flex-col items-start gap-1">
          {badge}
          <ClaimBadge doc={doc} />
        </span>
      </button>
      {open && <PaymentDialog doc={doc} onOpenChange={setOpen} />}
    </>
  );
}

/** Late charges beside the invoice's own status: pending, or collected at least in part; fully waived shows nothing. */
function ClaimBadge({ doc }: { doc: SalesDocument }) {
  const { t } = useTranslation();
  if (!doc.lateClaim) return null;
  const claim = currentClaim(doc, doc.lateClaim, rectifyingInvoicesOf(doc.id, salesStore.all()).length > 0);
  if (claimBalance(claim).total > 0) return <Badge tone="warning">{t("claim.pendingBadge")}</Badge>;
  if (!claim.entries.some((e) => e.kind === "collection")) return null;
  return <Badge tone="neutral">{t("claim.collectedBadge")}</Badge>;
}

function DocumentsList({ rows }: { rows: Row[] }) {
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
            to={`${KINDS[r.doc.kind].path}/${r.doc.id}`}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-3 text-foreground no-underline transition-opacity duration-150 active:opacity-60"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium">{r.client.name}</span>
              <span className="text-sm text-muted-foreground">
                {r.doc.number ?? t("sales.salesList.documentsList.withoutNumber")} · {formatShortDate(r.doc.issuedOn)}
              </span>
              {r.doc.verifactu && <RecordStatus compact record={r.doc.verifactu} />}
              <TagChips tags={r.doc.tags} className="mt-0.5" />
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="amount text-base">{formatEUR(r.total)}</span>
              <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
              {r.doc.kind === "invoice" && <ClaimBadge doc={r.doc} />}
            </div>
          </Link>
          <RowActions doc={r.doc} status={r.status} />
        </li>
      ))}
      <li className="flex justify-between py-3 text-sm text-muted-foreground">
        <span>
          {rows.length} {rows.length === 1 ? "documento" : "documentos"}
        </span>
        <span>
          {t("sales.salesList.documentsList.total")}{" "}
          <AnimatedAmount value={sum(rows, "total")} className="amount font-semibold text-foreground" />
        </span>
      </li>
    </ul>
  );
}

function useIssueConfirmation() {
  const [pending, setPending] = useState<{ summary: IssueSummary; resolve: (ok: boolean) => void } | null>(null);
  const confirmIssue = (summary: IssueSummary) => new Promise<boolean>((resolve) => setPending({ summary, resolve }));
  const confirmation = pending && (
    <IssueConfirmDialog
      summary={pending.summary}
      onConfirm={() => pending.resolve(true)}
      onOpenChange={(open) => {
        if (!open) {
          pending.resolve(false);
          setPending(null);
        }
      }}
    />
  );
  return { confirmIssue, confirmation };
}

type IssueResult =
  | { problem: "cancelled" }
  | { problem: null }
  | { problem: "later"; later: SalesDocument }
  | { problem: "vies"; client: Contact }
  | { problem: "changed" }
  | { problem: "blocked"; reason: string }
  | { problem: "rejected" };

/**
 * Issues a draft with the next number of its series, unless an invoice of that series is dated
 * later, a product falls short of stock, or VIES rejects the intra-EU client (the server would refuse it). Check the issuer's data first.
 */
async function issueNow(
  current: SalesDocument,
  confirmIssue: (summary: IssueSummary) => Promise<boolean>,
): Promise<IssueResult> {
  // Drafts don't show their series: one deactivated since goes to the default series of its type
  const own = seriesOf(current);
  const draft = own.active === false ? { ...current, ...seriesRefOf(defaultSeries(own.type)) } : current;
  const later = laterInvoice(draft, current.issuedOn, salesStore.all());
  if (later) return { problem: "later", later };
  const client = contactsStore.get("client", draft.clientId);
  if (invoiceSettingsStore.get().validateVies && draft.operationType === "intraEu" && client) {
    if (await clientFailsVies(client, draft.issuedOn)) return { problem: "vies", client };
    if (salesStore.get(current.id) !== current) return { problem: "changed" };
  }
  const issuance = await checkIssuance();
  if (!issuance.allowed) {
    window.alert(i18n.t("activation.blocked"));
    return { problem: "rejected" };
  }
  if (salesStore.get(current.id) !== current) return { problem: "changed" };
  const shortage = stockShortageMessage({ ...draft, kind: "invoice" }, salesStore.all());
  if (shortage) return { problem: "blocked", reason: shortage };
  const number = () => nextNumber("invoice", draft, current.issuedOn, salesStore.all());
  const proposed = number();
  if (issuance.verifactu) {
    const original = draft.rectifiesId ? salesStore.get(draft.rectifiesId) : undefined;
    const reason = client && registrationProblem(draft, client, original);
    if (reason) return { problem: "blocked", reason };
    const confirmed = await confirmIssue({
      number: proposed,
      issuedOn: draft.issuedOn,
      total: documentTotals(draft).total,
      client: client && { name: client.name, taxId: client.taxId },
    });
    if (!confirmed) return { problem: "cancelled" };
    if (salesStore.get(current.id) !== current || proposed !== number()) return { problem: "changed" };
  }
  await salesStore.issue({
    ...draft,
    clientType: draft.clientType ?? client?.clientType,
    kind: "invoice",
    status: "pending",
    number: proposed,
  });
  // The server refused it: the store has taken the draft back and the error notice says why
  return salesStore.get(current.id)?.kind === "invoice" ? { problem: null } : { problem: "rejected" };
}

/** Every operation available on a document, grouped so the menu can split them with separators. */
function useDocumentActions(doc: SalesDocument, status: StatusKey) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<"payment" | "attachments" | "tags" | "send" | "issuer" | null>(null);
  const { confirmIssue, confirmation } = useIssueConfirmation();
  const config = KINDS[doc.kind];
  const label = doc.number ?? t("sales.salesList.label.withoutNumber");
  const attachments = doc.attachments ?? [];
  // Drafts can't be issued into a closed quarter, nor invoices deleted from one
  const lockedQuarter = useLockedQuarter()(doc.issuedOn);
  const blocker =
    doc.kind !== "invoice"
      ? null
      : doc.verifactu
        ? t("verifactu.registered")
        : lockedQuarter
          ? t("sales.salesList.blocker.quarterClosed")
          : deleteBlocker(doc, salesStore.all());
  const original = originalToRectify(doc, salesStore.all());
  const rectifiedAway =
    doc.series === "normal" && original !== undefined && isFullyRectified(original, salesStore.all());

  const attach: Action = {
    label:
      attachments.length > 0
        ? t("sales.salesList.attach.documentsAttachments", { length: attachments.length })
        : t("sales.salesList.attach.attachDocuments"),
    icon: Paperclip,
    run: () => setDialog("attachments"),
  };

  const pdf: Action = {
    label: t("sales.salesList.pdf.download"),
    icon: FileDown,
    run: () => void import("./sales-pdf").then((m) => m.downloadDocumentPdf(doc)),
  };

  const tags = doc.tags ?? [];
  const extras = {
    view: {
      label: t("sales.salesList.extras.viewLabel", {
        lowerCase: config.singular.toLowerCase(),
        value: doc.number ?? "",
      }).trim(),
      icon: ExternalLink,
      run: () => {
        // Opened now, while the click still counts, and filled once the PDF code loads
        const tab = window.open("", "_blank");
        if (tab) void import("./sales-pdf").then((m) => m.showDocumentPdf(doc, tab));
      },
    },
    payments: {
      label: t("sales.salesList.extras.paymentsLabel"),
      icon: CircleDollarSign,
      run: () => setDialog("payment"),
    },
    tags: {
      label:
        tags.length > 0
          ? t("sales.salesList.extras.tagsLabel", { length: tags.length })
          : t("sales.salesList.extras.tagsLabel2"),
      icon: Tag,
      run: () => setDialog("tags"),
    },
    facturae: {
      label: t("sales.salesList.extras.facturaeLabel"),
      icon: FileCode2,
      run: () =>
        void import("./sales-facturae").then((m) => {
          const problems = m.facturaeProblems(doc);
          if (problems.length > 0)
            window.alert(t("sales.salesList.extras.facturaeRun", { join: problems.join(" y ") }));
          else m.downloadFacturae(doc);
        }),
    },
    send: {
      label: t("sales.salesList.extras.sendLabel", { lowerCase: config.singular.toLowerCase() }),
      icon: Mail,
      run: () => (canSendEmail() ? setDialog("send") : sendWithMailClient(doc)),
    },
  } satisfies Record<string, Action>;

  const issueDraft = async (current: SalesDocument = doc): Promise<void> => {
    if (missingIssuerData(settingsStore.get().profile)) {
      setDialog("issuer");
      return;
    }
    const result = await issueNow(current, confirmIssue);
    if (result.problem === "later") {
      window.alert(
        t("sales.salesList.issueDraft.issueInvoice", {
          number: result.later.number,
          date: formatDate(result.later.issuedOn),
        }),
      );
    } else if (result.problem === "vies") {
      if (window.confirm(i18n.t("vies.issue.openDraft", { name: result.client.name })))
        navigate(`${config.path}/${current.id}`);
    } else if (result.problem === "blocked") {
      window.alert(result.reason);
    } else if (result.problem === "rejected" || result.problem === "cancelled") {
      return;
    } else if (result.problem === "changed") {
      // Changed while VIES was asked (in another tab, say): start over with the draft as it is now
      const latest = salesStore.get(current.id);
      if (latest?.kind === "draft") return issueDraft(latest);
    } else {
      navigate(`${KINDS.invoice.path}?periodo=${periodKeyOf(current.issuedOn)}`);
    }
  };

  const workflow = doc.kind === "quote" || doc.kind === "deliveryNote";
  let primary: Action | null = null;
  const voided = doc.status === "voided";
  if (voided) {
    primary = null;
  } else if (doc.kind === "invoice") {
    primary = extras.payments;
  } else if (doc.kind === "draft") {
    primary = lockedQuarter
      ? { label: t("sales.salesList.documentActions.issueInvoiceQuarterClosed"), icon: ReceiptText }
      : { label: t("sales.salesList.documentActions.issueInvoice"), icon: ReceiptText, run: () => void issueDraft() };
  } else if (workflow && status !== "invoiced") {
    primary = {
      label: t("sales.salesList.documentActions.convertInvoice"),
      icon: ReceiptText,
      run: () => navigate(`${KINDS.invoice.newPath}?desde=${doc.id}`),
    };
  }

  // Any status can be chosen, back to "created" too; "invoiced" is set by converting the document into an invoice
  const changeStatus: Action | null = workflow
    ? {
        label: t("sales.salesList.changeStatus.changeStatus"),
        icon: CircleDot,
        choice: {
          value: doc.status,
          options: config.statuses.map((value) => ({
            value,
            label: STATUS[value].label,
            ...(value === "invoiced" &&
              doc.status !== "invoiced" && {
                disabled: true,
                hint: t("sales.salesList.changeStatus.choiceOptionsHint"),
              }),
          })),
          onChange: (value) => {
            if (
              doc.status === "invoiced" &&
              !window.confirm(
                t("sales.salesList.changeStatus.choiceOnChange", {
                  upperCase: config.noun[0]!.toUpperCase(),
                  slice: config.noun.slice(1),
                  label,
                }),
              )
            )
              return;
            salesStore.update(doc.id, { status: value as SalesDocument["status"] });
          },
        },
      }
    : null;

  const isInvoice = doc.kind === "invoice";
  const groups: Action[][] = [
    [
      extras.view,
      {
        label: isInvoice
          ? t("sales.salesList.groups.viewDetails", { noun: config.noun })
          : t("sales.salesList.groups.edit", { lowerCase: config.singular.toLowerCase() }),
        icon: Pencil,
        run: () => navigate(`${config.path}/${doc.id}`),
      },
      {
        label: t("sales.salesList.groups.create"),
        icon: Copy,
        run: () => navigate(`${config.newPath}?desde=${doc.id}`),
      },
    ],
    [...(primary ? [primary] : []), ...(changeStatus ? [changeStatus] : []), attach, extras.tags],
    voided ? [pdf] : [pdf, ...(isInvoice ? [extras.facturae] : []), extras.send],
    // On a rectifying invoice it rectifies the original again, undoing this one
    original
      ? [
          {
            label: t("sales.salesList.groups.invoiceCorrective", {
              value: rectifiedAway ? t("sales.salesList.groups.fullyRectified") : "",
            }),
            icon: FileX2,
            run: rectifiedAway ? undefined : () => navigate(`${config.newPath}?desde=${doc.id}&rectificar=1`),
          },
        ]
      : [],
    [
      {
        label:
          t("sales.salesList.groups.delete", {
            lowerCase: config.singular.toLowerCase(),
            value: doc.number ?? "",
          }).trim() + (blocker ? ` (${blocker})` : ""),
        icon: Trash2,
        danger: true,
        run: blocker
          ? undefined
          : () => {
              if (window.confirm(t("sales.salesList.groups.delete2", { noun: config.noun, label })))
                salesStore.remove(doc.id);
            },
      },
    ],
  ].filter((g) => g.length > 0);

  const close = (open: boolean) => !open && setDialog(null);
  const dialogs =
    dialog === "payment" ? (
      <PaymentDialog doc={doc} onOpenChange={close} />
    ) : dialog === "attachments" ? (
      <AttachmentsDialog
        title={t("sales.salesList.dialogs.documents", { noun: config.noun, label })}
        attachments={attachments}
        examples={t("sales.salesList.dialogs.examples")}
        onChange={(next) => salesStore.update(doc.id, { attachments: next })}
        onOpenChange={close}
      />
    ) : dialog === "tags" ? (
      <TagsDialog doc={doc} title={`${config.noun} ${label}`} onOpenChange={close} />
    ) : dialog === "send" ? (
      <SendDialog doc={doc} onOpenChange={close} />
    ) : dialog === "issuer" ? (
      <IssuerDialog open issues onOpenChange={close} onSaved={() => void issueDraft()} />
    ) : (
      confirmation
    );

  // Phones open on the everyday few; the rest stays behind "Más acciones"
  const essentials: Action[] = [
    ...(primary ? [primary] : []),
    { ...extras.view, label: t("sales.salesList.extras.viewShort", { lowerCase: config.singular.toLowerCase() }) },
    ...(voided ? [] : [extras.send]),
  ];

  return {
    attach,
    view: extras.view,
    primary,
    groups,
    essentials,
    dialogs,
    attachments: attachments.length,
    label: `${config.noun} ${label}`,
  };
}

/** Desktop: the usual operations one click away, the rest behind the ellipsis. */
function QuickActions({ doc, status }: { doc: SalesDocument; status: StatusKey }) {
  const { t } = useTranslation();
  const { attach, view, primary, groups, dialogs, attachments, label } = useDocumentActions(doc, status);
  // Viewing is one click away beside the menu, so the menu leaves it out
  const menu = groups.map((g) => g.filter((a) => a !== view)).filter((g) => g.length > 0);
  return (
    <div className="flex items-center justify-center gap-0.5">
      {dialogs}
      <IconAction action={attach} badge={attachments} />
      <IconAction action={view} />
      {primary ? <IconAction action={primary} /> : <span className="size-8" aria-hidden="true" />}
      <ActionsMenu
        groups={menu}
        trigger={<MoreActionsTrigger label={t("sales.salesList.quickActions.label", { label })} tooltip />}
      />
    </div>
  );
}

/** Mobile: the everyday actions first, everything else one tap further. */
function RowActions({ doc, status }: { doc: SalesDocument; status: StatusKey }) {
  const { t } = useTranslation();
  const { groups, essentials, view, dialogs, label } = useDocumentActions(doc, status);
  // Viewing is among the everyday actions, so "Más acciones" leaves it out
  const more = groups.map((g) => g.filter((a) => a !== view)).filter((g) => g.length > 0);
  return (
    <>
      {dialogs}
      <ActionsMenu
        groups={more}
        essentials={essentials}
        inlineChoices
        trigger={<MoreActionsTrigger label={t("sales.salesList.rowActions.label", { label })} />}
      />
    </>
  );
}

/** What can be done with the marked documents at once (desktop). */
function SalesBulkActions({
  kind,
  rows,
  exportName,
  onDone,
}: {
  kind: SalesKind;
  rows: Row[];
  exportName: string;
  /** After an action that changes the documents: the selection is cleared. */
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const config = KINDS[kind];
  const lockedQuarterOf = useLockedQuarter();
  const [dialog, setDialog] = useState<"tags" | "collect" | "send" | "issuer" | null>(null);
  const [busy, setBusy] = useState(false);
  const { confirmIssue, confirmation } = useIssueConfirmation();
  const docs = rows.map((r) => r.doc);
  const pending = rows.filter((r) => r.outstanding > 0);
  const sendable = docs.filter((d) => d.status !== "voided");
  const close = (open: boolean) => !open && setDialog(null);

  const downloadPdfs = async () => {
    setBusy(true);
    try {
      const { downloadPdfZip } = await import("./sales-pdf");
      downloadPdfZip(docs, exportName);
    } finally {
      setBusy(false);
    }
  };

  // In date order, so each series numbers them as it would one by one; the first problem stops the rest
  const issue = async () => {
    if (docs.some((d) => lockedQuarterOf(d.issuedOn))) {
      window.alert(t("sales.selection.actions.issueLocked"));
      return;
    }
    if (missingIssuerData(settingsStore.get().profile)) {
      setDialog("issuer");
      return;
    }
    if (!window.confirm(t("sales.selection.actions.issueConfirm", { count: docs.length }))) return;
    setBusy(true);
    let done = 0;
    try {
      for (const doc of [...docs].sort((a, b) => a.issuedOn.localeCompare(b.issuedOn))) {
        let result: Awaited<ReturnType<typeof issueNow>> = { problem: "changed" };
        // Changed while VIES was asked: try again with the draft as it is now
        for (let current = salesStore.get(doc.id); current?.kind === "draft" && result.problem === "changed";) {
          result = await issueNow(current, confirmIssue);
          current = salesStore.get(doc.id);
        }
        if (result.problem === "cancelled") break;
        if (result.problem !== null && result.problem !== "changed") {
          const reason =
            result.problem === "later"
              ? t("sales.salesList.issueDraft.issueInvoice", {
                  number: result.later.number,
                  date: formatDate(result.later.issuedOn),
                })
              : result.problem === "vies"
                ? t("sales.selection.actions.issueVies", { name: result.client.name })
                : result.problem === "blocked"
                  ? result.reason
                  : t("sales.selection.actions.issueRejected");
          window.alert(
            t("sales.selection.actions.issueStopped", { done, count: docs.length, draft: doc.number ?? "", reason }),
          );
          break;
        }
        if (result.problem === null) done++;
      }
    } finally {
      setBusy(false);
    }
    onDone();
  };

  const remove = () => {
    const noun = docs.length === 1 ? config.singular.toLowerCase() : config.title.toLowerCase();
    if (!window.confirm(t("sales.selection.actions.deleteConfirm", { count: docs.length, noun }))) return;
    for (const doc of docs) salesStore.remove(doc.id);
    onDone();
  };

  return (
    <>
      <ToolbarButton
        icon={Download}
        text={t("sales.selection.actions.csv")}
        label={t("sales.selection.actions.csvLabel")}
        onClick={() => exportCsv(rows, exportName)}
      />
      <ToolbarButton
        icon={FileArchive}
        text={t("sales.selection.actions.pdf")}
        label={t("sales.selection.actions.pdfLabel")}
        disabled={busy}
        onClick={() => void downloadPdfs()}
      />
      <ToolbarButton
        icon={Tag}
        text={t("sales.selection.actions.tags")}
        label={t("sales.selection.actions.tagsLabel")}
        onClick={() => setDialog("tags")}
      />
      {kind === "invoice" && canSendEmail() && (
        <ToolbarButton
          icon={Mail}
          text={t("sales.selection.actions.send")}
          label={t("sales.selection.actions.sendLabel")}
          disabled={sendable.length === 0}
          onClick={() => setDialog("send")}
        />
      )}
      {kind === "invoice" && (
        <ToolbarButton
          icon={CircleDollarSign}
          text={t("sales.selection.actions.collect")}
          label={
            pending.length > 0 ? t("sales.selection.actions.collect") : t("sales.selection.actions.nothingPending")
          }
          disabled={pending.length === 0}
          onClick={() => setDialog("collect")}
        />
      )}
      {kind === "draft" && (
        <ToolbarButton
          icon={ReceiptText}
          text={t("sales.selection.actions.issue")}
          label={t("sales.selection.actions.issue")}
          disabled={busy}
          onClick={() => void issue()}
        />
      )}
      {kind !== "invoice" && (
        <ToolbarButton
          icon={Trash2}
          text={t("sales.selection.actions.delete")}
          label={t("sales.selection.actions.delete")}
          onClick={remove}
        />
      )}
      {dialog === "tags" && (
        <BulkTagsDialog
          onSave={(tags) => {
            for (const doc of docs) salesStore.update(doc.id, { tags: withTags(doc.tags, tags) });
            onDone();
          }}
          onOpenChange={close}
        />
      )}
      {dialog === "collect" && (
        <BulkPaymentDialog
          title={t("sales.selection.actions.collect")}
          description={t("sales.selection.actions.collectDescription", { count: pending.length })}
          dateLabel={t("sales.selection.payment.collectedOn")}
          items={pending.map((r) => ({
            id: r.doc.id,
            label: r.doc.number ?? t("sales.salesList.label.withoutNumber"),
            party: r.client.name,
            date: r.doc.issuedOn,
            amount: r.outstanding,
          }))}
          onConfirm={(settlements) => {
            for (const { doc } of pending) {
              const settlement = settlements[doc.id];
              if (!settlement) continue;
              salesStore.update(
                doc.id,
                withPayments(doc, [
                  ...(doc.payments ?? []),
                  settlingPayment(doc, settlement.date, settlement.paymentMethodId),
                ]),
              );
            }
            onDone();
          }}
          onOpenChange={close}
        />
      )}
      {dialog === "send" && <BulkSendDialog docs={sendable} onDone={onDone} onOpenChange={close} />}
      {confirmation}
      {dialog === "issuer" && <IssuerDialog open issues onOpenChange={close} onSaved={() => void issue()} />}
    </>
  );
}

function exportCsv(rows: Row[], name: string) {
  downloadCsv(
    [
      t("sales.salesList.exportCsv.number"),
      t("common.date"),
      t("navigation.labels.client"),
      t("common.taxId"),
      t("common.status"),
      t("common.taxableBase"),
      t("common.vat"),
      t("common.withholding"),
      t("common.total"),
    ],
    rows.map((r) => [
      r.doc.number ?? "",
      r.doc.issuedOn,
      r.client.name,
      r.client.taxId,
      STATUS[r.status].label,
      r.base,
      r.vat,
      r.withholding,
      r.total,
    ]),
    name,
  );
}
