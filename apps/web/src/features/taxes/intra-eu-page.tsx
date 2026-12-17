import { dateLabels } from "@/i18n/dates";
import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Calendar, ChevronDown } from "lucide-react";
import {
  file349,
  model349,
  obligation,
  period349,
  toIsoDate,
  type Key349,
  type Operation349,
  type Periodicity349,
  type Quarter,
} from "@cuentalibre/core";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@cuentalibre/ui/components/select";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { HelpTip, Page, PageHeader } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { contactPath } from "@/features/contacts/contacts-model";
import { formatDate } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { FormInfo } from "./form-info";
import { usePartyBooks } from "./party-operations";
import { RecordsTable, type RecordColumn, type RecordRow, type RecordValue } from "./records-table";
import { Assumptions, Notice, ResultPanel, useAeatFile, type AeatFile, type ResultSummary } from "./tax-form";
import { onlyRecorded } from "./taxes-model";
import { ModuleBreadcrumb, TaxesBackLink } from "./tax-intro";

const KEY_LABEL: Record<Key349, string> = {
  get E() {
    return t("taxes.intraEu.keyLabel.e");
  },
  get A() {
    return t("taxes.intraEu.keyLabel.a");
  },
  get S() {
    return t("taxes.intraEu.keyLabel.services");
  },
  get I() {
    return t("taxes.intraEu.keyLabel.services2");
  },
};

const COLUMNS: RecordColumn[] = [
  {
    get label() {
      return t("common.country");
    },
  },
  {
    get label() {
      return t("taxes.intraEu.taxId");
    },
  },
  {
    get label() {
      return t("taxes.intraEu.nameLegal");
    },
  },
  {
    get label() {
      return t("taxes.intraEu.key");
    },
  },
  {
    get label() {
      return t("common.taxableBase");
    },
    amount: true,
  },
];

const RECTIFICATION_COLUMNS: RecordColumn[] = [
  {
    get label() {
      return t("common.country");
    },
  },
  {
    get label() {
      return t("taxes.intraEu.rectificationColumns.taxId");
    },
  },
  {
    get label() {
      return t("taxes.intraEu.rectificationColumns.nameLegal");
    },
  },
  {
    get label() {
      return t("taxes.intraEu.rectificationColumns.key");
    },
  },
  {
    get label() {
      return t("taxes.intraEu.rectificationColumns.period");
    },
  },
  {
    get label() {
      return t("taxes.intraEu.rectificationColumns.base");
    },
    amount: true,
    secondary: true,
  },
  {
    get label() {
      return t("taxes.intraEu.rectificationColumns.base2");
    },
    amount: true,
  },
];

/** Due date of a monthly or bimonthly 349: the 20th of the next month; July until September 20th, December until January 30th. */
function monthlyDeadline(year: number, lastMonth: number): Date {
  if (lastMonth === 11) return new Date(year + 1, 0, 30);
  if (lastMonth === 6) return new Date(year, 8, 20);
  return new Date(year, lastMonth + 1, 20);
}

/** Period of a rectified return: "1T" stays, "05" is the month's name. */
const periodLabel = (code: string) => (code.endsWith("T") ? code : dateLabels.month(Number(code) - 1));

interface Selection {
  year: number;
  months: number[];
  /** Quarter for quarterly filings; null for the year or for monthly ones. */
  quarter: Quarter | null;
  label: string;
}

/** Months a bimonthly or monthly filing can pick, newest first, up to the current month. */
function monthlyOptions(
  periodicity: Periodicity349,
  years: number[],
  today: Date,
): { key: string; label: string; year: number; months: number[] }[] {
  return years.flatMap((year) => {
    const last = year === today.getFullYear() ? today.getMonth() : 11;
    if (periodicity === "monthly") {
      return Array.from({ length: last + 1 }, (_, m) => ({
        key: `${year}-${m}`,
        label: `${dateLabels.month(m)} ${year}`,
        year,
        months: [m],
      })).reverse();
    }
    return ([4, 3, 2, 1] as const)
      .filter((q) => (q - 1) * 3 <= last)
      .map((q) => {
        const first = (q - 1) * 3;
        return {
          key: `${year}-${first}`,
          label: t("taxes.intraEu.monthlyOptions.label", {
            value: dateLabels.month(first),
            lowerCase: dateLabels.monthInSentence(first + 1),
            year,
          }),
          year,
          months: [first, first + 1],
        };
      });
  });
}

