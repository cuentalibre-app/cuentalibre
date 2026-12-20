import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { SalesDocument } from "@cuentalibre/contracts";
import { addDays, collectionSummary, countryOf, SPAIN, toIsoDate, type Cents } from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import { Textarea, Checkbox } from "@cuentalibre/ui/components/input";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { HelpTip } from "@/components/page";
import { copyText } from "@/lib/clipboard";
import { formatDate } from "@/lib/format";
import { clientOf, documentTotals, KINDS } from "@/features/sales/sales-model";

export function ClientCollections({
  sales,
  clientId,
  today,
}: {
  sales: SalesDocument[];
  clientId: string;
  today: Date;
}) {
  const { t } = useTranslation();
  const invoices = sales.filter((d) => d.kind === "invoice" && d.clientId === clientId);
  const corrected = new Set(sales.filter((d) => d.kind === "invoice" && d.rectifiesId).map((d) => d.rectifiesId));
  const summary = collectionSummary(
    invoices.map((d) => ({
      id: d.id,
      number: d.number,
      issuedOn: d.issuedOn,
      dueOn: d.dueOn,
      clientType: d.clientType,
      payments: d.payments,
      total: documentTotals(d).total,
      paid: d.status === "paid",
      supported:
        d.series !== "rectifying" &&
        !corrected.has(d.id) &&
        d.operationType === "national" &&
        countryOf(clientOf(d)) === SPAIN,
      corrected: d.series === "rectifying" || corrected.has(d.id),
    })),
    today,
  );
  const asOf = toIsoDate(today);
  const metric = (label: string, value: string | number) => (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 amount font-semibold">{value}</dd>
    </div>
  );
  if (!invoices.length) return null;
  return (
    <section className="flex flex-col gap-4 surface p-5 text-sm">
      <h2 className="m-0 flex items-center gap-2 text-md font-semibold">
        {t("collections.title")}
        <HelpTip>{t("collections.help")}</HelpTip>
      </h2>
      <dl className="m-0 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {metric(t("collections.pending"), summary.pending)}
        {metric(t("collections.overdue"), summary.overdue.length)}
        {metric(t("collections.balance"), formatEUR(summary.principal))}
        {metric(
          t("collections.average"),
          summary.average === null ? "—" : t("collections.days", { count: summary.average }),
        )}
        {metric(t("collections.interest"), summary.estimatedCount ? formatEUR(summary.interest) : "—")}
        {metric(t("collections.costs"), summary.estimatedCount ? formatEUR(summary.recovery) : "—")}
      </dl>
      {summary.overdue.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-1 text-muted-foreground">
            {t("collections.coverage", {
              estimated: summary.estimatedCount,
              total: summary.overdue.length,
              date: formatDate(asOf),
            })}
            <HelpTip>{t("collections.scope")}</HelpTip>
          </div>
          {summary.overdue.map(({ invoice, balance, estimate }) => (
            <div key={invoice.id} className="flex flex-col gap-2 border-t border-divider pt-3">
              <div className="flex items-center justify-between gap-2">
                <Link className="wrap-anywhere underline" to={KINDS.invoice.path + "/" + invoice.id}>
                  {invoice.number}
                </Link>
                <span className="amount font-semibold">{formatEUR(balance)}</span>
              </div>
              <div className="text-muted-foreground">{t("collections.due", { date: formatDate(invoice.dueOn!) })}</div>
              {invoice.corrected || invoice.dueOn! < invoice.issuedOn ? (
                <span>{t("collections.review")}</span>
              ) : (
                <Reminder
                  key={[invoice.number, invoice.dueOn, balance, estimate?.interest].join("/")}
                  number={invoice.number!}
                  due={invoice.dueOn!}
                  balance={balance}
                  asOf={asOf}
                  estimate={estimate}
                />
              )}
            </div>
          ))}
        </div>
      )}
      {summary.history.length > 0 && (
        <details className="border-t border-divider pt-3">
          <summary className="cursor-pointer font-semibold">{t("collections.history")}</summary>
          {summary.history.map(({ invoice, date, amount }, i) => (
            <div key={i} className="mt-2 flex items-center justify-between gap-2">
              <span>{formatDate(date)}</span>
              <Link className="wrap-anywhere underline" to={KINDS.invoice.path + "/" + invoice.id}>
                {invoice.number}
              </Link>
              <span className="amount whitespace-nowrap">{formatEUR(amount)}</span>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

function Reminder({
  number,
  due,
  balance,
  asOf,
  estimate,
}: {
  number: string;
  due: string;
  balance: Cents;
  asOf: string;
  estimate?: { interest: Cents; recovery: Cents };
}) {
  const { t } = useTranslation();
  const [stage, setStage] = useState<"friendly" | "second" | "formal">("friendly");
  const [confirmed, setConfirmed] = useState(false);
  const [costs, setCosts] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const breakdown =
    estimate && confirmed && stage !== "friendly"
      ? t("collections.breakdown", { date: formatDate(asOf), interest: formatEUR(estimate.interest) }) +
        (costs ? t("collections.fee", { amount: formatEUR(estimate.recovery) }) : "")
      : "";
  const text = t(`collections.${stage}Text`, {
    number,
    due: formatDate(due),
    balance: formatEUR(balance),
    breakdown,
    deadline: formatDate(addDays(asOf, 7)),
  });
  return (
    <details>
      <summary className="cursor-pointer font-medium text-primary">{t("collections.prepare")}</summary>
      <div className="mt-3 flex flex-col gap-3">
        {draft === null ? (
          <>
            {(["friendly", "second", "formal"] as const).map((s) => (
              <label key={s} className="flex items-center gap-2">
                <input type="radio" className="accent-primary" checked={stage === s} onChange={() => setStage(s)} />
                {t(`collections.${s}`)}
              </label>
            ))}
            {stage !== "friendly" && estimate && (
              <>
                <label className="flex items-start gap-2">
                  <Checkbox
                    checked={confirmed}
                    onChange={(e) => {
                      setConfirmed(e.target.checked);
                      setCosts(false);
                    }}
                  />
                  {t("collections.confirm", { interest: formatEUR(estimate.interest) })}
                </label>
                {confirmed && (
                  <label className="flex items-start gap-2">
                    <Checkbox checked={costs} onChange={(e) => setCosts(e.target.checked)} />
                    {t("sales.lateInterest.include")}
                  </label>
                )}
              </>
            )}
            <Button
              size="sm"
              className="self-start"
              onClick={() => {
                setDraft(text);
                setCopied(null);
              }}
            >
              {t("collections.edit")}
            </Button>
          </>
        ) : (
          <>
            <Textarea
              rows={9}
              aria-label={t("collections.prepare")}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setCopied(null);
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={!draft.trim()} onClick={async () => setCopied(await copyText(draft))}>
                {t(copied ? "collections.copied" : "collections.copy")}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setDraft(null)}>
                {t("collections.discard")}
              </Button>
            </div>
            {copied === false && <span role="alert">{t("collections.failed")}</span>}
          </>
        )}
      </div>
    </details>
  );
}
