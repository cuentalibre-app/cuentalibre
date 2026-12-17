import { t } from "@/i18n";
import { Trans, useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { BookOpen, ChevronDown, Globe } from "lucide-react";
import { table } from "@cuentalibre/ui/lib/table";
import { cn } from "@cuentalibre/ui/lib/cn";
import { AEAT_LINKS, type FormCode } from "./taxes-model";

/* What each form is for, who files it and when, shown before computing it. */

export const TAXPAYER_CALENDAR =
  "https://sede.agenciatributaria.gob.es/Sede/Bibl_virtual/folletos/calendario_contribuyente.shtml";
const CLAVE_PIN = "https://sede.agenciatributaria.gob.es/Sede/identificacion-digital/clave/preguntas-frecuentes.html";

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-primary">
      {children}
    </a>
  );
}

const ClavePin = () => {
  const { t } = useTranslation();
  return <ExternalLink href={CLAVE_PIN}>{t("taxes.formInfo.clavePin.link")}</ExternalLink>;
};
const Calendar = () => {
  const { t } = useTranslation();
  return <ExternalLink href={TAXPAYER_CALENDAR}>{t("taxes.formInfo.calendar.calendar")}</ExternalLink>;
};

interface FormFacts {
  title: string;
  description: ReactNode[];
  /** "Liquidación: puede salir a pagar." */
  kind: string;
  periodicity: ReactNode;
  /** One row per quarter, or a text for yearly and special deadlines. */
  deadlines: [quarter: string, deadline: string][] | ReactNode;
  links: { label: string; href: string }[];
  /** How to file it, shown next to the computed boxes. */
  steps: string[];
}

const quarterLabels = () => [
  t("taxes.formInfo.quarters.message"),
  t("taxes.formInfo.quarters.message2"),
  t("taxes.formInfo.quarters.message3"),
  t("taxes.formInfo.quarters.message4"),
];

/** Quarterly deadlines; 303, 130 and 349 give until January 30th for the fourth quarter. */
const quarterDeadlines = (lastDay: 20 | 30): [string, string][] => {
  const quarters = quarterLabels();
  return [
    [quarters[0]!, t("taxes.formInfo.quarterDeadlines.message")],
    [quarters[1]!, t("taxes.formInfo.quarterDeadlines.message2")],
    [quarters[2]!, t("taxes.formInfo.quarterDeadlines.message3")],
    [
      quarters[3]!,
      lastDay === 30 ? t("taxes.formInfo.quarterDeadlines.quarter") : t("taxes.formInfo.quarterDeadlines.message4"),
    ],
  ];
};

const paperOrOnline = () => (
  <Trans t={t} i18nKey="taxes.formInfo.paperOrOnline.instructions" components={{ clave: <ClavePin /> }} />
);

const ONLINE_ONLY = (form: string) => [
  <Trans
    t={t}
    i18nKey="taxes.formInfo.onlineOnly.instructions"
    values={{ form }}
    components={{ clave: <ClavePin /> }}
  />,
];

const noVatRegions = () => t("taxes.formInfo.noVatRegions.message");

const IMPORT_STEPS = (form: string) => [
  t("taxes.formInfo.importSteps.file"),
  t("taxes.formInfo.importSteps.message", { form }),
  t("taxes.formInfo.importSteps.message2"),
  t("taxes.formInfo.importSteps.fileBox"),
  t("taxes.formInfo.importSteps.pay"),
  t("taxes.formInfo.importSteps.details"),
];

const ONLINE_STEPS = (form: string) => [
  t("taxes.formInfo.onlineSteps.form", { form }),
  t("taxes.formInfo.onlineSteps.details"),
  t("taxes.formInfo.onlineSteps.recordLine"),
  t("taxes.formInfo.onlineSteps.message"),
];

const presentation = (form: FormCode) => ({
  label: t("taxes.formInfo.presentation.fileFormPortal", { form }),
  href: AEAT_LINKS[form],
});
const fillIn = (form: FormCode) => ({
  label: t("taxes.formInfo.fillIn.fileForm", { form }),
  href: AEAT_LINKS[form],
});
const claveInfo = {
  get label() {
    return t("taxes.formInfo.claveInfo.label");
  },
  href: CLAVE_PIN,
};

const annualInformative = (): Pick<FormFacts, "kind" | "periodicity" | "deadlines"> => ({
  kind: t("taxes.formInfo.informative"),
  get periodicity() {
    return t("taxes.formInfo.annualInformative.annual");
  },
  deadlines: (
    <>
      {t("taxes.formInfo.annualInformative.dates")} <Calendar />.
    </>
  ),
});

