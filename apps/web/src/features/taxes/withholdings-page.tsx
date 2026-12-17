import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  cents,
  file111,
  model111,
  model190,
  obligation,
  sumCents,
  type Perceptor,
  type Quarter,
} from "@cuentalibre/core";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { HelpTip, Page, PageHeader } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { editContactPath } from "@/features/contacts/contacts-model";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { FormInfo } from "./form-info";
import { usePartyBooks, type PartyBooks } from "./party-operations";
import { RecordsTable, type RecordColumn, type RecordRow } from "./records-table";
import {
  Assumptions,
  EmptyBoxesToggle,
  FormSections,
  FormSwitch,
  Notice,
  QuarterCards,
  ResultPanel,
  useAeatFile,
  type ResultSummary,
} from "./tax-form";
import { COUNT_BOXES_111, layout111, modelPath, onlyRecorded, quarterOf, WITHHOLDINGS_PATH } from "./taxes-model";
import { ModuleBreadcrumb, TaxesBackLink } from "./tax-intro";

const KEY_LABEL = {
  get F() {
    return t("taxes.withholdings.keyLabel.work");
  },
  get G() {
    return t("taxes.withholdings.keyLabel.activities");
  },
};

const percent = (rate: number | null) =>
  rate === null ? "Varios" : `${(rate * 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })} %`;

export const PERCEPTOR_COLUMNS: RecordColumn[] = [
  {
    get label() {
      return t("common.taxId");
    },
  },
  {
    get label() {
      return t("taxes.withholdings.perceptorColumns.label");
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
      return t("taxes.withholdings.perceptorColumns.key");
    },
    secondary: true,
  },
  {
    get label() {
      return t("taxes.withholdings.perceptorColumns.type");
    },
    secondary: true,
  },
  {
    get label() {
      return t("taxes.withholdings.perceptorColumns.label2");
    },
    amount: true,
  },
  {
    get label() {
      return t("taxes.withholdings.perceptorColumns.withholdings");
    },
    amount: true,
  },
];

export function perceptorRows(books: PartyBooks, perceptors: Perceptor[]): RecordRow[] {
  return perceptors.map((p) => {
    const contact = books.contacts.get(p.contactId);
    const name = contact?.name ?? t("taxes.withholdings.name.supplier");
    return {
      id: `${p.contactId}-${p.key}`,
      title: name,
      values: [
        { text: contact?.taxId ?? "", mono: true },
        { text: name },
        { text: contact?.province ?? "", muted: !contact?.province },
        { text: `${p.key}${p.subkey}`, copy: p.key, mono: true },
        { text: percent(p.rate), muted: true },
        { amount: p.base },
        { amount: p.withholding },
      ],
      documentIds: p.documentIds,
    };
  });
}

/** Perceptors without a province: the AEAT requires it. */
export function MissingProvinces({ books, perceptors }: { books: PartyBooks; perceptors: { contactId: string }[] }) {
  const { t } = useTranslation();
  const missing = [...new Set(perceptors.map((p) => p.contactId))]
    .map((id) => books.contacts.get(id))
    .filter((c) => c && !c.province);
  if (missing.length === 0) return null;
  return (
    <Notice>
      <span>
        {t("taxes.withholdings.missingProvinces.province", { count: missing.length })}
        {missing.map((c, i) => (
          <span key={c!.id}>
            {i > 0 && ", "}
            <Link to={editContactPath("supplier", c!.id)} className="font-medium text-warning underline">
              {c!.name}
            </Link>
          </span>
        ))}
        .
      </span>
    </Notice>
  );
}

function Form111({ year, quarter, today }: { year: number; quarter: Quarter; today: Date }) {
  const { t } = useTranslation();
  const books = usePartyBooks();
  const [showEmpty, setShowEmpty] = useState(false);
  const r = useMemo(() => model111(books.ops, year, quarter), [books, year, quarter]);
  const amount = cents(r.boxes["30"]!);

  const file = useAeatFile("111", year, quarter, (filer) => file111({ year, quarter, boxes: r.boxes }, filer));

  const result: ResultSummary = {
    label: t("taxes.withholdings.result.pay"),
    amount,
    verdict: amount > 0 ? t("taxes.withholdings.result.pay2") : t("taxes.withholdings.result.verdict"),
    tone: amount > 0 ? "danger" : "neutral",
    detail:
      amount > 0
        ? t("taxes.withholdings.result.withholdingQuarter", {
            value: r.perceptors.length === 1 ? "1 perceptor" : `${r.perceptors.length} perceptores`,
          })
        : t("taxes.withholdings.result.withoutWithholdingsRegistration"),
  };

  return (
    <>
      <ResultPanel
        form="111"
        year={year}
        quarter={quarter}
        deadline={obligation("111", year, quarter).dueOn}
        today={today}
        result={result}
        file={file}
      />
      <MissingProvinces books={books} perceptors={r.perceptors} />
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.withholdings.form111.boxesForm")}</h2>
        <EmptyBoxesToggle checked={showEmpty} onChange={setShowEmpty} />
      </div>
      <FormSections sections={layout111()} boxes={r.boxes} countBoxes={COUNT_BOXES_111} showEmpty={showEmpty} />
      <section aria-label={t("taxes.withholdings.form111.quarter")} className="flex flex-col gap-3">
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.withholdings.form111.quarter")}</h2>
        <RecordsTable
          label={t("taxes.withholdings.form111.quarter")}
          columns={PERCEPTOR_COLUMNS}
          rows={perceptorRows(books, r.perceptors)}
          books={books}
          empty={t("taxes.withholdings.form111.invoicesReceivedWithholding")}
        />
      </section>
      <FormInfo form="111" />
      <Assumptions
        items={[
          "Solo declara las retenciones de las facturas recibidas que no son alquileres (esas van al 115). Si tienes trabajadores o pagas premios, añade sus retenciones a mano en la sede de la AEAT.",
          "Las facturas con la cuenta 6231 (servicios esporádicos: cursos, conferencias, seminarios) se declaran como rendimientos del trabajo; el resto, como actividades económicas.",
          "Cuenta la fecha de contabilización de cada factura recibida.",
          "La provincia de cada proveedor es obligatoria.",
          onlyRecorded(),
          "Se calcula como una única declaración, sin complementarias.",
        ]}
      />
    </>
  );
}

