import { useTranslation } from "react-i18next";
import { type InstallmentFacts, type Quarter, type Model130 } from "@cuentalibre/core";
import { Input } from "@cuentalibre/ui/components/input";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { parseDecimal, parseEuros } from "@/lib/format";
import { installmentDrafts } from "./tax-books";

type Fields = Record<string, string>;

function parseFacts(fields: Fields): InstallmentFacts {
  const money = (key: string) => parseEuros(fields[key] ?? "") ?? undefined;
  const rate = (key: string) => {
    const value = parseDecimal(fields[key] ?? "");
    return value !== null && value >= 0 && value <= 100 ? value : undefined;
  };
  const turnover = money("turnover");
  const professional = (suffix: string) => {
    const income = money("income" + suffix);
    const subject = money("subject" + suffix);
    if (income !== undefined && subject !== undefined && subject >= 0 && subject <= income) return { income, subject };
  };
  return {
    noActivity: !!fields.noActivity,
    reference:
      turnover === undefined || turnover < 0
        ? undefined
        : {
            turnover,
            startedOn: fields.startedOn || undefined,
            differential: money("differential"),
            paid: money("paid"),
            net: money("net"),
            state: rate("state"),
            regional: rate("regional"),
          },
    territorialDeduction: !!fields.territorial,
    elected: !!fields.elected,
    professional: professional(""),
    opening: fields.opening
      ? { 1: professional("1"), 2: professional("2"), 3: professional("3"), 4: professional("4") }
      : undefined,
  };
}

export function InstallmentInputs({
  year,
  quarter,
  rules,
}: {
  year: number;
  quarter: Quarter;
  rules: Model130["rules"];
}) {
  const { t } = useTranslation();
  const drafts = installmentDrafts.use();
  const draft = drafts[year];
  const fields = draft?.fields ?? {};
  const update = (key: string, value: string) => {
    const next = { ...fields, [key]: value };
    installmentDrafts.set({ ...drafts, [year]: { fields: next, facts: parseFacts(next) } });
  };
  const check = (key: string, label: string) => (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        className="mt-1 shrink-0 accent-primary"
        checked={!!fields[key]}
        onChange={(e) => update(key, e.target.checked ? "yes" : "")}
      />
      {label}
    </label>
  );
  const field = (key: string, label: string) => (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      {label}
      <Input
        inputMode="decimal"
        value={fields[key] ?? ""}
        onChange={(e) => update(key, e.target.value)}
        aria-invalid={(!!fields[key] && parseDecimal(fields[key]) === null) || undefined}
      />
    </label>
  );
  const reset = () => {
    const next = { ...drafts };
    delete next[year];
    installmentDrafts.set(next);
  };
  const ref = rules.referenceYear;
  const prior = draft?.facts.reference;
  const missing = !draft?.facts.noActivity && !prior;
  const incomplete =
    !draft?.facts.noActivity && prior && (prior.paid === undefined || prior.differential === undefined);
  const reminder = missing
    ? t("installments.unknown", { year: ref })
    : incomplete
      ? t("installments.check", { year: ref })
      : null;
  const suffix = fields.opening ? String(quarter) : "";
  return (
    <div className="min-w-0 surface p-4">
      <details>
        <summary className="cursor-pointer font-semibold">{t("installments.title", { year })}</summary>
        <div className="mt-4 flex flex-col gap-4">
          <p className="m-0 text-sm text-muted-foreground">{t("installments.scope", { year: ref })}</p>
          {check("noActivity", t("installments.none", { year: ref }))}
          {!fields.noActivity && (
            <div className="grid gap-3 sm:grid-cols-2">
              {field("turnover", t("installments.turnover"))}
              <label className="flex min-w-0 flex-col gap-1 text-sm">
                {t("installments.start", { year: ref })}
                <Input
                  type="date"
                  min={ref + "-01-01"}
                  max={ref + "-12-31"}
                  value={fields.startedOn ?? ""}
                  onChange={(e) => update("startedOn", e.target.value)}
                />
              </label>
              {field("differential", t("installments.differential"))}
              {field("paid", t("installments.paid"))}
            </div>
          )}
          {check("territorial", t("installments.territorial"))}
          <details>
            <summary className="cursor-pointer text-sm font-medium">{t("installments.professional")}</summary>
            <div className="mt-3 flex flex-col gap-3">
              {check("opening", t("installments.opening", { year }))}
              <div className="grid gap-3 sm:grid-cols-2">
                {field(
                  "income" + suffix,
                  t("installments.income", {
                    period: fields.opening ? t("installments.period", { year, quarter }) : year - 1,
                  }),
                )}
                {field("subject" + suffix, t("installments.subject"))}
              </div>
            </div>
          </details>
          {rules.eligible && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {field("net", t("installments.net", { year: ref }))}
                {field("state", t("installments.state"))}
                {field("regional", t("installments.regional"))}
              </div>
              {rules.optional === null ? (
                t("installments.rates")
              ) : (
                <>
                  <span className="text-sm">{t("installments.preview", { amount: formatEUR(rules.optional) })}</span>
                  {check("elected", t("installments.elected", { year }))}
                </>
              )}
            </>
          )}
          <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer">{t("installments.conditions")}</summary>
            <p>{t("installments.criteria")}</p>
            <p>{t("installments.census")}</p>
            <p>{t("installments.charge")}</p>
          </details>
          {draft && (
            <button
              type="button"
              className="cursor-pointer self-start text-sm text-muted-foreground underline"
              onClick={reset}
            >
              {t("installments.reset")}
            </button>
          )}
        </div>
      </details>
      {rules.method === "ordinary" && reminder && <p className="mt-2 mb-0 text-sm text-muted-foreground">{reminder}</p>}
    </div>
  );
}