export const formFacts = (): Record<FormCode, FormFacts> => ({
  "303": {
    get title() {
      return t("taxes.formInfo.facts.303Title");
    },
    description: [
      t("taxes.formInfo.facts.303Description"),
      t("taxes.formInfo.facts.303Description2"),
      paperOrOnline(),
      noVatRegions(),
    ],
    kind: t("taxes.formInfo.assessment"),
    get periodicity() {
      return t("taxes.formInfo.facts.303Periodicity");
    },
    deadlines: quarterDeadlines(30),
    links: [presentation("303"), claveInfo],
    steps: IMPORT_STEPS("303"),
  },
  "390": {
    get title() {
      return t("taxes.formInfo.facts.390Title");
    },
    description: [
      t("taxes.formInfo.facts.390Description"),
      <>
        {t("taxes.formInfo.facts.390Description2")} <ClavePin />.
      </>,
      noVatRegions(),
    ],
    kind: t("taxes.formInfo.informative"),
    get periodicity() {
      return t("taxes.formInfo.facts.390Periodicity");
    },
    deadlines: (
      <>
        {t("taxes.formInfo.facts.390Deadlines")}
        <Calendar />
        ).
      </>
    ),
    links: [presentation("390"), claveInfo],
    steps: IMPORT_STEPS("390"),
  },
  "130": {
    get title() {
      return t("taxes.formInfo.facts.130Title");
    },
    description: [
      t("taxes.formInfo.facts.130Description"),
      t("taxes.formInfo.facts.130Description2"),
      t("taxes.formInfo.facts.130Description3"),
      t("taxes.formInfo.facts.130Description4"),
      paperOrOnline(),
    ],
    kind: t("taxes.formInfo.assessment"),
    get periodicity() {
      return t("taxes.formInfo.facts.303Periodicity");
    },
    deadlines: quarterDeadlines(30),
    links: [presentation("130")],
    steps: IMPORT_STEPS("130"),
  },
  "100": {
    get title() {
      return t("taxes.formInfo.facts.100Title");
    },
    description: [
      t("taxes.formInfo.facts.100Description"),
      t("taxes.formInfo.facts.100Description2"),
      t("taxes.formInfo.facts.100Description3"),
    ],
    kind: t("taxes.formInfo.assessment"),
    get periodicity() {
      return t("taxes.formInfo.facts.390Periodicity");
    },
    deadlines: (
      <>
        {t("taxes.formInfo.facts.100Deadlines")} <Calendar />.
      </>
    ),
    links: [
      {
        get label() {
          return t("taxes.formInfo.facts.100LinksLabel");
        },
        href: "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/G229.shtml",
      },
    ],
    steps: [
      t("taxes.formInfo.facts.100Steps"),
      t("taxes.formInfo.facts.100Steps2"),
      t("taxes.formInfo.facts.100Steps3"),
      t("taxes.formInfo.facts.100Steps4"),
    ],
  },
  "111": {
    get title() {
      return t("taxes.formInfo.facts.111Title");
    },
    description: [t("taxes.formInfo.facts.111Description"), paperOrOnline()],
    kind: t("taxes.formInfo.assessment"),
    get periodicity() {
      return t("taxes.formInfo.facts.303Periodicity");
    },
    deadlines: quarterDeadlines(20),
    links: [presentation("111"), claveInfo],
    steps: [...IMPORT_STEPS("111").slice(0, 3), t("taxes.formInfo.facts.111Steps"), ...IMPORT_STEPS("111").slice(3)],
  },
  "190": {
    get title() {
      return t("taxes.formInfo.facts.190Title");
    },
    description: [t("taxes.formInfo.facts.190Description"), ...ONLINE_ONLY("190")],
    ...annualInformative(),
    links: [fillIn("190")],
    steps: ONLINE_STEPS("190"),
  },
  "115": {
    get title() {
      return t("taxes.formInfo.facts.115Title");
    },
    description: [t("taxes.formInfo.facts.115Description"), paperOrOnline()],
    kind: t("taxes.formInfo.payable"),
    get periodicity() {
      return t("taxes.formInfo.facts.303Periodicity");
    },
    deadlines: quarterDeadlines(20),
    links: [presentation("115")],
    steps: IMPORT_STEPS("115"),
  },
  "180": {
    get title() {
      return t("taxes.formInfo.facts.180Title");
    },
    description: [t("taxes.formInfo.facts.180Description"), ...ONLINE_ONLY("180")],
    ...annualInformative(),
    links: [
      fillIn("180"),
      {
        get label() {
          return t("taxes.formInfo.facts.180LinksLabel");
        },
        href: "https://sede.agenciatributaria.gob.es/Sede/impuestos-tasas/declaraciones-informativas/modelo-180-decla_____arrendamiento-inmuebles-urbanos-anual_/preguntas-frecuentes.html",
      },
    ],
    steps: ONLINE_STEPS("180"),
  },
  "347": {
    get title() {
      return t("taxes.formInfo.facts.347Title");
    },
    description: [
      t("taxes.formInfo.facts.347Description"),
      t("taxes.formInfo.facts.347Description2"),
      ...ONLINE_ONLY("347"),
    ],
    kind: t("taxes.formInfo.noPayment"),
    get periodicity() {
      return t("taxes.formInfo.facts.390Periodicity");
    },
    deadlines: (
      <>
        {t("taxes.formInfo.facts.347Deadlines")} <Calendar />.
      </>
    ),
    links: [fillIn("347")],
    steps: ONLINE_STEPS("347"),
  },
  "349": {
    get title() {
      return t("taxes.formInfo.facts.349Title");
    },
    description: [
      t("taxes.formInfo.facts.349Description"),
      t("taxes.formInfo.facts.349Description2"),
      t("taxes.formInfo.facts.349Description3"),
    ],
    kind: t("taxes.formInfo.noPayment"),
    periodicity: (
      <ul className="m-0 flex flex-col gap-1 pl-4">
        <li>{t("taxes.formInfo.facts.349Periodicity")}</li>
        <li>{t("taxes.formInfo.facts.349Periodicity2")}</li>
        <li>{t("taxes.formInfo.facts.349Periodicity3")}</li>
      </ul>
    ),
    deadlines: (
      <ul className="m-0 flex flex-col gap-1 pl-4">
        <li>{t("taxes.formInfo.facts.349Deadlines")}</li>
        <li>{t("taxes.formInfo.facts.349Deadlines2")}</li>
        <li>
          {t("taxes.formInfo.facts.349Deadlines3")} <Calendar />.
        </li>
      </ul>
    ),
    links: [presentation("349")],
    steps: [
      t("taxes.formInfo.facts.349Steps"),
      t("taxes.formInfo.facts.349Steps2"),
      t("taxes.formInfo.facts.349Steps3"),
      t("taxes.formInfo.facts.349Steps4"),
    ],
  },
});

