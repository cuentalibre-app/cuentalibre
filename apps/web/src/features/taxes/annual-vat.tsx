import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import {
  annualVatAdvance,
  annualVatBalance,
  annualVatCashCorrection,
  annualVatEligibility,
  annualVatOperation,
  annualVatOption,
  annualVatReferenceCutoff,
  annualVatSchedule,
  ANNUAL_VAT_LIMIT,
  cents,
  FIRST_ANNUAL_VAT_YEAR,
  toIsoDate,
  type AnnualVatApplicant,
} from "@cuentalibre/core";
import { Checkbox, Input } from "@cuentalibre/ui/components/input";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { useSettings } from "@/features/settings/settings-store";
import { useSalesDocuments } from "@/features/sales/sales-store";
import { KINDS } from "@/features/sales/sales-model";
import { formatDate, parseEuros } from "@/lib/format";
import { VatAmount } from "./vat-inputs";

function AnnualVatCheck({ year }: { year: number }) {
  const { t } = useTranslation();
  const { profile, tax } = useSettings();
  const documents = useSalesDocuments();
  const [startedOn, setStart] = useState("");
  const [turnover, setTurnover] = useState("");
  const [taxpayer, setTaxpayer] = useState<AnnualVatApplicant["taxpayer"]>(
    profile.kind === "selfEmployed" ? "individual" : "other",
  );
  const [regime, setRegime] = useState<AnnualVatApplicant["regime"]>(
    tax.vatRegime === "cashBasis" ? "cash" : tax.vatRegime === "simplified" ? "simplified" : "general",
  );
  const [monthly, setMonthly] = useState<AnnualVatApplicant["monthly"]>("no");
  const [current, setCurrent] = useState(false);
  const [transition, setTransition] = useState(false);
  const [waiver, setWaiver] = useState("");
  const [option, setOption] = useState("");
  const [domestic, setDomestic] = useState(true);
  const [imported, setImported] = useState(false);
  const [operation, setOperation] = useState<Parameters<typeof annualVatOperation>[1]>("general");
  const volume = parseEuros(turnover);
  const check = annualVatEligibility(year, {
    startedOn,
    turnover: volume ?? cents(0),
    regime,
    monthly,
    taxpayer,
    taxCurrentAccount: current,
    cashTransition: transition,
    waivedFrom: waiver ? Number(waiver) : undefined,
  });
  const ready = startedOn && (check.newActivity || (volume !== null && volume >= 0));
  const invoices = check.rectifyCashInvoices
    ? documents.filter((d) => d.kind === "invoice" && annualVatCashCorrection(d))
    : [];
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">{t("taxes.annualVat.check")}</summary>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <label>
          {t("taxes.annualVat.taxpayer")}
          <select
            className="block h-10 w-full min-w-0 rounded-md border border-border bg-background px-2"
            value={taxpayer}
            onChange={(e) => setTaxpayer(e.target.value as AnnualVatApplicant["taxpayer"])}
          >
            <option value="individual">{t("taxes.annualVat.individual")}</option>
            <option value="attributionIndividuals">{t("taxes.annualVat.attribution")}</option>
            <option value="other">{t("taxes.annualVat.other")}</option>
          </select>
        </label>
        <label>
          {t("taxes.annualVat.start")}
          <Input type="date" className="w-full min-w-0" value={startedOn} onChange={(e) => setStart(e.target.value)} />
        </label>
        {!check.newActivity && (
          <VatAmount
            label={t("taxes.annualVat.turnover", { year: year - 1 })}
            value={turnover}
            onChange={setTurnover}
          />
        )}
        <label>
          {t("taxes.annualVat.regime")}
          <select
            className="block h-10 w-full min-w-0 rounded-md border border-border bg-background px-2"
            value={regime}
            onChange={(e) => setRegime(e.target.value as AnnualVatApplicant["regime"])}
          >
            {(["general", "simplified", "group", "cash"] as const).map((key) => (
              <option key={key} value={key}>
                {t(`taxes.annualVat.${key}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("taxes.annualVat.monthly")}
          <select
            className="block h-10 w-full min-w-0 rounded-md border border-border bg-background px-2"
            value={monthly}
            onChange={(e) => setMonthly(e.target.value as AnnualVatApplicant["monthly"])}
          >
            <option value="no">{t("taxes.annualVat.no")}</option>
            <option value="refundRegisterOnly">{t("taxes.annualVat.register")}</option>
            <option value="other">{t("taxes.annualVat.monthlyOther")}</option>
          </select>
        </label>
        <label>
          {t("taxes.annualVat.waiver")}
          <Input
            type="number"
            min={FIRST_ANNUAL_VAT_YEAR}
            max={year}
            value={waiver}
            onChange={(e) => setWaiver(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2">
          <Checkbox checked={current} onChange={(e) => setCurrent(e.target.checked)} />
          {t("taxes.annualVat.account")}
        </label>
        {year === FIRST_ANNUAL_VAT_YEAR && regime === "cash" && (
          <label className="flex items-center gap-2">
            <Checkbox checked={transition} onChange={(e) => setTransition(e.target.checked)} />
            {t("taxes.annualVat.transition")}
          </label>
        )}
      </div>
      {ready && (
        <div className="mt-4 space-y-3">
          {!check.newActivity && (
            <div>
              {t("taxes.annualVat.limit", { volume: formatEUR(check.annualised), limit: formatEUR(ANNUAL_VAT_LIMIT) })}
            </div>
          )}
          <strong>{check.eligible ? t("taxes.annualVat.eligible") : t("taxes.annualVat.excluded")}</strong>
          {check.leavesMonthlyRegister && <div>{t("taxes.annualVat.leave")}</div>}
          {check.eligible && (
            <label className="block">
              {t("taxes.annualVat.option")}
              <Input type="date" className="max-w-52" value={option} onChange={(e) => setOption(e.target.value)} />
            </label>
          )}
          {check.eligible && option && (
            <div>
              {annualVatOption(year, option, option === startedOn)
                ? t("taxes.annualVat.inTime")
                : t("taxes.annualVat.late")}
            </div>
          )}
          {check.eligible && (
            <details>
              <summary className="cursor-pointer font-medium">{t("taxes.annualVat.operation")}</summary>
              <div className="mt-3 flex flex-col gap-3">
                <label className="flex items-center gap-2">
                  <Checkbox checked={domestic} onChange={(e) => setDomestic(e.target.checked)} />
                  {t("taxes.annualVat.domestic")}
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox checked={imported} onChange={(e) => setImported(e.target.checked)} />
                  {t("taxes.annualVat.imported")}
                </label>
                <label>
                  {t("taxes.annualVat.special")}
                  <select
                    className="block h-10 w-full min-w-0 rounded-md border border-border bg-background px-2"
                    value={operation}
                    onChange={(e) => setOperation(e.target.value as typeof operation)}
                  >
                    {(["general", "usedGoods", "investmentGold", "travel", "other"] as const).map((key) => (
                      <option key={key} value={key}>
                        {t(`taxes.annualVat.${key}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  {annualVatOperation(domestic, operation, imported)
                    ? t("taxes.annualVat.included")
                    : t("taxes.annualVat.outside")}
                </div>
              </div>
            </details>
          )}
          {check.rectifyCashInvoices && (
            <>
              <div>{t("taxes.annualVat.rectify")}</div>
              <ul>
                {invoices.map((d) => (
                  <li key={d.id}>
                    <Link to={`${KINDS.invoice.path}/${d.id}`}>
                      {d.number} · {formatDate(d.issuedOn)}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </details>
  );
}

export function AnnualVat({ year }: { year: number }) {
  const { t } = useTranslation();
  const [newActivity, setNewActivity] = useState(false);
  const [prior, setPrior] = useState("");
  const [liability, setLiability] = useState("");
  const [paid, setPaid] = useState<string[]>([]);
  const schedule = annualVatSchedule(year);
  if (!schedule) return null;
  const reference = parseEuros(prior);
  const advance = newActivity || reference !== null ? annualVatAdvance(newActivity, [reference ?? cents(0)]) : null;
  const payments = schedule.advances.map((_, i) => (paid[i] ? parseEuros(paid[i]!) : cents(0)));
  const gross = parseEuros(liability);
  const balance =
    gross !== null && payments.every((p): p is NonNullable<typeof p> => p !== null && p >= 0)
      ? annualVatBalance(gross, payments)
      : null;
  return (
    <section className="flex flex-col gap-4 surface p-4 text-sm">
      <h2 className="m-0 text-base font-semibold">{t("taxes.annualVat.title", { year })}</h2>
      <AnnualVatCheck year={year} />
      <details>
        <summary className="cursor-pointer font-medium">{t("taxes.annualVat.rules")}</summary>
        <div className="mt-2 space-y-2 text-muted-foreground">
          <div>{year === FIRST_ANNUAL_VAT_YEAR ? t("taxes.annualVat.march") : t("taxes.annualVat.december")}</div>
          <div>{t("taxes.annualVat.renew")}</div>
          <div>{t("taxes.annualVat.scope")}</div>
          <div>{t("taxes.annualVat.reference")}</div>
          <div>{t("taxes.annualVat.order")}</div>
        </div>
      </details>
      <label className="flex items-center gap-2">
        <Checkbox checked={newActivity} onChange={(e) => setNewActivity(e.target.checked)} />
        {t("taxes.annualVat.new")}
      </label>
      {!newActivity && (
        <VatAmount
          signed
          label={t("taxes.annualVat.prior", {
            year: year - 1,
            cutoff: formatDate(toIsoDate(annualVatReferenceCutoff(year))),
          })}
          value={prior}
          onChange={setPrior}
        />
      )}
      <div className="grid gap-3 md:grid-cols-3">
        {schedule.advances.map((date, i) => (
          <div key={i} className="flex min-w-0 flex-col gap-2 rounded-lg bg-muted p-3">
            <div className="flex flex-wrap justify-between gap-1">
              {formatDate(toIsoDate(date))}
              <strong className="amount">{advance === null ? "—" : formatEUR(advance)}</strong>
            </div>
            <VatAmount
              label={t("taxes.annualVat.paid")}
              value={paid[i] ?? ""}
              onChange={(value) => setPaid(schedule.advances.map((_, j) => (i === j ? value : (paid[j] ?? ""))))}
            />
          </div>
        ))}
      </div>
      <div>
        {t("taxes.annualVat.due", {
          from: formatDate(toIsoDate(schedule.opensOn)),
          to: formatDate(toIsoDate(schedule.dueOn)),
        })}
      </div>
      <VatAmount signed label={t("taxes.annualVat.liability")} value={liability} onChange={setLiability} />
      {balance !== null && (
        <div className="flex flex-wrap justify-between gap-2 font-semibold">
          {balance < 0 ? t("taxes.annualVat.credit") : t("taxes.annualVat.balance")}
          <span className="amount">{formatEUR(balance)}</span>
        </div>
      )}
    </section>
  );
}
