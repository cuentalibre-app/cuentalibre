import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  asksHighTurnover,
  cents,
  hasHighTurnover,
  INSTALLMENT_REFORM_YEAR,
  installmentReferenceYear,
  type InstallmentMethod,
  type InstallmentSetup,
} from "@cuentalibre/core";
import type { TaxSetup } from "@cuentalibre/contracts";
import { Input } from "@cuentalibre/ui/components/input";
import { Field, GroupedSelect, Section } from "@/features/sales/form-fields";
import { useTaxBooks } from "@/features/taxes/tax-books";
import { formatEurosInput, parseEuros } from "@/lib/format";

/** How the IRPF installments of each year are paid, from 2027 (RDL 43/2026). */
export function InstallmentsSection({
  value = {},
  onChange,
}: {
  value: TaxSetup["installments"];
  onChange: (value: TaxSetup["installments"]) => void;
}) {
  const { t } = useTranslation();
  const books = useTaxBooks();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(Math.max(INSTALLMENT_REFORM_YEAR, thisYear));
  // Up to the next one, whose method is chosen in December
  const years = Array.from({ length: thisYear + 2 - INSTALLMENT_REFORM_YEAR }, (_, i) => String(thisYear + 1 - i));

  const setup: InstallmentSetup = value[year] ?? { method: "filed", amount: cents(0) };
  const save = (changes: Partial<InstallmentSetup>) => onChange({ ...value, [year]: { ...setup, ...changes } });
  const reference = installmentReferenceYear(year);

  return (
    <Section title={t("installments.title", { year })} index={1}>
      <div className="grid gap-4 md:grid-cols-3">
        {years.length > 1 && (
          <Field label={t("installments.year")}>
            {(p) => (
              <GroupedSelect
                {...p}
                value={String(year)}
                onChange={(v) => setYear(Number(v))}
                groups={[{ options: years.map((y) => ({ value: y, label: y })) }]}
              />
            )}
          </Field>
        )}
        <Field label={t("installments.method")} help={t("installments.methodHelp")}>
          {(p) => (
            <GroupedSelect
              {...p}
              value={setup.method}
              onChange={(v) => save({ method: v as InstallmentMethod })}
              groups={[
                {
                  options: [
                    { value: "filed", label: t("installments.filed") },
                    { value: "exempt", label: t("installments.exemptOption") },
                    { value: "automatic", label: t("installments.automaticOption") },
                  ],
                },
              ]}
            />
          )}
        </Field>
        {setup.method === "filed" && asksHighTurnover(books, year, setup) && (
          <Field label={t("installments.turnover", { reference })} help={t("installments.turnoverHelp", { reference })}>
            {(p) => (
              <GroupedSelect
                {...p}
                value={hasHighTurnover(books, year, setup) ? "yes" : "no"}
                onChange={(v) => save({ highTurnover: v === "yes" })}
                groups={[
                  {
                    options: [
                      { value: "no", label: t("installments.no") },
                      { value: "yes", label: t("installments.yes") },
                    ],
                  },
                ]}
              />
            )}
          </Field>
        )}
        {setup.method === "automatic" && (
          <AmountField key={year} amount={setup.amount} onChange={(amount) => save({ amount })} />
        )}
      </div>
      {setup.method === "exempt" && (
        <div role="note" className="rounded-xl bg-muted px-3.5 py-3 text-sm">
          <p className="m-0">{t("installments.exemptIf", { year })}</p>
          <ul className="mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5">
            <li>{t("installments.exemptRefund", { reference })}</li>
            <li>{t("installments.exemptWithheld", { previous: year - 1 })}</li>
          </ul>
        </div>
      )}
    </Section>
  );
}

function AmountField({
  amount,
  onChange,
}: Pick<InstallmentSetup, "amount"> & { onChange: (amount: InstallmentSetup["amount"]) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(formatEurosInput(amount));
  const parsed = parseEuros(text);
  const error = parsed === null || parsed < 0 ? t("installments.amountError") : undefined;
  return (
    <Field label={t("installments.amount")} help={t("installments.amountHelp")} error={error}>
      {(p) => (
        <div className="relative">
          <Input
            {...p}
            inputMode="decimal"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const next = parseEuros(e.target.value);
              if (next !== null && next >= 0) onChange(next);
            }}
            onBlur={() => parsed !== null && setText(formatEurosInput(parsed))}
            className="pr-8 text-right amount"
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">€</span>
        </div>
      )}
    </Field>
  );
}