export function IntraEuPage() {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const [periodicity, setPeriodicity] = useState<Periodicity349>("quarterly");
  const options = useMemo(
    () => monthlyOptions(periodicity, availableYears, today),
    [periodicity, availableYears, today],
  );
  const [monthKey, setMonthKey] = useState<string | null>(null);
  const books = usePartyBooks();

  const selection: Selection = useMemo(() => {
    if (periodicity === "quarterly") {
      const q = period.quarter;
      return {
        year: period.year,
        quarter: q,
        months: q === null ? Array.from({ length: 12 }, (_, m) => m) : [(q - 1) * 3, (q - 1) * 3 + 1, (q - 1) * 3 + 2],
        label:
          q === null
            ? t("taxes.intraEu.selection.year", { year: period.year })
            : t("taxes.intraEu.selection.label", { q, year: period.year }),
      };
    }
    const option = options.find((o) => o.key === monthKey) ?? options[0]!;
    return { year: option.year, quarter: null, months: option.months, label: option.label.toLowerCase() };
  }, [t, periodicity, period, options, monthKey]);

  const r = useMemo(() => model349(books.ops, selection), [books, selection]);

  const nameOf = (contactId: string) => books.contacts.get(contactId)?.name ?? t("taxes.intraEu.nameOf.contact");
  const operatorValues = (o: Operation349): RecordValue[] => [
    { text: o.code, mono: true },
    { text: o.number, mono: true },
    { text: nameOf(o.contactId) },
    { text: KEY_LABEL[o.key], copy: o.key },
  ];
  const rows: RecordRow[] = r.operations.map((o) => ({
    id: `${o.contactId}-${o.key}`,
    title: nameOf(o.contactId),
    values: [...operatorValues(o), { amount: o.base }],
    documentIds: o.documentIds,
  }));
  const rectificationRows: RecordRow[] = r.rectifications.map((o) => ({
    id: `${o.contactId}-${o.key}-${o.year}-${o.period}`,
    title: nameOf(o.contactId),
    values: [
      ...operatorValues(o),
      { text: `${periodLabel(o.period)} ${o.year}`, copy: o.period },
      { amount: o.declared },
      { amount: o.base },
    ],
    documentIds: o.documentIds,
  }));

  const records = [...r.operations, ...r.rectifications];
  const noCountry = records.filter((o) => !o.code);
  const notInVies = [
    ...new Map(
      records.map(
        (o) =>
          [
            o.contactId,
            { contact: books.contacts.get(o.contactId), role: o.key === "E" || o.key === "S" ? "client" : "supplier" },
          ] as const,
      ),
    ).values(),
  ].filter((x) => x.contact && !x.contact.vies);

  const lastMonth = selection.months[selection.months.length - 1]!;
  const quarterly = periodicity === "quarterly" && selection.quarter !== null;
  const deadline = quarterly ? obligation("349", selection.year, selection.quarter).dueOn : null;
  const deadlineText =
    periodicity === "quarterly"
      ? t("taxes.intraEu.deadlineText.annual", { date: formatDate(toIsoDate(new Date(selection.year + 1, 0, 30))) })
      : t("taxes.intraEu.deadlineText.deadline", {
          date: formatDate(toIsoDate(monthlyDeadline(selection.year, lastMonth))),
        });

  const filed = period349(selection.months);
  const built = useAeatFile("349", selection.year, filed?.period ?? "", (filer) =>
    file349(
      {
        year: selection.year,
        period: filed!.period,
        bimonthly: filed!.bimonthly,
        operations: r.operations.map((o) => ({ ...o, name: nameOf(o.contactId) })),
        rectifications: r.rectifications.map((o) => ({ ...o, name: nameOf(o.contactId) })),
      },
      filer,
    ),
  );
  const file: AeatFile = {
    ...built,
    missing: !filed
      ? t("taxes.intraEu.file.fileQuarter")
      : records.length === 0
        ? t("taxes.intraEu.file.withoutOperationsIntraEu", { label: selection.label })
        : noCountry.length > 0
          ? t("taxes.intraEu.file.codeCountry")
          : built.missing,
    invalid: t("taxes.intraEu.file.base"),
  };

  const result: ResultSummary = {
    label: t("taxes.intraEu.result.baseTotal"),
    amount: r.total,
    verdict: t("taxes.intraEu.result.informative"),
    tone: "neutral",
    detail:
      r.operators === 0
        ? t("taxes.intraEu.result.withoutOperationsIntraEu", { label: selection.label })
        : t("taxes.intraEu.result.detail", {
            value: r.operators === 1 ? "1 operador" : `${r.operators} operadores`,
            label: selection.label,
          }),
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          eyebrow={<ModuleBreadcrumb module="intraEu" form="349" />}
          back={<TaxesBackLink />}
          title={t("taxes.intraEu.intraEuPage.operationsIntraEu")}
          inline={<HelpTip side="bottom">{t("taxes.intraEu.overview")}</HelpTip>}
          actions={
            <>
              <SegmentedControl
                label={t("taxes.intraEu.intraEuPage.label")}
                value={periodicity}
                onChange={(v) => {
                  setPeriodicity(v);
                  setMonthKey(null);
                }}
                options={[
                  { value: "quarterly", label: "Trimestral" },
                  { value: "bimonthly", label: "Bimensual" },
                  { value: "monthly", label: "Mensual" },
                ]}
              />
              {periodicity === "quarterly" ? (
                <PeriodSelect value={period} onChange={setPeriod} years={availableYears} today={today} />
              ) : (
                <Select value={monthKey ?? options[0]!.key} onValueChange={setMonthKey}>
                  <SelectTrigger
                    aria-label={t("taxes.intraEu.intraEuPage.period", { label: selection.label })}
                    className="min-w-48"
                  >
                    <Calendar className="size-4 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
                    <span className="flex-1 text-center">
                      <SelectValue />
                    </span>
                    <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((o) => (
                      <SelectItem key={o.key} value={o.key}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </>
          }
        />

        {periodicity === "bimonthly" && <Notice tone="info">{t("taxes.intraEu.intraEuPage.quarter")}</Notice>}

        <ResultPanel
          form="349"
          year={selection.year}
          quarter={quarterly ? selection.quarter : null}
          deadline={deadline}
          deadlineText={deadlineText}
          today={today}
          result={result}
          file={file}
        />

        {noCountry.length > 0 && <Notice>{t("taxes.intraEu.intraEuPage.code")}</Notice>}
        {notInVies.length > 0 && (
          <Notice>
            <span>
              {t("taxes.intraEu.intraEuPage.missingVies", { count: notInVies.length })}
              {notInVies.map(({ contact, role }, i) => (
                <span key={contact!.id}>
                  {i > 0 && ", "}
                  <Link to={contactPath(role, contact!.id)} className="font-medium text-warning underline">
                    {contact!.name}
                  </Link>
                </span>
              ))}
              {t("taxes.intraEu.intraEuPage.requiresVies")}
            </span>
          </Notice>
        )}

        <section aria-label={t("taxes.intraEu.intraEuPage.operations")} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.intraEu.intraEuPage.operations")}</h2>
            <span className="text-xs text-muted-foreground">{t("taxes.intraEu.intraEuPage.recordKey")}</span>
          </div>
          <RecordsTable
            label={t("taxes.intraEu.intraEuPage.operationsIntraEu")}
            columns={COLUMNS}
            rows={rows}
            books={books}
            empty={t("taxes.intraEu.intraEuPage.invoicesType")}
          />
        </section>

        {rectificationRows.length > 0 && (
          <section aria-label={t("taxes.intraEu.intraEuPage.ariaLabel")} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.intraEu.intraEuPage.heading")}</h2>
              <span className="text-xs text-muted-foreground">{t("taxes.intraEu.intraEuPage.recordKeyPeriod")}</span>
            </div>
            <RecordsTable
              label={t("taxes.intraEu.intraEuPage.ariaLabel")}
              columns={RECTIFICATION_COLUMNS}
              rows={rectificationRows}
              books={books}
              empty=""
            />
          </section>
        )}

        <FormInfo form="349" />
        <Assumptions
          items={[
            "Recoge solo las facturas con el tipo de operación Intracomunitaria, sea cual sea el país del cliente o proveedor.",
            "El país sale del prefijo del NIF-IVA o, si no lo tiene, de la ficha del contacto.",
            "Las ventas de la cuenta 700 y las compras de las cuentas 600 y 602 son bienes (claves E y A); el resto, servicios (S e I).",
            "Las facturas rectificativas de operaciones de un periodo anterior van como rectificaciones de ese periodo, con la base declarada y la base una vez rectificada. Las del mismo periodo se suman a su operación.",
            "Los clientes y proveedores con el mismo NIF-IVA se declaran como un solo operador.",
            "Se calcula como una única declaración, sin complementarias ni sustitutivas.",
            "La periodicidad es trimestral; pasa a mensual si las entregas y prestaciones a la UE superan 50.000 € (sin IVA) en el trimestre o en alguno de los cuatro anteriores.",
            onlyRecorded(),
          ]}
        />
      </Page>
    </TooltipProvider>
  );
}
