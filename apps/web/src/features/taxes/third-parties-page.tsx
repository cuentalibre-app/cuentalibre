import { t } from "@/i18n";
import { useTranslation, Trans } from "react-i18next";
import { useMemo, type CSSProperties } from "react";
import { Link } from "react-router";
import { Calendar, ChevronDown, Info } from "lucide-react";
import { model347, obligation, sumBy, THRESHOLD_347, type Declared347 } from "@cuentalibre/core";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@cuentalibre/ui/components/select";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { HelpTip, Page, PageHeader } from "@/components/page";
import { TAX_SETTINGS_PATH } from "@/features/settings/settings-model";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { FormInfo } from "./form-info";
import { usePartyBooks, type PartyBooks } from "./party-operations";
import { RecordsTable, type RecordColumn, type RecordRow } from "./records-table";
import { Assumptions, ResultPanel, type ResultSummary } from "./tax-form";
import { onlyRecorded } from "./taxes-model";
import { ModuleBreadcrumb, TaxesBackLink } from "./tax-intro";
import { SettingsLink } from "@/features/settings/settings-parts";

const COLUMNS: RecordColumn[] = [
  {
    get label() {
      return t("common.taxId");
    },
  },
  {
    get label() {
      return t("taxes.thirdParties.label");
    },
  },
  {
    get label() {
      return t("common.province");
    },
    secondary: true,
  },
  {
    get label() {
      return t("taxes.thirdParties.key");
    },
  },
  { label: "1T", amount: true, secondary: true },
  { label: "2T", amount: true, secondary: true },
  { label: "3T", amount: true, secondary: true },
  { label: "4T", amount: true, secondary: true },
  {
    get label() {
      return t("taxes.thirdParties.amountAnnual");
    },
    amount: true,
  },
  {
    get label() {
      return t("taxes.thirdParties.label2");
    },
    amount: true,
    secondary: true,
  },
];

const KEY_LABEL = {
  get A() {
    return t("taxes.thirdParties.keyLabel.purchases");
  },
  get B() {
    return t("taxes.thirdParties.keyLabel.sales");
  },
};

function rows(books: PartyBooks, parties: Declared347[]): RecordRow[] {
  return parties.map((d) => {
    const contact = books.contacts.get(d.contactId);
    const name = contact?.name ?? t("taxes.thirdParties.name.contact");
    return {
      id: `${d.contactId}-${d.key}`,
      title: name,
      values: [
        { text: contact?.taxId ?? "", mono: true },
        { text: name },
        { text: contact?.province ?? "" },
        { text: KEY_LABEL[d.key], copy: d.key },
        ...d.quarters.map((amount) => ({ amount })),
        { amount: d.total },
        { amount: d.cash },
      ],
      documentIds: d.documentIds,
    };
  });
}

