import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { SalesDocument } from "@cuentalibre/contracts";
import {
  countryOf,
  lateInterest,
  lateInterestSources,
  legalLateInterestRate,
  SPAIN,
  toIsoDate,
  type Cents,
} from "@cuentalibre/core";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { formatDate } from "@/lib/format";
import { useSalesDocuments } from "./sales-store";
import { clientOf, documentTotals, displayStatus, rectifyingInvoicesOf } from "./sales-model";

export function LateInterest({ doc }: { doc: SalesDocument }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const documents = useSalesDocuments();
  if (
    doc.clientType === "consumer" ||
    doc.status !== "pending" ||
    (doc.dueOn && displayStatus(doc, new Date()) !== "overdue")
  )
    return null;
  const unsupported =
    rectifyingInvoicesOf(doc.id, documents).length > 0 ||
    doc.series === "rectifying" ||
    doc.clientType === "publicAdministration" ||
    doc.operationType !== "national" ||
    countryOf(clientOf(doc)) !== SPAIN;
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)} className="border-y border-border py-3 text-sm">
      <summary className="cursor-pointer text-md font-semibold">{t("sales.lateInterest.title")}</summary>
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          {unsupported ? (
            t("sales.lateInterest.unsupported")
          ) : !doc.dueOn ? (
            t("sales.lateInterest.deadline")
          ) : (
            <Estimate doc={doc} />
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
            {(["law", "history", "secondHalf2026"] as const).map((key) => (
              <a key={key} href={lateInterestSources[key]} target="_blank" rel="noreferrer" className="underline">
                {t(`sales.lateInterest.${key}`)}
              </a>
            ))}
          </div>
        </div>
      )}
    </details>
  );
}

const decimal = (bps: number) => (bps / 100).toFixed(2).replace(".", ",");
const percent = (bps: number) => decimal(bps) + " %";

function Estimate({ doc }: { doc: SalesDocument }) {
  const { t } = useTranslation();
  const [confirmed, setConfirmed] = useState(false);
  const [rate, setRate] = useState("");
  const [recovery, setRecovery] = useState(true);
  const legal = legalLateInterestRate(toIsoDate(new Date()));
  const result = lateInterest({
    ...doc,
    total: documentTotals(doc).total,
    today: new Date(),
    confirmedBusiness: confirmed,
    singleDeadline: confirmed,
    agreedRate: rate,
    includeRecovery: recovery,
  });
  const row = (label: string, value: Cents) => (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd className="m-0 amount whitespace-nowrap">{formatEUR(value)}</dd>
    </div>
  );
  return (
    <>
      <p className="m-0 text-muted-foreground">{t("sales.lateInterest.scope")}</p>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1 shrink-0 accent-primary"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        {t("sales.lateInterest.confirm", { date: formatDate(doc.dueOn!) })}
      </label>
      {confirmed && (
        <>
          <label className="flex flex-wrap items-center justify-between gap-2">
            {t("sales.lateInterest.rate")}
            <input
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
              inputMode="decimal"
              value={rate}
              onChange={(event) => setRate(event.target.value)}
              placeholder={legal === undefined ? t("sales.lateInterest.legal") : decimal(legal)}
              className="w-24 rounded-md border border-border bg-background px-2 py-1 text-right text-base"
            />
          </label>
          {result.error ? (
            <p role="status" className="m-0">
              {t(`sales.lateInterest.${result.error}`, { date: result.date && formatDate(result.date) })}
            </p>
          ) : (
            <>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={recovery}
                  onChange={(event) => setRecovery(event.target.checked)}
                  className="mt-1 shrink-0 accent-primary"
                />
                {t("sales.lateInterest.include")}
              </label>
              <dl className="m-0 flex flex-col gap-1">
                <div className="mb-1 flex flex-wrap justify-between gap-1 font-medium">
                  <dt>{t("sales.lateInterest.asOf", { date: formatDate(result.asOf) })}</dt>
                  <dd className="m-0">{t("sales.lateInterest.days", { count: result.days })}</dd>
                </div>
                {row(t("sales.lateInterest.principal"), result.balance)}
                {row(t("sales.lateInterest.interest"), result.interest)}
                {row(t("sales.lateInterest.recovery"), result.recovery)}
                <div className="mt-1 border-t border-border pt-2 font-semibold">
                  {row(t("sales.lateInterest.total"), result.estimated)}
                </div>
                <div className="text-muted-foreground">
                  {row(
                    t("sales.lateInterest.daily", { rate: percent(result.segments.at(-1)?.bps ?? 0) }),
                    result.daily,
                  )}
                </div>
              </dl>
              <details>
                <summary className="cursor-pointer font-medium text-primary">{t("sales.lateInterest.detail")}</summary>
                {result.segments.map((s) => (
                  <div key={s.start} className="mt-2 border-b border-border pb-2">
                    <div>
                      {formatDate(s.start)} – {formatDate(s.end)}
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-2 amount">
                      <span>
                        {formatEUR(s.principal)} × {percent(s.bps)} × {s.days}/{s.yearDays}
                      </span>
                      <strong>{formatEUR(s.interest)}</strong>
                    </div>
                  </div>
                ))}
                <p className="mb-0 text-muted-foreground">{t("sales.lateInterest.method")}</p>
              </details>
            </>
          )}
        </>
      )}
    </>
  );
}
