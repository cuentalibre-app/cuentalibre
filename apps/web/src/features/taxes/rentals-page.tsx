import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { cents, file115, model115, model180, obligation, sumCents, type Quarter } from "@cuentalibre/core";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { HelpTip, Page, PageHeader } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { formatDate } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { FormInfo } from "./form-info";
import { usePartyBooks } from "./party-operations";
import { RecordsTable, type RecordColumn, type RecordRow } from "./records-table";
import {
  Assumptions,
  DocumentsPanel,
  EmptyBoxesToggle,
  FormSections,
  FormSwitch,
  Notice,
  QuarterCards,
  ResultPanel,
  useAeatFile,
  type DocumentGroup,
  type ResultSummary,
} from "./tax-form";
import { COUNT_BOXES_115, layout115, modelPath, onlyRecorded, quarterOf, RENTALS_PATH } from "./taxes-model";
import { MissingProvinces } from "./withholdings-page";
import { ModuleBreadcrumb, TaxesBackLink } from "./tax-intro";

const SITUATION_LABEL: Record<string, string> = {
  get "1"() {
    return t("taxes.rentals.situationLabel.1");
  },
  get "2"() {
    return t("taxes.rentals.situationLabel.country");
  },
  get "3"() {
    return t("taxes.rentals.situationLabel.withoutReference");
  },
  get "4"() {
    return t("taxes.rentals.situationLabel.4");
  },
};

const LANDLORD_COLUMNS: RecordColumn[] = [
  {
    get label() {
      return t("common.taxId");
    },
  },
  {
    get label() {
      return t("taxes.rentals.landlordColumns.label");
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
      return t("taxes.rentals.landlordColumns.label2");
    },
    secondary: true,
  },
  {
    get label() {
      return t("taxes.rentals.landlordColumns.reference");
    },
    secondary: true,
  },
  {
    get label() {
      return t("common.base");
    },
    amount: true,
  },
  {
    get label() {
      return t("taxes.rentals.landlordColumns.withholdings");
    },
    amount: true,
  },
];

/** Rentals with an unusual withholding rate: not an error, but rare. */
function UnusualRates({ ids }: { ids: string[] }) {
  const { t } = useTranslation();
  const books = usePartyBooks();
  if (ids.length === 0) return null;
  const ops = new Map(books.ops.map((o) => [o.id, o]));
  return (
    <Notice>
      <span>{t("taxes.rentals.unusualRates.typeWithholding")}</span>
      <ul className="m-0 flex flex-wrap gap-x-4 gap-y-1 pl-0">
        {ids.map((id) => {
          const doc = books.documents.get(id);
          const op = ops.get(id);
          if (!doc || !op) return null;
          return (
            <li key={id} className="list-none">
              <Link to={doc.to} className="font-medium text-warning tabular-nums underline">
                {doc.number || formatDate(doc.date)}
              </Link>{" "}
              ({(op.withholdingRate * 100).toLocaleString("es-ES")} %)
            </li>
          );
        })}
      </ul>
    </Notice>
  );
}

function useRentalDocuments(ids: string[]): DocumentGroup[] {
  const { t } = useTranslation();
  const books = usePartyBooks();
  return useMemo(() => {
    const ops = new Map(books.ops.map((o) => [o.id, o]));
    const rows = ids
      .map((id) => ({ doc: books.documents.get(id)!, op: ops.get(id)! }))
      .filter((r) => r.doc && r.op)
      .sort((a, b) => a.doc.date.localeCompare(b.doc.date))
      .map(({ doc, op }) => ({
        id: doc.id,
        to: doc.to,
        date: doc.date,
        number: doc.number,
        contact: books.contacts.get(op.contactId)?.name ?? doc.payee ?? t("taxes.rentals.rows.withoutContact"),
        tag: op.cadastralRef || undefined,
        amounts: [op.base, op.withholding],
      }));
    return [
      {
        key: "rentals",
        label: t("taxes.rentals.rentalDocuments.rentalsLabel"),
        columns: ["Base", "Retención"],
        rows,
        empty: t("taxes.rentals.rentalDocuments.rentalsEmpty"),
      },
    ];
  }, [t, books, ids]);
}

function Form115({ year, quarter, today }: { year: number; quarter: Quarter; today: Date }) {
  const { t } = useTranslation();
  const books = usePartyBooks();
  const [showEmpty, setShowEmpty] = useState(false);
  const r = useMemo(() => model115(books.ops, year, quarter), [books, year, quarter]);
  const documents = useRentalDocuments(r.documentIds);
  const unusual = useMemo(
    () =>
      model180(books.ops, year)
        .unusual.filter((o) => Math.ceil(Number(o.date.slice(5, 7)) / 3) === quarter)
        .map((o) => o.id),
    [books, year, quarter],
  );
  const amount = cents(r.boxes["05"]!);

  const file = useAeatFile("115", year, quarter, (filer) => file115({ year, quarter, boxes: r.boxes }, filer));

  const result: ResultSummary = {
    label: t("taxes.rentals.result.pay"),
    amount,
    verdict: amount > 0 ? t("taxes.rentals.result.pay2") : t("taxes.rentals.result.verdict"),
    tone: amount > 0 ? "danger" : "neutral",
    detail:
      amount > 0
        ? t("taxes.rentals.result.withholding", {
            value: r.boxes["01"] === 1 ? "1 arrendador" : `${r.boxes["01"]} arrendadores`,
          })
        : t("taxes.rentals.result.detail"),
  };

  return (
    <>
      <ResultPanel
        form="115"
        year={year}
        quarter={quarter}
        deadline={obligation("115", year, quarter).dueOn}
        today={today}
        result={result}
        file={file}
      />
      <UnusualRates ids={unusual} />
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.rentals.form115.boxesForm")}</h2>
        <EmptyBoxesToggle checked={showEmpty} onChange={setShowEmpty} />
      </div>
      <FormSections sections={layout115()} boxes={r.boxes} countBoxes={COUNT_BOXES_115} showEmpty={showEmpty} />
      <DocumentsPanel title={t("taxes.rentals.form115.invoicesQuarter")} groups={documents} />
      <FormInfo form="115" />
      <Assumptions
        items={[
          "Tiene en cuenta las facturas recibidas marcadas como alquiler de inmueble que llevan retención.",
          "Cuenta la fecha de contabilización de cada factura.",
          onlyRecorded(),
          "Se calcula como una única declaración, sin complementarias.",
        ]}
      />
    </>
  );
}