/** Parties under the threshold, with how far each one has got. */
function BelowThreshold({ books, parties }: { books: PartyBooks; parties: Declared347[] }) {
  const { t } = useTranslation();
  if (parties.length === 0) return null;
  return (
    <details className="group surface px-4 py-3 text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
        <span>{t("taxes.thirdParties.belowThreshold.message", { length: parties.length })}</span>
        <span className="text-xs font-normal text-muted-foreground">
          {t("taxes.thirdParties.belowThreshold.message2")}
        </span>
      </summary>
      <ul className="m-0 mt-3 flex list-none flex-col gap-2.5 p-0">
        {parties.map((d, i) => {
          const share = Math.min(1, Math.abs(d.total) / THRESHOLD_347);
          return (
            <li
              key={`${d.contactId}-${d.key}`}
              className="flex animate-row-in flex-col gap-1"
              style={{ "--i": i } as CSSProperties}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate">
                  {books.contacts.get(d.contactId)?.name ?? t("taxes.thirdParties.belowThreshold.contact")}{" "}
                  <span className="text-xs text-muted-foreground">{d.key === "A" ? "compras" : "ventas"}</span>
                </span>
                <span className="shrink-0 amount text-muted-foreground">{formatEUR(d.total)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div className="h-full rounded-full bg-primary/60" style={{ width: `${share * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Excluded({ books, excluded }: { books: PartyBooks; excluded: ReturnType<typeof model347>["excluded"] }) {
  const { t } = useTranslation();
  const byReason = useMemo(() => {
    const groups = new Map<string, typeof excluded>();
    for (const e of excluded) groups.set(e.reason, [...(groups.get(e.reason) ?? []), e]);
    return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [excluded]);
  if (excluded.length === 0) return null;
  return (
    <details className="group surface px-4 py-3 text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
        <span>{t("taxes.thirdParties.excluded.operations", { length: excluded.length })}</span>
        <span className="text-xs font-normal text-muted-foreground">{t("taxes.thirdParties.excluded.otherForms")}</span>
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        {byReason.map(([reason, items]) => (
          <div key={reason} className="flex flex-col gap-1">
            <span className="text-sm font-semibold">
              {reason} · {items.length}
            </span>
            <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
              {items.slice(0, 40).map(({ op }) => {
                const doc = books.documents.get(op.id);
                if (!doc) return null;
                return (
                  <li key={op.id}>
                    <Link to={doc.to} className="text-xs text-foreground tabular-nums no-underline hover:text-primary">
                      {doc.number || doc.payee || doc.date}
                    </Link>
                  </li>
                );
              })}
              {items.length > 40 && (
                <li className="text-xs text-muted-foreground">
                  {t("taxes.thirdParties.excluded.message", { value: items.length - 40 })}
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

export function ThirdPartiesPage() {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const year = period.year;
  const books = usePartyBooks();
  const r = useMemo(() => model347(books.ops, year, books.excludedFrom347), [books, year]);
  const sales = r.declared.filter((d) => d.key === "B").length;
  const purchases = r.declared.length - sales;

  const result: ResultSummary = {
    label: t("taxes.thirdParties.result.amountTotal"),
    amount: sumBy(r.declared, (d) => d.total),
    verdict:
      r.declared.length === 0 ? t("taxes.thirdParties.result.verdict") : t("taxes.thirdParties.result.informative"),
    tone: "neutral",
    detail:
      r.declared.length === 0
        ? t("taxes.thirdParties.result.detailsOperation")
        : t("taxes.thirdParties.result.purchasesSales", {
            value: r.declared.length === 1 ? "1 declarado" : `${r.declared.length} declarados`,
            purchases,
            sales,
          }),
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          eyebrow={<ModuleBreadcrumb module="thirdParties" form="347" />}
          back={<TaxesBackLink />}
          title={t("taxes.thirdParties.thirdPartiesPage.operations")}
          inline={
            <HelpTip side="bottom">
              {<>{t("taxes.thirdParties.thirdPartiesPage.formClientsSuppliers", { eUR: formatEUR(THRESHOLD_347) })}</>}
            </HelpTip>
          }
          actions={
            <Select value={String(year)} onValueChange={(y) => setPeriod({ year: Number(y), quarter: null })}>
              <SelectTrigger aria-label={t("taxes.thirdParties.thirdPartiesPage.year", { year })} className="min-w-32">
                <Calendar className="size-4 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
                <span className="flex-1 text-center">
                  <SelectValue />
                </span>
                <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
              </SelectTrigger>
              <SelectContent>
                {availableYears.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {t("taxes.thirdParties.thirdPartiesPage.year2", { y })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />

        <ResultPanel
          form="347"
          year={year}
          quarter={null}
          deadline={obligation("347", year, null).dueOn}
          today={today}
          result={result}
        />

        <section aria-label={t("taxes.thirdParties.thirdPartiesPage.ariaLabel")} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="m-0 text-lg font-semibold tracking-tight">
              {t("taxes.thirdParties.thirdPartiesPage.ariaLabel")}
            </h2>
            <span className="text-xs text-muted-foreground">
              {t("taxes.thirdParties.thirdPartiesPage.purchasesSales")}
            </span>
          </div>
          <RecordsTable
            label={t("taxes.thirdParties.thirdPartiesPage.form")}
            columns={COLUMNS}
            rows={rows(books, r.declared)}
            books={books}
            empty={
              <>
                <Trans t={t} i18nKey="taxes.thirdParties.thirdPartiesPage.operations2" components={{ br: <br /> }} />
              </>
            }
          />
        </section>

        <BelowThreshold books={books} parties={r.belowThreshold} />
        <Excluded books={books} excluded={r.excluded} />

        <p className={cn("m-0 flex items-start gap-2 text-sm text-muted-foreground")}>
          <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>
            {t("taxes.thirdParties.thirdPartiesPage.salesClientsWithout")}
            <SettingsLink from="Operaciones con terceras personas" to={TAX_SETTINGS_PATH} className="text-primary">
              {t("taxes.thirdParties.thirdPartiesPage.settingsTaxes")}
            </SettingsLink>
            {t("taxes.thirdParties.thirdPartiesPage.message")}
          </span>
        </p>

        <FormInfo form="347" />
        <Assumptions
          items={[
            "Toda operación registrada se toma como entrega o adquisición de bienes y servicios. No contempla operaciones de seguros, transmisiones de inmuebles sujetas a IVA ni arrendamientos de locales de negocio.",
            "Las facturas con retención, emitidas o recibidas, no cuentan: se declaran en el modelo de la retención.",
            "Las operaciones intracomunitarias (349), las importaciones y exportaciones, y las de clientes o proveedores de fuera de España no se recogen.",
            "Los gastos sin factura cuentan si están asociados a un proveedor.",
            "El importe en metálico solo se informa cuando lo cobrado en efectivo a una persona supera 6.000 €.",
            "Se calcula como una única declaración, sin sustitutivas.",
            onlyRecorded(),
          ]}
        />
      </Page>
    </TooltipProvider>
  );
}
