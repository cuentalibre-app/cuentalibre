import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { SalesDocument } from "@cuentalibre/contracts";
import {
  claimRevision,
  countryOf,
  lateInterest,
  lateInterestRateTable,
  latePaymentDeadlineLaw,
  legalLateInterestNotice,
  legalLateInterestRate,
  SPAIN,
  toIsoDate,
  type Cents,
} from "@cuentalibre/core";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { HelpTip } from "@/components/page";
import { formatDate } from "@/lib/format";
import { Button } from "@cuentalibre/ui/components/button";
import { ClaimPanel } from "./late-claim";
import { salesStore, useSalesDocuments } from "./sales-store";
import { clientOf, documentTotals, displayStatus, rectifyingInvoicesOf } from "./sales-model";

export function LateInterest({ doc }: { doc: SalesDocument }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(!!doc.lateClaim);
  const documents = useSalesDocuments();
  if (
    !doc.lateClaim &&
    (doc.clientType === "consumer" ||
      doc.status !== "pending" ||
      (doc.dueOn && displayStatus(doc, new Date()) !== "overdue"))
  )
    return null;
  const unsupported =
    rectifyingInvoicesOf(doc.id, documents).length > 0 ||
    doc.series === "rectifying" ||
    doc.clientType === "publicAdministration" ||
    doc.operationType !== "national" ||
    countryOf(clientOf(doc)) !== SPAIN;
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="border-y border-border py-4 text-sm"
    >
      <summary className="cursor-pointer text-md font-semibold">
        {t("sales.lateInterest.title")} {/* Keep the tip from toggling the section */}
        <span className="align-middle" onClick={(event) => event.preventDefault()}>
          <HelpTip>{t("sales.lateInterest.scope")}</HelpTip>
        </span>
      </summary>
      {open && (
        <div className="mt-4 flex flex-col gap-5">
          {doc.lateClaim ? (
            <ClaimPanel doc={doc} claim={doc.lateClaim} unsupported={unsupported} />
          ) : unsupported ? (
            <p className="m-0">{t("sales.lateInterest.unsupported")}</p>
          ) : !doc.dueOn ? (
            <p className="m-0">
              {t("sales.lateInterest.noDueDate")}{" "}
              <a href={latePaymentDeadlineLaw} target="_blank" rel="noreferrer" className="underline">
                {t("sales.lateInterest.deadlineLaw")}
              </a>
            </p>
          ) : (
            <Estimate doc={doc} />
          )}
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
  const today = toIsoDate(new Date());
  const legal = legalLateInterestRate(today);
  const notice = legalLateInterestNotice(today);
  const result = lateInterest({
    ...doc,
    total: documentTotals(doc).total,
    today: new Date(),
    confirmedBusiness: confirmed,
    singleDeadline: confirmed,
    agreedRate: rate,
    includeRecovery: recovery,
  });
  const revision = claimRevision(result);
  const row = (label: ReactNode, value: Cents) => (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd className="m-0 amount whitespace-nowrap">{formatEUR(value)}</dd>
    </div>
  );
  return (
    <>
      <label className="flex items-start gap-2.5 leading-relaxed">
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
          <div className="flex flex-col gap-3">
            <label className="flex flex-wrap items-center justify-between gap-2">
              {t("sales.lateInterest.rate")}
              <input
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
                maxLength={12}
                inputMode="decimal"
                value={rate}
                onChange={(event) => setRate(event.target.value)}
                placeholder={legal === undefined ? t("sales.lateInterest.legal") : decimal(legal)}
                className="w-24 rounded-md border border-border bg-background px-2 py-1 text-right text-base"
              />
            </label>
            {!result.error && (
              <label className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={recovery}
                  onChange={(event) => setRecovery(event.target.checked)}
                  className="mt-1 shrink-0 accent-primary"
                />
                {t("sales.lateInterest.include")}
              </label>
            )}
          </div>
          {result.error ? (
            <p role="status" className="m-0">
              {t(`sales.lateInterest.${result.error}`, { date: result.date && formatDate(result.date) })}
            </p>
          ) : (
            <div className="flex flex-col gap-4 rounded-lg bg-muted p-4">
              <dl className="m-0 flex flex-col gap-2">
                <div className="mb-1 flex flex-wrap justify-between gap-1 text-muted-foreground">
                  <dt>{t("sales.lateInterest.asOf", { date: formatDate(result.asOf) })}</dt>
                  <dd className="m-0">{t("sales.lateInterest.days", { count: result.days })}</dd>
                </div>
                {row(t("sales.lateInterest.principal"), result.balance)}
                {row(t("sales.lateInterest.interest"), result.interest)}
                {row(t("sales.lateInterest.recovery"), result.recovery)}
                <div className="mt-1 border-t border-border pt-3 text-md font-semibold">
                  {row(t("sales.lateInterest.total"), result.estimated)}
                </div>
                <div className="text-muted-foreground">
                  {row(
                    <>
                      {t("sales.lateInterest.daily", { rate: percent(result.segments.at(-1)?.bps ?? 0) })}
                      {!rate.trim() && (
                        <HelpTip className="ml-1 align-[-0.3em]">
                          {t("sales.lateInterest.legalSource")}
                          <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                            {notice && (
                              <a href={notice} target="_blank" rel="noreferrer" className="underline">
                                {t("sales.lateInterest.notice")}
                              </a>
                            )}
                            <a href={lateInterestRateTable} target="_blank" rel="noreferrer" className="underline">
                              {t("sales.lateInterest.rateTable")}
                            </a>
                          </span>
                        </HelpTip>
                      )}
                    </>,
                    result.daily,
                  )}
                </div>
              </dl>
              <details>
                <summary className="cursor-pointer font-medium text-primary">
                  {t("sales.lateInterest.detail")}{" "}
                  <span className="align-middle" onClick={(event) => event.preventDefault()}>
                    <HelpTip>{t("sales.lateInterest.method")}</HelpTip>
                  </span>
                </summary>
                <div className="mt-3 flex flex-col gap-3">
                  {result.segments.map((s) => (
                    <div key={s.start} className="flex flex-col gap-0.5">
                      <div className="text-muted-foreground">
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
                </div>
              </details>
              {revision && (
                <Button
                  type="button"
                  onClick={() =>
                    salesStore.update(doc.id, {
                      lateClaim: { agreedRate: rate.trim(), revisions: [revision], entries: [] },
                    })
                  }
                >
                  {t("claim.register")}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
