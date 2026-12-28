import { useTranslation } from "react-i18next";
import { useMemo, useState } from "react";
import { Checkbox, Input } from "@cuentalibre/ui/components/input";
import { parseEuros } from "@/lib/format";
import { VatAmount } from "./vat-inputs";
import { Link } from "react-router";
import {
  annualVolume303,
  FIRST_ANNUAL_VAT_YEAR,
  DIRECT_DEBIT_YEAR_303,
  cancelDebits303,
  cents,
  file303,
  file390,
  filingDeadline,
  FIRST_YEAR_303,
  FIRST_YEAR_390,
  isInPeriod,
  model303,
  model347,
  model390,
  vatReturns,
  type Annual303,
  type Period,
  type Quarter,
} from "@cuentalibre/core";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { HelpTip, Notice as PageNotice, Page, PageHeader } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { deductible, PURCHASE_OPERATION_TYPES, purchaseTotals, supplierOf } from "@/features/purchases/purchases-model";
import { usePurchaseInvoices } from "@/features/purchases/purchases-store";
import { PURCHASES_PATH } from "@/features/purchases/purchases-model";
import { clientOf, documentTotals, KINDS, OPERATION_TYPES } from "@/features/sales/sales-model";
import { useSalesDocuments } from "@/features/sales/sales-store";
import { useSettings } from "@/features/settings/settings-store";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { usePartyBooks } from "./party-operations";
import { useTaxBooks } from "./tax-books";
import {
  Assumptions,
  DocumentsPanel,
  EmptyBoxesToggle,
  FormAnswers,
  FormSections,
  FormSwitch,
  ResultPanel,
  useAeatFile,
  useEditable,
  type DocumentGroup,
  type ResultSummary,
} from "./tax-form";
import {
  activityScope,
  activities390,
  answers303,
  answers390,
  layout303,
  layout303Annual,
  layout390,
  modelPath,
  onlyRecorded,
  PERCENT_BOXES_303,
  quarterOf,
  VAT_PATH,
  CALENDAR_PATH,
} from "./taxes-model";
import { FormInfo } from "./form-info";
import { ModuleBreadcrumb, TaxesBackLink } from "./tax-intro";

const SALES_OPERATION = new Map(OPERATION_TYPES.map((o) => [o.value, o]));
const PURCHASE_OPERATION = new Map(PURCHASE_OPERATION_TYPES.map((o) => [o.value, o]));

function useVatDocuments(period: Period): DocumentGroup[] {
  const { t } = useTranslation();
  const documents = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  return useMemo(() => {
    const issued = documents
      .filter((d) => d.kind === "invoice" && isInPeriod(d.issuedOn, period))
      .sort((a, b) => a.issuedOn.localeCompare(b.issuedOn))
      .map((d) => {
        const totals = documentTotals(d);
        return {
          id: d.id,
          to: `${KINDS.invoice.path}/${d.id}`,
          date: d.issuedOn,
          number: d.number ?? "",
          contact: clientOf(d).name,
          tag:
            d.series === "rectifying" ? t("taxes.vat.issued.corrective") : SALES_OPERATION.get(d.operationType)?.label,
          amounts: [totals.base, totals.vat],
        };
      });
    const received = purchases
      .filter((p) => isInPeriod(p.bookedOn, period))
      .sort((a, b) => a.bookedOn.localeCompare(b.bookedOn))
      .map((p) => ({
        id: p.id,
        to: `${PURCHASES_PATH}/${p.id}`,
        date: p.bookedOn,
        number: p.number,
        contact: supplierOf(p).name,
        tag: p.rectifiesId ? t("taxes.vat.creditNote") : PURCHASE_OPERATION.get(p.operationType)?.label,
        amounts: [purchaseTotals(p).base, deductible(p).vat],
      }));
    return [
      {
        key: "issued",
        label: t("taxes.vat.vatDocuments.issuedLabel"),
        columns: [t("common.base"), t("common.vat")],
        rows: issued,
        empty: t("taxes.vat.vatDocuments.issuedEmpty"),
      },
      {
        key: "received",
        label: t("taxes.vat.vatDocuments.receivedLabel"),
        columns: [t("common.base"), t("common.deductibleVat")],
        rows: received,
        empty: t("taxes.vat.vatDocuments.receivedEmpty"),
      },
    ];
  }, [t, documents, purchases, period]);
}