function Form190({ year, today }: { year: number; today: Date }) {
  const { t } = useTranslation();
  const books = usePartyBooks();
  const r = useMemo(() => model190(books.ops, year), [books, year]);
  const paid = sumCents(r.paid);
  const mismatch = paid !== r.withholding;

  const result: ResultSummary = {
    label: t("taxes.withholdings.result.totalWithholdings"),
    amount: r.withholding,
    verdict: t("taxes.withholdings.result.informative"),
    tone: "neutral",
    detail:
      r.perceptors.length === 0
        ? t("taxes.withholdings.result.withholding")
        : t("taxes.withholdings.result.base", {
            value: r.perceptors.length === 1 ? "1 registro" : `${r.perceptors.length} registros`,
            eUR: formatEUR(r.base),
          }),
  };

  return (
    <>
      <ResultPanel
        form="190"
        year={year}
        quarter={null}
        deadline={obligation("190", year, null).dueOn}
        today={today}
        result={result}
      />
      <QuarterCards
        form="111"
        year={year}
        today={today}
        values={r.paid}
        to={(q) => modelPath(WITHHOLDINGS_PATH, { year, quarter: q })}
      />
      {mismatch && (
        <Notice>
          {t("taxes.withholdings.form190.withholdings", { eUR: formatEUR(paid), eUR2: formatEUR(r.withholding) })}
        </Notice>
      )}
      <MissingProvinces books={books} perceptors={r.perceptors} />
      <section aria-label={t("taxes.withholdings.form190.ariaLabel")} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.withholdings.form190.heading")}</h2>
          <span className="text-xs text-muted-foreground">
            {t("taxes.withholdings.form190.key")}
            {Object.entries(KEY_LABEL)
              .map(([k, v]) => `${k}: ${v.toLowerCase()}`)
              .join(" · ")}
          </span>
        </div>
        <RecordsTable
          label={t("taxes.withholdings.form190.ariaLabel")}
          columns={PERCEPTOR_COLUMNS}
          rows={perceptorRows(books, r.perceptors)}
          books={books}
          empty={t("taxes.withholdings.form190.withholding")}
        />
      </section>
      <FormInfo form="190" />
      <Assumptions
        items={[
          "Para actividades económicas en estimación directa (normal o simplificada) con criterio de devengo, distintas de las agrícolas, ganaderas, forestales y pesqueras.",
          "Solo recoge las retenciones de facturas recibidas. Las de trabajadores u otros perceptores se añaden a mano en la sede de la AEAT.",
          "Las facturas con la cuenta 6231 se declaran con la clave F (cursos y conferencias); el resto, con la clave G (actividades profesionales). La subclave sale del tipo de retención: G01 general, G02 profesionales en sus primeros años, G04 Ceuta y Melilla.",
          "Se calcula como una única declaración, sin complementarias ni sustitutivas.",
          "La provincia de cada proveedor es obligatoria.",
          onlyRecorded(),
        ]}
      />
    </>
  );
}

export function WithholdingsPage() {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const annual = period.quarter === null;

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          eyebrow={<ModuleBreadcrumb module="withholdings" form={annual ? "190" : "111"} />}
          back={<TaxesBackLink />}
          title={t("taxes.withholdings.withholdingsPage.withholdings")}
          inline={
            <HelpTip side="bottom">
              {annual
                ? "Modelo 190: resumen anual de las retenciones practicadas, perceptor por perceptor."
                : "Modelo 111: lo que has retenido a los profesionales que te facturan, a ingresar en Hacienda."}
            </HelpTip>
          }
          actions={
            <>
              <FormSwitch
                value={annual ? "190" : "111"}
                onChange={(v) =>
                  setPeriod(v === "190" ? { year: period.year, quarter: null } : quarterOf(period.year, today))
                }
                options={[
                  { value: "111", label: "111 · Trimestral" },
                  { value: "190", label: "190 · Anual" },
                ]}
              />
              <PeriodSelect value={period} onChange={setPeriod} years={availableYears} today={today} />
            </>
          }
        />
        {period.quarter === null ? (
          <Form190 key={period.year} year={period.year} today={today} />
        ) : (
          <Form111 key={`${period.year}-${period.quarter}`} year={period.year} quarter={period.quarter} today={today} />
        )}
      </Page>
    </TooltipProvider>
  );
}
