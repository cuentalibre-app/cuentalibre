import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowUpRight, Download, Plus, Trash2 } from "lucide-react";
import { cents, isInPeriod, monthlyFlows, periodKey, sumBy } from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import { SearchField } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { AnimatedAmount } from "@/components/animated-amount";
import { HelpTip, Page, PageHeader, Toolbar } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { GroupedSelect } from "@/features/sales/form-fields";
import {
  ActionsMenu,
  EmptyState,
  IconAction,
  MoreActionsTrigger,
  SortHeader,
  ToolbarButton,
  downloadCsv,
  type Action,
  useIsDesktop,
} from "@/features/sales/list-parts";
import { ConfirmDialog } from "@/features/settings/settings-parts";
import { useSettings } from "@/features/settings/settings-store";
import { formatDate, formatShortDate, periodCode } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { FlowsChart } from "./flows-chart";
import { MethodCards } from "./method-cards";
import { ManualPaymentDialog, SignedAmount } from "./treasury-parts";
import { PAYMENT_SOURCES, PAYMENT_SOURCE_ORDER, type TreasuryPayment } from "./treasury-model";
import { treasuryStore, usePayments } from "./treasury-store";

const ALL = "all";

interface Row {
  payment: TreasuryPayment;
  method: string;
}

interface Filters {
  query: string;
  source: string;
  method: string;
}

const NO_FILTERS: Filters = { query: "", source: ALL, method: ALL };

type SortKey = "date" | "amount" | "method";
interface Sort {
  key: SortKey;
  dir: "asc" | "desc";
}