/** Description, kind, periodicity, deadlines and official links of a form. */
export function FormFactsList({ form }: { form: FormCode }) {
  const { t } = useTranslation();
  const facts = formFacts()[form];
  return (
    <div className="flex flex-col gap-4">
      <dl className="m-0 grid gap-x-6 gap-y-4 text-[0.9375rem] leading-relaxed sm:grid-cols-[10rem_minmax(0,1fr)]">
        <dt className="font-semibold">{t("common.description")}</dt>
        <dd className="m-0 flex flex-col gap-2.5 text-foreground/85">
          {facts.description.map((p, i) => (
            <p key={i} className="m-0">
              {p}
            </p>
          ))}
        </dd>
        <dt className="font-semibold">{t("taxes.formInfo.formFactsList.typeForm")}</dt>
        <dd className="m-0 text-foreground/85">{facts.kind}</dd>
        <dt className="font-semibold">{t("taxes.formInfo.formFactsList.message")}</dt>
        <dd className="m-0 text-foreground/85">{facts.periodicity}</dd>
        <dt className="font-semibold">{t("taxes.formInfo.formFactsList.message2")}</dt>
        <dd className="m-0 text-foreground/85">
          {Array.isArray(facts.deadlines) ? (
            <>
              {/* Phones: one line per quarter instead of a two-column table */}
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 sm:hidden">
                {facts.deadlines.map(([quarter, deadline]) => (
                  <li key={quarter} className="flex gap-3">
                    <span className="w-6 shrink-0 font-medium text-foreground">{quarter.split(" ")[0]}</span>
                    {deadline}
                  </li>
                ))}
                <li className="pt-1">
                  <Calendar />
                </li>
              </ul>
              <div className="overflow-hidden rounded-lg border border-border max-sm:hidden">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className={table.headRow}>
                      <th className={table.th}>{t("taxes.formInfo.formFactsList.quarter")}</th>
                      <th className={table.th}>{t("taxes.formInfo.formFactsList.message2")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facts.deadlines.map(([quarter, deadline]) => (
                      <tr key={quarter} className={table.row}>
                        <td className={cn(table.td, "lg:whitespace-nowrap")}>{quarter}</td>
                        <td className={table.td}>{deadline}</td>
                      </tr>
                    ))}
                    <tr className={table.row}>
                      <td colSpan={2} className={table.td}>
                        <Calendar />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            facts.deadlines
          )}
        </dd>
      </dl>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[0.9375rem]">
        {facts.links.map((l) => (
          <li key={l.href} className="flex items-start gap-2">
            <Globe className="mt-1 size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
            <ExternalLink href={l.href}>{l.label}</ExternalLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The same facts next to the computed boxes, with the steps to file it; open by default, foldable. */
export function FormInfo({ form }: { form: FormCode }) {
  const { t } = useTranslation();
  const facts = formFacts()[form];
  return (
    <details open className="group surface px-5 py-4">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-base font-semibold [&::-webkit-details-marker]:hidden">
        <BookOpen className="size-4.5 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
        {t("taxes.formInfo.form", { form })}
        <ChevronDown
          className="ml-auto size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </summary>
      <div className="mt-4 flex flex-col gap-5">
        <FormFactsList form={form} />
        <div className="flex flex-col gap-2 text-[0.9375rem] leading-relaxed">
          <span className="font-semibold">{t("taxes.formInfo.message")}</span>
          <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-foreground/85 marker:text-muted-foreground">
            {facts.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      </div>
    </details>
  );
}
