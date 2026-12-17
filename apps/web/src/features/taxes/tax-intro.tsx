import { t } from "@/i18n";
import { useTranslation, Trans } from "react-i18next";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { Calculator, ChevronDown, ChevronRight } from "lucide-react";
import type { Period } from "@cuentalibre/core";
import { buttonVariants } from "@cuentalibre/ui/components/button";
import { BackLink, Page, PageHeader, cardTitleClass } from "@/components/page";
import { useMediaQuery } from "@/lib/use-media-query";
import { usePeriod } from "@/lib/use-period";
import { formFacts, FormFactsList } from "./form-info";
import {
  INCOME_TAX_PATH,
  INTRA_EU_PATH,
  modelPath,
  quarterOf,
  RENTALS_PATH,
  TAXES_PATH,
  THIRD_PARTIES_PATH,
  VAT_PATH,
  WITHHOLDINGS_PATH,
  type FormCode,
} from "./taxes-model";

/*
 * Each tax module opens on what its forms are, who files them and when (folded on phones);
 * "Calcular datos" opens the calculation on the selected period (?periodo=…).
 */

interface TaxModule {
  title: string;
  path: string;
  forms: { code: FormCode; annual: boolean }[];
}

export const TAX_MODULES = {
  vat: {
    get title() {
      return t("common.vat");
    },
    path: VAT_PATH,
    forms: [
      { code: "303", annual: false },
      { code: "390", annual: true },
    ],
  },
  incomeTax: {
    get title() {
      return t("common.incomeTax");
    },
    path: INCOME_TAX_PATH,
    forms: [
      { code: "130", annual: false },
      { code: "100", annual: true },
    ],
  },
  withholdings: {
    get title() {
      return t("taxes.taxIntro.taxModules.withholdingsTitle");
    },
    path: WITHHOLDINGS_PATH,
    forms: [
      { code: "111", annual: false },
      { code: "190", annual: true },
    ],
  },
  rentals: {
    get title() {
      return t("taxes.taxIntro.taxModules.rentalsTitle");
    },
    path: RENTALS_PATH,
    forms: [
      { code: "115", annual: false },
      { code: "180", annual: true },
    ],
  },
  thirdParties: {
    get title() {
      return t("taxes.taxIntro.taxModules.thirdPartiesTitle");
    },
    path: THIRD_PARTIES_PATH,
    forms: [{ code: "347", annual: true }],
  },
  intraEu: {
    get title() {
      return t("taxes.taxIntro.taxModules.intraEuTitle");
    },
    path: INTRA_EU_PATH,
    forms: [{ code: "349", annual: false }],
  },
} satisfies Record<string, TaxModule>;

export type TaxModuleKey = keyof typeof TAX_MODULES;

/** The period a form opens on: the selected one, as a quarter or a year as the form needs. */
function formPeriod(period: Period, annual: boolean, today: Date): Period {
  if (annual) return { year: period.year, quarter: null };
  return period.quarter === null ? quarterOf(period.year, today) : period;
}

function TaxIntro({ module }: { module: TaxModuleKey }) {
  const { t } = useTranslation();
  const today = useMemo(() => new Date(), []);
  const [period] = usePeriod(today);
  const { title, path, forms } = TAX_MODULES[module];
  const phone = useMediaQuery("(max-width: 639.98px)");

  return (
    <Page>
      <PageHeader
        title={title}
        eyebrow={<Breadcrumb items={[{ label: t("navigation.labels.taxes"), to: TAXES_PATH }]} />}
        back={<TaxesBackLink />}
        actions={forms.map((f) => (
          <Link
            key={f.code}
            to={modelPath(path, formPeriod(period, f.annual, today))}
            className={buttonVariants({ variant: "primary" })}
          >
            <Calculator strokeWidth={1.8} aria-hidden="true" />
            {/* Short on phones, so both forms' buttons share the row under the title */}
            <span>
              <Trans
                t={t}
                i18nKey="taxes.taxIntro.detailsForm"
                values={{ code: f.code }}
                components={{ span: <span className="max-sm:hidden" /> }}
              />
            </span>
          </Link>
        ))}
      />
      {forms.map((f, i) => (
        <details
          key={f.code}
          // Phones open on the forms' names and the buttons; the explanation unfolds on demand
          open={!phone}
          className="group flex animate-rise-in flex-col surface"
          style={{ "--i": i } as CSSProperties}
        >
          <summary className="flex cursor-pointer list-none items-center gap-3 border-divider px-5 py-3 group-open:border-b [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 flex-col">
              <h2 className={cardTitleClass}>{formFacts()[f.code].title}</h2>
              <span className="text-sm text-muted-foreground group-open:hidden">{formFacts()[f.code].kind}</span>
            </span>
            <ChevronDown
              className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </summary>
          <div className="p-5">
            <FormFactsList form={f.code} />
          </div>
        </details>
      ))}
    </Page>
  );
}

function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("taxes.taxIntro.breadcrumb.ariaLabel")} className="max-lg:hidden">
      <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-sm text-muted-foreground">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5" strokeWidth={1.8} aria-hidden="true" />}
            {item.to ? (
              <Link to={item.to} className="text-muted-foreground no-underline hover:text-foreground">
                {item.label}
              </Link>
            ) : (
              <span>{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** On phones, where the breadcrumb is hidden: one arrow back to the taxes overview. */
export function TaxesBackLink() {
  const { t } = useTranslation();
  return (
    <BackLink to={TAXES_PATH} label={t("taxes.taxIntro.taxesBackLink.backTaxes")} className="shrink-0 lg:hidden" />
  );
}

/** Above a calculation's title on desktop: back to the module's intro. */
export function ModuleBreadcrumb({ module, form }: { module: TaxModuleKey; form: FormCode }) {
  const { title, path } = TAX_MODULES[module];
  return (
    <Breadcrumb
      items={[
        { label: t("navigation.labels.taxes"), to: TAXES_PATH },
        { label: title, to: path },
        { label: t("taxes.taxIntro.calculation", { form }) },
      ]}
    />
  );
}

/** The module's intro until a period is picked: a link with ?periodo opens the calculation directly. */
export function TaxModulePage({ module, children }: { module: TaxModuleKey; children: ReactNode }) {
  const [params] = useSearchParams();
  return params.has("periodo") ? children : <TaxIntro module={module} />;
}