function Form180({ year, today }: { year: number; today: Date }) {
  const { t } = useTranslation();
  const books = usePartyBooks();
  const r = useMemo(() => model180(books.ops, year), [books, year]);
  const rows: RecordRow[] = r.landlords.map((l) => {
    const contact = books.contacts.get(l.contactId);
    const name = contact?.name ?? t("taxes.rentals.name.supplier");
    return {
      id: `${l.contactId}-${l.cadastralRef}`,
      title: name,
      values: [
        { text: contact?.taxId ?? "", mono: true },
        { text: name },
        { text: contact?.province ?? "" },
        { text: SITUATION_LABEL[l.situation] ?? l.situation, copy: l.situation },
        { text: l.cadastralRef, mono: true },
        { amount: l.base },
        { amount: l.withholding },
      ],
      documentIds: l.documentIds,
    };
  });
  const paid = sumCents(r.paid);

  const result: ResultSummary = {
    label: t("taxes.rentals.result.totalWithholdings"),
    amount: r.withholding,
    verdict: t("taxes.rentals.result.informative"),
    tone: "neutral",
    detail:
      r.landlords.length === 0
        ? t("taxes.rentals.result.detail2")
        : t("taxes.rentals.result.base", {
            value: r.landlords.length === 1 ? "1 registro" : `${r.landlords.length} registros`,
            eUR: formatEUR(r.base),
          }),
  };

  return (
    <>
      <ResultPanel
        form="180"
        year={year}
        quarter={null}
        deadline={obligation("180", year, null).dueOn}
        today={today}
        result={result}
      />
      <QuarterCards
        form="115"
        year={year}
        today={today}
        values={r.paid}
        to={(q) => modelPath(RENTALS_PATH, { year, quarter: q })}
      />
      {paid !== r.withholding && (
        <Notice>
          {t("taxes.rentals.form180.withholdings", { eUR: formatEUR(paid), eUR2: formatEUR(r.withholding) })}
        </Notice>
      )}
      <UnusualRates ids={r.unusual.map((o) => o.id)} />
      <MissingProvinces books={books} perceptors={r.landlords} />
      <section aria-label={t("taxes.rentals.form180.ariaLabel")} className="flex flex-col gap-3">
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.rentals.form180.heading")}</h2>
        <RecordsTable
          label={t("taxes.rentals.form180.heading")}
          columns={LANDLORD_COLUMNS}
          rows={rows}
          books={books}
          empty={t("taxes.rentals.form180.information")}
        />
      </section>
      <FormInfo form="180" />
      <Assumptions
        items={[
          "Tiene en cuenta las facturas recibidas marcadas como alquiler de inmueble que llevan retención.",
          "Un registro por arrendador e inmueble: si el mismo arrendador te alquila varios, se separan por su referencia catastral.",
          "Supone que el alquiler se paga en dinero, no en especie.",
          "La situación del inmueble y la referencia catastral salen de cada factura; revísalas si están vacías.",
          "La provincia de cada proveedor es obligatoria.",
          onlyRecorded(),
        ]}
      />
    </>
  );
}

export function RentalsPage() {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const annual = period.quarter === null;

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          eyebrow={<ModuleBreadcrumb module="rentals" form={annual ? "180" : "115"} />}
          back={<TaxesBackLink />}
          title={t("taxes.rentals.rentalsPage.withholdings")}
          inline={
            <HelpTip side="bottom">
              {annual
                ? "Modelo 180: resumen anual de las retenciones de alquileres, por arrendador e inmueble."
                : "Modelo 115: la retención del alquiler de tu local u oficina, a ingresar en Hacienda."}
            </HelpTip>
          }
          actions={
            <>
              <FormSwitch
                value={annual ? "180" : "115"}
                onChange={(v) =>
                  setPeriod(v === "180" ? { year: period.year, quarter: null } : quarterOf(period.year, today))
                }
                options={[
                  { value: "115", label: "115 · Trimestral" },
                  { value: "180", label: "180 · Anual" },
                ]}
              />
              <PeriodSelect value={period} onChange={setPeriod} years={availableYears} today={today} />
            </>
          }
        />
        {period.quarter === null ? (
          <Form180 key={period.year} year={period.year} today={today} />
        ) : (
          <Form115 key={`${period.year}-${period.quarter}`} year={period.year} quarter={period.quarter} today={today} />
        )}
      </Page>
    </TooltipProvider>
  );
}