/** Banks: what came in and went out over the last year, and every collection and payment. */
export function PaymentsPage() {
  const { t } = useTranslation();
  const desktop = useIsDesktop();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const { paymentMethods } = useSettings();
  const payments = usePayments();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState<Sort>({ key: "date", dir: "desc" });
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<TreasuryPayment | null>(null);

  const periodPayments = useMemo(() => payments.filter((p) => isInPeriod(p.date, period)), [payments, period]);
  const periodRows = useMemo(
    () =>
      periodPayments.map((payment): Row => ({
        payment,
        method:
          paymentMethods.find((m) => m.id === payment.paymentMethodId)?.name ??
          t("treasury.payments.paymentsPage.noMethod"),
      })),
    [periodPayments, paymentMethods],
  );
  const months = useMemo(() => monthlyFlows(payments, today), [payments, today]);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const list = useRef<HTMLElement>(null);
  // A card filters the list by its method and brings the list into view
  const pickMethod = (id: string | null) => {
    set("method", id ?? ALL);
    if (id) list.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const q = filters.query.trim().toLowerCase();
  const sign = sort.dir === "asc" ? 1 : -1;
  const rows = periodRows
    .filter(
      (r) =>
        (filters.source === ALL || r.payment.source === filters.source) &&
        (filters.method === ALL || r.payment.paymentMethodId === filters.method) &&
        (!q ||
          [r.payment.reference, r.payment.counterparty, formatEUR(r.payment.amount)].some((v) =>
            v.toLowerCase().includes(q),
          )),
    )
    .sort((a, b) =>
      sort.key === "date"
        ? sign * a.payment.date.localeCompare(b.payment.date)
        : sort.key === "amount"
          ? sign * (a.payment.amount - b.payment.amount)
          : sign * a.method.localeCompare(b.method, "es"),
    );
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);
  const collected = sumBy(
    rows.filter((r) => r.payment.amount > 0),
    (r) => r.payment.amount,
  );
  const paid = cents(
    -sumBy(
      rows.filter((r) => r.payment.amount < 0),
      (r) => r.payment.amount,
    ),
  );

  const sortHeader = (key: SortKey, label: string, numeric?: boolean, className?: string) => (
    <SortHeader
      label={label}
      numeric={numeric}
      dir={sort.key === key ? sort.dir : null}
      onClick={() =>
        setSort((s) =>
          s.key === key
            ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
            : { key, dir: key === "method" ? "asc" : "desc" },
        )
      }
      className={cn(table.th, className)}
    />
  );

  const periodSelect = (className: string, compact = false) => (
    <PeriodSelect
      compact={compact}
      value={period}
      onChange={setPeriod}
      years={availableYears}
      today={today}
      className={className}
    />
  );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          title={t("treasury.payments.paymentsPage.banksCash")}
          inline={
            <>
              <HelpTip side="bottom">{t("treasury.payments.overview")}</HelpTip>
              {periodSelect("max-lg:hidden")}
            </>
          }
          actions={
            // An icon on phones, beside the title like the lists' new-document button
            <Button onClick={() => setCreating(true)} className="max-lg:size-10 max-lg:px-0">
              <Plus strokeWidth={2} aria-hidden="true" />
              <span className="max-lg:sr-only">{t("treasury.payments.newManualPayment")}</span>
            </Button>
          }
        />
        {/* On phones the period goes under the title, compact as in the lists */}
        {periodSelect(t("treasury.payments.paymentsPage.message"), true)}

        <dl className="m-0 grid animate-rise-in grid-cols-3 gap-3 lg:gap-4">
          {[
            { label: t("treasury.payments.paymentsPage.collected"), value: <AnimatedAmount value={collected} /> },
            { label: t("treasury.payments.paymentsPage.paid"), value: <AnimatedAmount value={paid} /> },
            {
              label: t("treasury.payments.paymentsPage.label"),
              value: <AnimatedAmount value={cents(collected - paid)} />,
            },
          ].map((s) => (
            <div key={s.label} className="flex min-w-0 flex-col gap-1 surface p-3 sm:p-4">
              <dt className="text-md font-semibold text-foreground lg:text-lg">{s.label}</dt>
              <dd className="m-0 amount text-base font-semibold sm:text-lg lg:text-xl">{s.value}</dd>
            </div>
          ))}
        </dl>

        <MethodCards
          payments={periodPayments}
          selected={filters.method === ALL ? null : filters.method}
          onSelect={pickMethod}
        />

        <FlowsChart months={months} />

        <section
          ref={list}
          aria-label={t("treasury.payments.paymentsPage.listCollectionsPayments")}
          className="flex animate-rise-in flex-col lg:overflow-hidden lg:surface"
          style={{ "--i": 1 } as CSSProperties}
        >
          <Toolbar>
            <SearchField
              value={filters.query}
              onChange={(e) => set("query", e.target.value)}
              placeholder={
                desktop ? t("treasury.payments.paymentsPage.documentContactAmountPlaceholder") : t("common.search")
              }
              aria-label={t("common.search")}
            />
            <GroupedSelect
              id="pay-source"
              aria-label={t("treasury.payments.paymentsPage.typeDocument")}
              value={filters.source}
              onChange={(v) => set("source", v)}
              groups={[
                {
                  options: [
                    { value: ALL, label: t("treasury.payments.paymentsPage.allTypes") },
                    ...PAYMENT_SOURCE_ORDER.map((s) => ({ value: s, label: PAYMENT_SOURCES[s].label })),
                  ],
                },
              ]}
              className="w-auto min-w-40"
            />
            <GroupedSelect
              id="pay-method"
              aria-label={t("treasury.payments.paymentsPage.methodCollectionPayment")}
              value={filters.method}
              onChange={(v) => set("method", v)}
              groups={[
                {
                  options: [
                    { value: ALL, label: t("treasury.payments.paymentsPage.allMethods") },
                    ...paymentMethods.map((m) => ({ value: m.id, label: m.name })),
                  ],
                },
              ]}
              className="w-auto min-w-40"
            />
            <ToolbarButton
              icon={Download}
              text={t("treasury.payments.paymentsPage.text")}
              label={t("treasury.payments.paymentsPage.download")}
              className="lg:ml-auto"
              disabled={rows.length === 0}
              onClick={() => exportCsv(rows, `cobros-y-pagos-${periodCode(period)}`.toLowerCase())}
            />
          </Toolbar>

          {rows.length === 0 ? (
            <EmptyState
              message={
                filtered
                  ? t("treasury.payments.paymentsPage.collectionPayment")
                  : t("treasury.payments.paymentsPage.collectionsPayments")
              }
              hint={
                filtered
                  ? t("treasury.payments.paymentsPage.hint")
                  : t("treasury.payments.paymentsPage.markInvoicesHint")
              }
            />
          ) : (
            <>
              <div key={`table-${periodKey(period)}`} className="hidden overflow-x-auto lg:block">
                <table className="w-full border-collapse @5xl:min-w-[1000px]">
                  <thead>
                    <tr className={table.headRow}>
                      <th scope="col" className={table.th}>
                        {t("treasury.payments.paymentsPage.type")}
                      </th>
                      <th scope="col" className={table.th}>
                        {t("treasury.payments.paymentsPage.document")}
                      </th>
                      {sortHeader("date", t("common.date"))}
                      {sortHeader("amount", t("common.amount"), true)}
                      {sortHeader(
                        "method",
                        t("treasury.payments.paymentsPage.methodCollectionPayment"),
                        false,
                        table.wideOnly,
                      )}
                      <th scope="col" className={cn(table.th, "text-center")}>
                        {t("common.actions")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr
                        key={r.payment.key}
                        className={cn(table.row, "animate-row-in")}
                        style={{ "--i": i } as CSSProperties}
                      >
                        <td className={table.td}>
                          <SourceLabel payment={r.payment} />
                        </td>
                        <td className={table.td}>
                          <div className="flex min-w-0 flex-col">
                            {r.payment.href ? (
                              <Link
                                to={r.payment.href}
                                title={r.payment.reference}
                                className="block max-w-56 truncate font-medium text-foreground no-underline hover:text-primary"
                              >
                                {r.payment.reference}
                              </Link>
                            ) : (
                              <span className="block max-w-56 truncate font-medium" title={r.payment.reference}>
                                {r.payment.reference}
                              </span>
                            )}
                            {r.payment.counterparty && (
                              <span className="max-w-56 truncate text-xs text-muted-foreground">
                                {r.payment.counterparty}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className={cn(table.td, "whitespace-nowrap text-muted-foreground")}>
                          {formatDate(r.payment.date)}
                        </td>
                        <td className={cn(table.td, "text-right font-semibold")}>
                          <SignedAmount value={r.payment.amount} />
                        </td>
                        <td className={cn(table.td, table.wideOnly)}>
                          <span className="block max-w-48 truncate">{r.method}</span>
                        </td>
                        <td className={cn(table.td, "px-1.5 first:pl-1.5 last:pr-1.5")}>
                          <QuickActions row={r} onRemove={() => setRemoving(r.payment)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-muted font-semibold">
                      <td colSpan={3} className={cn(table.td, "text-sm text-muted-foreground")}>
                        {rows.length}{" "}
                        {rows.length === 1
                          ? t("treasury.payments.paymentsPage.collectionPayment2")
                          : t("treasury.payments.paymentsPage.collectionsPayments2")}
                      </td>
                      <td className={cn(table.td, "text-right amount")}>
                        <AnimatedAmount value={cents(collected - paid)} />
                      </td>
                      <td className={cn(table.td, table.wideOnly)} />
                      <td className={table.td} />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <ul
                key={`list-${periodKey(period)}`}
                className="m-0 flex list-none flex-col overflow-hidden surface px-4 py-0 lg:hidden"
              >
                {rows.map((r, i) => (
                  <li
                    key={r.payment.key}
                    className="flex animate-row-in items-center gap-2 border-b border-divider py-3"
                    style={{ "--i": i } as CSSProperties}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-medium">{r.payment.reference}</span>
                      <span className="truncate text-sm text-muted-foreground">
                        {[PAYMENT_SOURCES[r.payment.source].label, r.method, formatShortDate(r.payment.date)].join(
                          " · ",
                        )}
                      </span>
                    </div>
                    <SignedAmount value={r.payment.amount} className="text-base" />
                    <RowMenu row={r} onRemove={() => setRemoving(r.payment)} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {creating && <ManualPaymentDialog open onOpenChange={setCreating} />}
        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(open) => !open && setRemoving(null)}
          title={t("treasury.payments.paymentsPage.deleteCollectionPaymentManual")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={() => removing && treasuryStore.removeManualPayment(removing.key.slice("manual:".length))}
        >
          <p className="m-0">
            {t("treasury.payments.paymentsPage.description", { reference: removing?.reference })}
            {removing && formatEUR(removing.amount)}.
          </p>
        </ConfirmDialog>
      </Page>
    </TooltipProvider>
  );
}

function SourceLabel({ payment }: { payment: TreasuryPayment }) {
  const { icon: Icon, label } = PAYMENT_SOURCES[payment.source];
  return (
    <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap">
      <span className="flex size-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
      </span>
      {label}
    </span>
  );
}

function usePaymentActions(row: Row, onRemove: () => void) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { payment } = row;
  const open: Action = {
    label: payment.href ? t("treasury.payments.open.document") : t("treasury.payments.open.withoutDocument"),
    icon: ArrowUpRight,
    run: payment.href ? () => navigate(payment.href!) : undefined,
  };
  const groups: Action[][] = [
    [open],
    [
      {
        label:
          payment.source === "manual"
            ? t("treasury.payments.groups.deleteCollectionPayment")
            : t("treasury.payments.groups.document"),
        icon: Trash2,
        danger: true,
        run: payment.source === "manual" ? onRemove : undefined,
      },
    ],
  ];
  return { open, groups };
}

function QuickActions({ row, onRemove }: { row: Row; onRemove: () => void }) {
  const { t } = useTranslation();
  const { open, groups } = usePaymentActions(row, onRemove);
  return (
    <div className="flex items-center justify-center gap-0.5">
      <IconAction action={open} />
      <ActionsMenu groups={groups} trigger={<MoreActionsTrigger label={t("common.moreActions")} tooltip />} />
    </div>
  );
}

function RowMenu({ row, onRemove }: { row: Row; onRemove: () => void }) {
  const { t } = useTranslation();
  const { groups } = usePaymentActions(row, onRemove);
  return (
    <ActionsMenu
      groups={groups}
      trigger={
        <MoreActionsTrigger label={t("treasury.payments.rowMenu.label", { reference: row.payment.reference })} />
      }
    />
  );
}

function exportCsv(rows: Row[], name: string) {
  downloadCsv(
    [
      t("common.date"),
      t("treasury.payments.exportCsv.type"),
      t("treasury.payments.exportCsv.document"),
      t("treasury.payments.exportCsv.contact"),
      t("common.amount"),
      t("treasury.payments.exportCsv.method"),
    ],
    rows.map((r) => [
      r.payment.date,
      PAYMENT_SOURCES[r.payment.source].label,
      r.payment.reference,
      r.payment.counterparty,
      r.payment.amount,
      r.method,
    ]),
    name,
  );
}