function Vat303({ year, quarter, today }: { year: number; quarter: Quarter; today: Date }) {
  const { t } = useTranslation();
  const books = useTaxBooks();
  const party = usePartyBooks();
  const { tax } = useSettings();
  const [showEmpty, setShowEmpty] = useState(false);
  const [refund, setRefund] = useState(false);
  const [exempt, setExempt] = useState(false);

  const computed = useMemo(() => vatReturns(books, year)[quarter - 1]!, [books, year, quarter]);
  // Box 110 can be corrected; the page remounts per period, so the correction doesn't carry over
  const [carry, carryBox] = useEditable(cents(computed.boxes["110"]!));
  const ordinary = useMemo(() => model303(books, year, quarter, carry), [books, year, quarter, carry]);
  const [cancel, setCancel] = useState(false);
  const [receipt, setReceipt] = useState("");
  const [previous, setPrevious] = useState("");
  const [fuel, setFuel] = useState("0");
  const [debits, setDebits] = useState("");
  const amounts = [previous, fuel, debits].map(parseEuros);
  const cancellation = cancel
    ? {
        receipt,
        previous69: amounts[0] ?? cents(0),
        previous112: amounts[1] ?? cents(0),
        outstandingDebits: amounts[2] ?? cents(0),
      }
    : undefined;
  const adjusted = cancellation && cancelDebits303(ordinary.boxes, cancellation);
  const invalid = adjusted !== undefined && (!adjusted.valid || amounts.includes(null));
  const r = adjusted && !invalid ? { ...ordinary, boxes: adjusted.boxes, result: adjusted.result } : ordinary;
  const documents = useVatDocuments({ year, quarter });

  // Filers exempt from form 390 sum up the year in the last 303
  const annual = useMemo((): Annual303 | null => {
    if (quarter !== 4 || !exempt) return null;
    return {
      activities: tax.activities,
      thirdParties: model347(party.ops, year, party.excludedFrom347).declared.length > 0,
      boxes: annualVolume303(books, year),
    };
  }, [quarter, exempt, tax.activities, party, books, year]);

  const aeatFile = useAeatFile("303", year, quarter, (filer) =>
    file303(
      {
        year,
        quarter,
        cancellation,
        boxes: r.boxes,
        result: r.result,
        hasActivity: r.hasActivity,
        refund: quarter === 4 && refund,
        cashBasis: tax.vatRegime === "cashBasis",
        annual,
      },
      filer,
    ),
  );
  const file = {
    ...aeatFile,
    missing: invalid
      ? t("taxes.debit303.invalid")
      : tax.vatRegime === "simplified"
        ? t("taxes.vat.file.fileRegime")
        : year < FIRST_YEAR_303
          ? t("taxes.vat.file.file", { FIRST_YEAR_303 })
          : aeatFile.missing,
  };

  const negative = r.result < 0;
  const result: ResultSummary = {
    label: t("taxes.vat.result.label"),
    amount: cents(Math.abs(r.result)),
    verdict: !negative
      ? r.result > 0
        ? t("taxes.vat.result.pay")
        : r.hasActivity
          ? t("taxes.vat.result.verdict")
          : t("taxes.vat.result.withoutActivity")
      : quarter === 4 && refund
        ? t("taxes.vat.result.verdict2")
        : t("taxes.vat.result.offset"),
    tone: r.result > 0 ? "danger" : negative ? "success" : "neutral",
    detail: negative
      ? quarter === 4
        ? refund
          ? t("taxes.vat.result.amount")
          : t("taxes.vat.result.detail")
        : t("taxes.vat.result.quarters")
      : r.boxes["78"]! > 0
        ? t("taxes.vat.result.quarters2", { eUR: formatEUR(cents(r.boxes["78"]!)) })
        : undefined,
  };

  return (
    <>
      {year >= FIRST_ANNUAL_VAT_YEAR && (
        <Link className="text-sm text-primary" to={CALENDAR_PATH}>
          {t("taxes.annualVat.link")}
        </Link>
      )}
      {year >= DIRECT_DEBIT_YEAR_303 && (
        <section className="flex flex-col gap-3 surface p-4 text-sm">
          <label className="flex items-center gap-2 font-medium">
            <Checkbox checked={cancel} onChange={(e) => setCancel(e.target.checked)} />
            {t("taxes.debit303.cancel")}
          </label>
          {cancel && (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                <label>
                  {t("taxes.debit303.receipt")}
                  <Input value={receipt} maxLength={13} onChange={(e) => setReceipt(e.target.value)} />
                </label>
                <VatAmount label={t("taxes.debit303.previous")} value={previous} onChange={setPrevious} signed />
                <VatAmount label={t("taxes.debit303.fuel")} value={fuel} onChange={setFuel} />
                <VatAmount label={t("taxes.debit303.debits")} value={debits} onChange={setDebits} />
              </div>
              {invalid ? (
                <PageNotice tone="warning">{t("taxes.debit303.invalid")}</PageNotice>
              ) : (
                adjusted &&
                cancellation && (
                  <div>
                    {t("taxes.debit303.formula", {
                      a: formatEUR(adjusted.previous),
                      b: formatEUR(cancellation.outstandingDebits),
                      value: formatEUR(cents(adjusted.boxes["70"]!)),
                    })}
                  </div>
                )
              )}
            </>
          )}
        </section>
      )}
      <ResultPanel
        form="303"
        year={year}
        quarter={quarter}
        deadline={filingDeadline(year, quarter)}
        today={today}
        result={result}
        file={file}
        extra={
          negative &&
          quarter === 4 && (
            <div className="mt-2">
              <FormSwitch
                value={refund ? "refund" : "offset"}
                onChange={(v) => setRefund(v === "refund")}
                options={[
                  { value: "offset", label: t("taxes.vat.vat303.offset") },
                  { value: "refund", label: t("taxes.vat.vat303.refund") },
                ]}
              />
            </div>
          )
        }
      />
      {r.unmappedBase !== 0 && (
        <PageNotice tone="warning">{t("taxes.vat.vat303.baseTypesVat", { eUR: formatEUR(r.unmappedBase) })}</PageNotice>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.vat.vat303.boxesForm")}</h2>
        <EmptyBoxesToggle checked={showEmpty} onChange={setShowEmpty} />
      </div>
      <FormAnswers
        title={t("taxes.vat.vat303.identification")}
        rows={answers303(
          tax,
          quarter === 4
            ? {
                control: (
                  <SegmentedControl
                    label={t("taxes.vat.vat303.form")}
                    value={exempt ? "yes" : "no"}
                    onChange={(v) => setExempt(v === "yes")}
                    options={[
                      { value: "no", label: "NO" },
                      { value: "yes", label: "SÍ" },
                    ]}
                  />
                ),
                volume: annual ? annual.boxes["88"]! : null,
              }
            : undefined,
        )}
      />
      <FormSections
        sections={layout303(!!adjusted && !invalid)}
        boxes={r.boxes}
        percentBoxes={PERCENT_BOXES_303}
        showEmpty={showEmpty}
        editable={{ "110": carryBox }}
      />
      {annual && (
        <>
          <FormAnswers
            title={t("taxes.vat.vat303.information")}
            rows={[
              ...activities390(tax),
              {
                label: t("taxes.vat.answers.thirdParties"),
                answer: annual.thirdParties ? t("taxes.vat.answers.check") : t("taxes.vat.answers.leaveUnchecked"),
                box: "D",
              },
              { label: t("taxes.vat.answers.territory"), answer: "100 %", box: "107" },
            ]}
          />
          <FormSections sections={layout303Annual()} boxes={annual.boxes} showEmpty={showEmpty} />
        </>
      )}
      <DocumentsPanel title={t("taxes.vat.vat303.documentsQuarter")} groups={documents} />
      <FormInfo form="303" />
      <Assumptions
        items={[
          t("taxes.assumptions.303.accrual"),
          t("taxes.assumptions.303.noProrata"),
          activityScope(),
          onlyRecorded(),
          t("taxes.assumptions.303.no390"),
          t("taxes.assumptions.303.reverseCharge"),
          t("taxes.assumptions.303.imputation"),
          cancel ? t("taxes.debit303.scope") : t("taxes.assumptions.303.singleReturn"),
        ]}
      />
    </>
  );
}

function Vat390({ year, today }: { year: number; today: Date }) {
  const { t } = useTranslation();
  const books = useTaxBooks();
  const party = usePartyBooks();
  const { tax } = useSettings();
  const [showEmpty, setShowEmpty] = useState(false);
  const r = useMemo(() => model390(books, year), [books, year]);
  const documents = useVatDocuments({ year, quarter: null });
  const thirdParties = useMemo(
    () => model347(party.ops, year, party.excludedFrom347).declared.length > 0,
    [party, year],
  );

  const aeatFile = useAeatFile("390", year, null, (filer) =>
    file390(
      { year, boxes: r.boxes, activities: tax.activities, thirdParties, cashBasis: tax.vatRegime === "cashBasis" },
      filer,
    ),
  );
  const file = {
    ...aeatFile,
    missing:
      tax.vatRegime === "simplified"
        ? t("taxes.vat.file.fileRegime2")
        : year < FIRST_YEAR_390
          ? t("taxes.vat.file.file2", { FIRST_YEAR_390 })
          : tax.activities.length === 0
            ? t("taxes.vat.file.fileActivity")
            : aeatFile.missing,
  };

  const result: ResultSummary = {
    label: t("taxes.vat.result.annual"),
    amount: r.result,
    verdict: t("taxes.vat.result.informative"),
    tone: "neutral",
    detail: t("taxes.vat.result.detail2", { eUR: formatEUR(cents(r.boxes["95"]!)) }),
  };

  return (
    <>
      <ResultPanel
        form="390"
        year={year}
        quarter={null}
        deadline={filingDeadline(year, null)}
        today={today}
        result={result}
        file={file}
      />
      <section
        aria-label={t("taxes.vat.vat390.ariaLabel")}
        className="grid grid-cols-2 gap-3 lg:gap-4 @5xl:grid-cols-4"
      >
        {r.quarters.map((q, i) => (
          <Link
            key={i}
            to={modelPath(VAT_PATH, { year, quarter: (i + 1) as Quarter })}
            className="flex flex-col gap-1 surface p-4 text-foreground no-underline transition-colors duration-150 hover:bg-muted"
          >
            <span className="text-sm text-muted-foreground">{t("taxes.vat.vat390.message", { value: i + 1 })}</span>
            <span className="amount text-lg font-semibold">{formatEUR(q)}</span>
            <span className="text-xs text-muted-foreground">
              {q > 0 ? t("taxes.vat.vat390.pay") : q < 0 ? t("taxes.vat.vat390.offset") : t("taxes.vat.vat390.without")}
            </span>
          </Link>
        ))}
      </section>
      {r.unmappedBase !== 0 && (
        <PageNotice tone="warning">{t("taxes.vat.vat390.baseTypesVat", { eUR: formatEUR(r.unmappedBase) })}</PageNotice>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("taxes.vat.vat390.boxesForm")}</h2>
        <EmptyBoxesToggle checked={showEmpty} onChange={setShowEmpty} />
      </div>
      <FormAnswers title={t("taxes.vat.vat390.title")} rows={answers390(tax)} />
      <FormAnswers
        title={t("taxes.vat.vat390.detailsActivities")}
        rows={[
          ...activities390(tax),
          {
            label: t("taxes.vat.answers.thirdParties"),
            answer: thirdParties ? t("taxes.vat.answers.check") : t("taxes.vat.answers.leaveUnchecked"),
            box: "D",
          },
        ]}
        note={t("taxes.vat.activityOrder")}
      />
      <FormSections sections={layout390()} boxes={r.boxes} showEmpty={showEmpty} />
      <DocumentsPanel title={t("taxes.vat.vat390.documents")} groups={documents} />
      <FormInfo form="390" />
      <Assumptions
        items={[
          t("taxes.assumptions.390.wholeYear"),
          t("taxes.assumptions.390.intraEuGoods"),
          t("taxes.assumptions.390.completeAtAeat"),
          t("taxes.assumptions.390.no390"),
          t("taxes.assumptions.390.review303"),
          t("taxes.assumptions.390.activityOrder"),
          t("taxes.assumptions.390.jointTaxation"),
          activityScope(),
          onlyRecorded(),
        ]}
      />
    </>
  );
}

export function VatPage() {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const annual = period.quarter === null;

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          eyebrow={<ModuleBreadcrumb module="vat" form={annual ? "390" : "303"} />}
          back={<TaxesBackLink />}
          title={t("common.vat")}
          inline={
            <HelpTip side="bottom">{annual ? t("taxes.vat.vatPage.help390") : t("taxes.vat.vatPage.help303")}</HelpTip>
          }
          actions={
            <>
              <FormSwitch
                value={annual ? "390" : "303"}
                onChange={(v) =>
                  setPeriod(v === "390" ? { year: period.year, quarter: null } : quarterOf(period.year, today))
                }
                options={[
                  { value: "303", label: "303 · Trimestral" },
                  { value: "390", label: "390 · Anual" },
                ]}
              />
              <PeriodSelect value={period} onChange={setPeriod} years={availableYears} today={today} />
            </>
          }
        />
        {period.quarter === null ? (
          <Vat390 key={period.year} year={period.year} today={today} />
        ) : (
          <Vat303 key={`${period.year}-${period.quarter}`} year={period.year} quarter={period.quarter} today={today} />
        )}
      </Page>
    </TooltipProvider>
  );
}
