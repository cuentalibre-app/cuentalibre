import { t } from "@/i18n";
import {
  defaultPeriod,
  hardToJustifyRule,
  periodKey,
  EXPENSE_BOXES_100,
  type CalendarStatus,
  type FilingStatus,
  type Period,
  type Quarter,
} from "@cuentalibre/core";
import type { TaxSetup } from "@cuentalibre/contracts";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import type { BadgeProps } from "@cuentalibre/ui/components/badge";
import type { ReactNode } from "react";

export const TAXES_PATH = "/impuestos";
export const VAT_PATH = "/impuestos/iva";
export const INCOME_TAX_PATH = "/impuestos/irpf";
export const CALENDAR_PATH = "/impuestos/calendario";
export const WITHHOLDINGS_PATH = "/impuestos/retenciones";
export const RENTALS_PATH = "/impuestos/alquileres";
export const THIRD_PARTIES_PATH = "/impuestos/terceras-personas";
export const INTRA_EU_PATH = "/impuestos/intracomunitarias";

/** A model page opened on a period: "/impuestos/iva?periodo=2026-T3". */
export function modelPath(path: string, period: Period): string {
  return `${path}?periodo=${periodKey(period)}`;
}

/** Switching to a quarterly form keeps the year: the quarter being filed, or Q4 of past years. */
export function quarterOf(year: number, today: Date): Period {
  const current = defaultPeriod(today);
  if (current.year === year) return current;
  return { year, quarter: year < current.year ? 4 : 1 };
}

export const FILING_STATUS: Record<FilingStatus, { label: string; tone: BadgeProps["tone"]; hint: string }> = {
  upcoming: {
    get label() {
      return t("taxes.taxes.filingStatus.upcomingLabel");
    },
    tone: "neutral",
    get hint() {
      return t("taxes.taxes.filingStatus.upcomingHint");
    },
  },
  inProgress: {
    get label() {
      return t("taxes.taxes.filingStatus.inProgressLabel");
    },
    tone: "primary",
    get hint() {
      return t("taxes.taxes.filingStatus.inProgressHint");
    },
  },
  open: {
    get label() {
      return t("taxes.taxes.filingStatus.openLabel");
    },
    tone: "warning",
    get hint() {
      return t("taxes.taxes.filingStatus.openHint");
    },
  },
  closed: {
    get label() {
      return t("taxes.taxes.filingStatus.closedLabel");
    },
    tone: "neutral",
    get hint() {
      return t("taxes.taxes.filingStatus.closedHint");
    },
  },
};

export const CALENDAR_STATUS: Record<CalendarStatus, { label: string; tone: BadgeProps["tone"]; hint: string }> = {
  ...FILING_STATUS,
  waiting: {
    get label() {
      return t("taxes.taxes.calendarStatus.waitingLabel");
    },
    tone: "neutral",
    get hint() {
      return t("taxes.taxes.calendarStatus.waitingHint");
    },
  },
};

/** The monthly RETA fee is a direct debit, not a filing. */
export const CHARGE_STATUS: Record<CalendarStatus, { label: string; tone: BadgeProps["tone"]; hint: string }> = {
  upcoming: {
    get label() {
      return t("taxes.taxes.chargeStatus.upcomingLabel");
    },
    tone: "neutral",
    get hint() {
      return t("taxes.taxes.chargeStatus.upcomingHint");
    },
  },
  inProgress: {
    get label() {
      return t("taxes.taxes.chargeStatus.upcomingLabel");
    },
    tone: "primary",
    get hint() {
      return t("taxes.taxes.chargeStatus.upcomingHint");
    },
  },
  waiting: {
    get label() {
      return t("taxes.taxes.chargeStatus.upcomingLabel");
    },
    tone: "primary",
    get hint() {
      return t("taxes.taxes.chargeStatus.upcomingHint");
    },
  },
  open: {
    get label() {
      return t("taxes.taxes.chargeStatus.openLabel");
    },
    tone: "warning",
    get hint() {
      return t("taxes.taxes.chargeStatus.openHint");
    },
  },
  closed: {
    get label() {
      return t("taxes.taxes.chargeStatus.closedLabel");
    },
    tone: "neutral",
    get hint() {
      return t("taxes.taxes.chargeStatus.closedHint");
    },
  },
};

/** Official pages to file each form, linked as they are. */
export const AEAT_LINKS = {
  "303": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/G414.shtml",
  "390": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/G412.shtml",
  "130": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/G601.shtml",
  "100": "https://sede.agenciatributaria.gob.es/Sede/Renta.html",
  "111": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/GH01.shtml",
  "190": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/GI10.shtml",
  "115": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/GH02.shtml",
  "180": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/GI00.shtml",
  "347": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/GI27.shtml",
  "349": "https://sede.agenciatributaria.gob.es/Sede/procedimientoini/GI28.shtml",
} as const;

/** Informative forms filled in on the AEAT website record by record: there is no file to import. */
export const ONLINE_ONLY_FORMS = new Set<FormCode>(["190", "180", "347"]);

export type FormCode = keyof typeof AEAT_LINKS;

/** Shared caveat of every calculation: it only knows what was recorded. */
export const onlyRecorded = () => t("taxes.taxes.onlyRecorded.account");

/** Who the VAT and income tax calculations are for. */
export const activityScope = () => t("taxes.taxes.activityScope.activities");

/*
 * Layout of each form: sections of rows, each row a label and its cells. A cell is a box of
 * the form (by number), a fixed text (a rate that isn't a box) or nothing.
 */

export type Cell = string | { text: string; unit?: string; box?: string } | null;

/** Help of a row, shown under the title "Casilla N". In its texts, **words** are shown in bold. */
export type Hint =
  | string
  | {
      text: string[];
      table?: { columns: [string, string]; rows: [string, string][] };
      /** Paragraphs after the table. */
      after?: string[];
    };

export interface FormRow {
  label: string;
  cells: Cell[];
  hint?: Hint;
  /** Totals and results: always shown and set apart. */
  total?: boolean;
}

export interface FormSection {
  title: string;
  /** Column headers for the cells; omitted when every row has a single amount. */
  columns?: string[];
  rows: FormRow[];
  note?: string;
}

/** Boxes of form 303 holding a percentage rather than an amount. Box numbers repeat across forms. */
export const PERCENT_BOXES_303 = new Set(["151", "166", "02", "154", "05", "08", "157", "169", "17", "20", "23", "65"]);

const row = (label: string, ...cells: Cell[]): FormRow => ({ label, cells });
const total = (label: string, ...cells: Cell[]): FormRow => ({ label, cells, total: true });
/** A row with an explanation of what goes in its boxes. */
const info = (label: string, hint: Hint, ...cells: Cell[]): FormRow => ({ label, cells, hint });
const totalInfo = (label: string, hint: Hint, ...cells: Cell[]): FormRow => ({ label, cells, hint, total: true });
const rate = (text: string): Cell => ({ text, unit: "%" });
/** A box of the form that is left blank. */
const leave = (box: string): Cell => ({ text: t("taxes.taxes.leave.text"), box });

export const layout303 = (cancelling = false): FormSection[] => [
  {
    get title() {
      return t("taxes.taxes.layout303.vat");
    },
    columns: [t("common.taxableBase"), t("taxes.taxes.columns.ratePercent"), t("taxes.taxes.columns.quota")],
    rows: [
      row(t("taxes.taxes.layout303.regime"), "150", "151", "152"),
      row("", "165", "166", "167"),
      row("", "01", "02", "03"),
      row("", "153", "154", "155"),
      row("", "04", "05", "06"),
      row("", "07", "08", "09"),
      info(t("taxes.taxes.layout303.intraEuServices"), t("taxes.taxes.layout303.purchasesCountry"), "10", null, "11"),
      info(t("taxes.taxes.layout303.operationsInvestment"), t("taxes.taxes.layout303.purchases"), "12", null, "13"),
      info(
        t("taxes.taxes.layout303.contributions"),
        t("taxes.taxes.layout303.invoicesIssuedQuarter"),
        "14",
        null,
        "15",
      ),
      row(t("taxes.taxes.layout303.surcharge"), "156", "157", "158"),
      row("", "168", "169", "170"),
      row("", "16", "17", "18"),
      row("", "19", "20", "21"),
      row("", "22", "23", "24"),
      row(t("taxes.taxes.layout303.contributionsSurcharge"), "25", null, "26"),
      total(t("taxes.taxes.layout303.totalContribution"), null, null, "27"),
    ],
    get note() {
      return t("taxes.taxes.layout303.types");
    },
  },
  {
    get title() {
      return t("common.deductibleVat");
    },
    columns: [t("common.base"), t("taxes.taxes.columns.quota")],
    rows: [
      info(
        t("taxes.taxes.layout303.contributionsOperations"),
        t("taxes.taxes.layout303.vatInvoicesReceivedSuppliers"),
        "28",
        "29",
      ),
      info(t("taxes.taxes.layout303.contributionsOperations2"), t("taxes.taxes.layout303.vatPurchases"), "30", "31"),
      info(t("taxes.taxes.layout303.contributionsImports"), t("taxes.taxes.layout303.vatPaidImport"), "32", "33"),
      row(t("taxes.taxes.layout303.contributionsImports2"), "34", "35"),
      info(t("taxes.taxes.layout303.intraEuServices2"), t("taxes.taxes.layout303.vat2"), "36", "37"),
      row(t("taxes.taxes.layout303.intraEuInvestment"), "38", "39"),
      info(t("taxes.taxes.layout303.rectification"), t("taxes.taxes.layout303.invoicesReceivedPurchases"), "40", "41"),
      total(t("taxes.taxes.layout303.total"), null, "45"),
      totalInfo(t("taxes.taxes.layout303.regime2"), t("taxes.taxes.layout303.vatCollected"), null, "46"),
    ],
  },
  {
    get title() {
      return t("taxes.taxes.layout303.information");
    },
    rows: [
      info(t("taxes.taxes.layout303.intraEuServices3"), t("taxes.taxes.layout303.salesWithoutVat"), "59"),
      info(t("taxes.taxes.layout303.exportsOperations"), t("taxes.taxes.layout303.sales"), "60"),
      info(t("taxes.taxes.layout303.operations"), t("taxes.taxes.layout303.sales2"), "120"),
      info(t("taxes.taxes.layout303.operationsInvestment2"), t("taxes.taxes.layout303.salesClient"), "122"),
    ],
  },
  {
    get title() {
      return t("taxes.taxes.layout303.cash");
    },
    columns: [t("common.taxableBase"), t("taxes.taxes.columns.quota")],
    rows: [row(t("taxes.taxes.layout303.cash2"), "62", "63"), row(t("taxes.taxes.layout303.rows"), "74", "75")],
    get note() {
      return t("taxes.taxes.layout303.regime3");
    },
  },
  {
    get title() {
      return t("taxes.taxes.layout303.title");
    },
    rows: [
      total(t("taxes.taxes.layout303.rows2"), "64"),
      info(t("taxes.taxes.layout303.status"), t("taxes.taxes.layout303.rows3"), "65"),
      row(t("taxes.taxes.layout303.status2"), "66"),
      {
        get label() {
          return t("taxes.taxes.layout303.rowsLabel");
        },
        cells: ["110"],
        hint: {
          text: [t("taxes.taxes.layout303.rowsHintText"), t("taxes.taxes.layout303.rowsHintText2")],
        },
      },
      info(t("taxes.taxes.layout303.contributionsOffset"), t("taxes.taxes.layout303.rows4"), "78"),
      info(t("taxes.taxes.layout303.contributionsOffsetPending"), t("taxes.taxes.layout303.quarters"), "87"),
      row(t("taxes.taxes.layout303.rows5"), "69"),
      info(
        t("taxes.taxes.layout303.pay"),
        cancelling ? t("taxes.debit303.hint") : t("taxes.taxes.layout303.rows6"),
        cancelling ? "70" : leave("70"),
      ),
      info(t("taxes.taxes.layout303.rows7"), t("taxes.taxes.layout303.rows8"), leave("109")),
      totalInfo(
        t("taxes.taxes.layout303.rows9"),
        {
          text: [t("taxes.taxes.layout303.rowsText"), t("taxes.taxes.layout303.rowsText2")],
        },
        "71",
      ),
    ],
  },
];

/** Last 303 of the year of filers exempt from form 390: their volume of operations. */
export const layout303Annual = (): FormSection[] => [
  {
    get title() {
      return t("taxes.taxes.layout303Annual.operationsYear");
    },
    rows: [
      row(t("taxes.taxes.layout303Annual.operationsRegime"), "80"),
      row(t("taxes.taxes.layout303Annual.operationsCash"), "81"),
      row(t("taxes.taxes.layout303Annual.intraEuServices"), "93"),
      row(t("taxes.taxes.layout303Annual.exportsOperations"), "94"),
      row(t("taxes.taxes.layout303Annual.operationsWithoutDeduction"), "83"),
      row(t("taxes.taxes.layout303Annual.operations"), "84"),
      row(t("taxes.taxes.layout303Annual.operationsInvestment"), "125"),
      total(t("taxes.taxes.layout303Annual.totalOperations"), "88"),
    ],
  },
];

const ratesRows = (label: string, boxes: [string, string][], rates: string[]): FormRow[] =>
  boxes.map(([base, vat], i) => row(i === 0 ? label : "", base, rate(rates[i]!), vat));

export const layout390 = (): FormSection[] => [
  {
    get title() {
      return t("taxes.taxes.layout390.operationsRegimeVat");
    },
    columns: [t("common.taxableBase"), t("taxes.taxes.columns.ratePercent"), t("taxes.taxes.columns.quota")],
    rows: [
      ...ratesRows(
        t("taxes.taxes.layout390.regime"),
        [
          ["700", "701"],
          ["01", "02"],
          ["03", "04"],
          ["05", "06"],
        ],
        ["0", "4", "10", "21"],
      ),
      ...ratesRows(
        t("taxes.taxes.layout390.regimeCash"),
        [
          ["708", "709"],
          ["643", "644"],
          ["645", "646"],
          ["647", "648"],
        ],
        ["0", "4", "10", "21"],
      ),
      ...ratesRows(
        t("taxes.taxes.layout390.intraEu"),
        [
          ["716", "717"],
          ["21", "22"],
          ["23", "24"],
          ["25", "26"],
        ],
        ["0", "4", "10", "21"],
      ),
      ...ratesRows(
        t("taxes.taxes.layout390.intraEuServices"),
        [
          ["720", "721"],
          ["545", "546"],
          ["547", "548"],
          ["551", "552"],
        ],
        ["0", "4", "10", "21"],
      ),
      row(t("taxes.taxes.layout390.vatOtherInvestment"), "27", null, "28"),
      row(t("taxes.taxes.layout390.contributions"), "29", null, "30"),
      total(t("taxes.taxes.layout390.totalContributionsVat"), "33", null, "34"),
      ...ratesRows(
        t("taxes.taxes.layout390.surcharge"),
        [
          ["35", "36"],
          ["599", "600"],
          ["601", "602"],
          ["41", "42"],
        ],
        ["0,5", "1,4", "5,2", "1,75"],
      ),
      row(t("taxes.taxes.layout390.surcharge2"), "43", null, "44"),
      total(t("taxes.taxes.layout390.totalContributionsVatSurcharge"), null, null, "47"),
    ],
  },
  {
    get title() {
      return t("common.deductibleVat");
    },
    columns: [t("common.taxableBase"), t("taxes.taxes.columns.ratePercent"), t("taxes.taxes.columns.quota")],
    rows: [
      ...ratesRows(
        t("taxes.taxes.layout390.operationsServices"),
        [
          ["190", "191"],
          ["603", "604"],
          ["605", "606"],
        ],
        ["4", "10", "21"],
      ),
      row(t("common.total"), "48", null, "49"),
      ...ratesRows(
        t("taxes.taxes.layout390.operationsInvestment"),
        [
          ["196", "197"],
          ["611", "612"],
          ["613", "614"],
        ],
        ["4", "10", "21"],
      ),
      row(t("common.total"), "50", null, "51"),
      ...ratesRows(
        t("taxes.taxes.layout390.imports"),
        [
          ["202", "203"],
          ["619", "620"],
          ["621", "622"],
        ],
        ["4", "10", "21"],
      ),
      row(t("common.total"), "52", null, "53"),
      ...ratesRows(
        t("taxes.taxes.layout390.importsInvestment"),
        [
          ["208", "209"],
          ["623", "624"],
          ["625", "626"],
        ],
        ["4", "10", "21"],
      ),
      row(t("common.total"), "54", null, "55"),
      ...ratesRows(
        t("taxes.taxes.layout390.intraEu2"),
        [
          ["214", "215"],
          ["627", "628"],
          ["629", "630"],
        ],
        ["4", "10", "21"],
      ),
      row(t("common.total"), "56", null, "57"),
      ...ratesRows(
        t("taxes.taxes.layout390.intraEuInvestment"),
        [
          ["220", "221"],
          ["631", "632"],
          ["633", "634"],
        ],
        ["4", "10", "21"],
      ),
      row(t("common.total"), "58", null, "59"),
      ...ratesRows(
        t("taxes.taxes.layout390.intraEuServices"),
        [
          ["587", "588"],
          ["635", "636"],
          ["637", "638"],
        ],
        ["4", "10", "21"],
      ),
      row(t("common.total"), "597", null, "598"),
      row(t("taxes.taxes.layout390.contributions2"), "660", null, "661"),
      row(t("taxes.taxes.layout390.rectification"), "639", null, "62"),
      total(t("taxes.taxes.layout390.rows"), null, null, "64"),
      total(t("taxes.taxes.layout390.regime2"), null, null, "65"),
    ],
  },
  {
    get title() {
      return t("taxes.taxes.layout390.annual");
    },
    rows: [
      row(t("taxes.taxes.layout390.contributions3"), "658"),
      row(t("taxes.taxes.layout390.rows2"), "84"),
      row(t("taxes.taxes.layout390.vatImport"), "659"),
      {
        get label() {
          return t("taxes.taxes.layout390.rowsLabel");
        },
        cells: ["85"],
        get hint() {
          return t("taxes.taxes.layout390.rowsHint");
        },
      },
      total(t("taxes.taxes.layout390.rows3"), "86"),
    ],
  },
  {
    get title() {
      return t("taxes.taxes.layout390.title");
    },
    rows: [
      {
        get label() {
          return t("taxes.taxes.layout390.rowsLabel2");
        },
        cells: ["95"],
        get hint() {
          return t("taxes.taxes.layout390.rowsHint2");
        },
        total: true,
      },
      {
        get label() {
          return t("taxes.taxes.layout390.rowsLabel3");
        },
        cells: ["97"],
        get hint() {
          return t("taxes.taxes.layout390.rowsHint3");
        },
      },
      row(t("taxes.taxes.layout390.contributionsPending"), "662"),
    ],
  },
  {
    get title() {
      return t("taxes.taxes.layout390.operations");
    },
    rows: [
      row(t("taxes.taxes.layout390.operationsRegime"), "99"),
      row(t("taxes.taxes.layout390.operationsCash"), "653"),
      row(t("taxes.taxes.layout390.intraEuServices2"), "103"),
      row(t("taxes.taxes.layout390.exportsOperations"), "104"),
      row(t("taxes.taxes.layout390.operationsWithoutDeduction"), "105"),
      row(t("taxes.taxes.layout390.operations2"), "110"),
      row(t("taxes.taxes.layout390.operationsInvestment2"), "125"),
      total(t("taxes.taxes.layout390.totalOperations"), "108"),
    ],
  },
  {
    get title() {
      return t("taxes.taxes.layout390.operations3");
    },
    columns: [t("common.taxableBase"), t("taxes.taxes.columns.quota")],
    rows: [
      row(t("taxes.taxes.layout390.rows4"), "230", null),
      row(t("taxes.taxes.layout390.vatDeductible"), "232", null),
      row(t("taxes.taxes.layout390.cash"), "654", "655"),
      row(t("taxes.taxes.layout390.rows5"), "656", "657"),
    ],
  },
];

/** Percentage and cap of the hard-to-justify expenses, for the texts that explain them. */
export function hardToJustifyTerms(year: number, quarter?: Quarter) {
  const { rate, cap } = hardToJustifyRule(year, quarter);
  return { rate: Math.round(rate * 100), cap: formatEUR(cap) };
}

export const layout130 = (year: number, quarter: Quarter): FormSection[] => [
  {
    get title() {
      return t("taxes.taxes.layout130.activities");
    },
    rows: [
      row(t("taxes.taxes.layout130.income"), "01"),
      {
        get label() {
          return t("taxes.taxes.layout130.rowsLabel");
        },
        cells: ["02"],
        get hint() {
          return t("taxes.taxes.layout130.rowsHint", hardToJustifyTerms(year, quarter));
        },
      },
      total(t("taxes.taxes.layout130.income2"), "03"),
      row(t("taxes.taxes.layout130.income3"), "04"),
      info(
        t("taxes.taxes.layout130.paymentsQuarters"),
        {
          text: [
            t("taxes.taxes.layout130.rowsText"),
            t("taxes.taxes.layout130.rowsText2"),
            t("taxes.taxes.layout130.rowsText3"),
          ],
        },
        "05",
      ),
      info(t("taxes.taxes.layout130.withholdingsIncomeAccount"), t("taxes.taxes.layout130.withholdingsClients"), "06"),
      total(t("taxes.taxes.layout130.paymentQuarter"), "07"),
    ],
  },
  {
    get title() {
      return t("taxes.taxes.layout130.total");
    },
    rows: [
      row(t("taxes.taxes.layout130.paymentsQuarter"), "12"),
      {
        get label() {
          return t("taxes.taxes.layout130.rowsLabel2");
        },
        cells: ["13"],
        hint: {
          text: [t("taxes.taxes.layout130.rowsHintText"), t("taxes.taxes.layout130.rowsHintText2")],
          table: {
            columns: [
              t("taxes.taxes.layout130.rowsHintTableColumns"),
              t("taxes.taxes.layout130.rowsHintTableColumns2"),
            ],
            rows: [
              [t("taxes.taxes.layout130.rowsHintTableRows"), "100 €"],
              [t("taxes.taxes.layout130.rowsHintTableRows2"), "75 €"],
              [t("taxes.taxes.layout130.rowsHintTableRows3"), "50 €"],
              [t("taxes.taxes.layout130.rowsHintTableRows4"), "25 €"],
            ],
          },
          after: [t("taxes.taxes.layout130.rowsHintAfter")],
        },
      },
      total(t("taxes.taxes.layout130.rows"), "14"),
      {
        get label() {
          return t("taxes.taxes.layout130.rowsLabel3");
        },
        cells: ["15"],
        hint: {
          text: [t("taxes.taxes.layout130.rowsHintText3"), t("taxes.taxes.layout130.rowsHintText4")],
        },
      },
      {
        get label() {
          return t("taxes.taxes.layout130.rowsLabel4");
        },
        cells: ["16"],
        hint: {
          text: [t("taxes.taxes.layout130.rowsHintText5"), t("taxes.taxes.layout130.rowsHintText6")],
        },
      },
      total(t("taxes.taxes.layout130.total2"), "17"),
      totalInfo(
        t("taxes.taxes.layout130.rows2"),
        {
          text: [t("taxes.taxes.layout130.rowsText4"), t("taxes.taxes.layout130.rowsText5")],
        },
        "19",
      ),
    ],
  },
];

/** Expense boxes of form 100 that the books don't fill: they're adjusted by hand. */
const MANUAL_EXPENSE_BOXES_100 = new Set(["0182", "0183", "0188", "0189", "0198", "0205"]);

const EXPENSE_LABELS_100: Record<(typeof EXPENSE_BOXES_100)[number], string> = {
  get "0181"() {
    return t("taxes.taxes.expenseLabels100.purchases");
  },
  get "0182"() {
    return t("taxes.taxes.expenseLabels100.0182");
  },
  get "0183"() {
    return t("taxes.taxes.expenseLabels100.other");
  },
  get "0184"() {
    return t("taxes.taxes.expenseLabels100.0184");
  },
  get "0185"() {
    return t("taxes.taxes.expenseLabels100.chargeBusiness");
  },
  get "0186"() {
    return t("taxes.taxes.expenseLabels100.0186");
  },
  get "0187"() {
    return t("taxes.taxes.expenseLabels100.0187");
  },
  get "0188"() {
    return t("taxes.taxes.expenseLabels100.0188");
  },
  get "0189"() {
    return t("taxes.taxes.expenseLabels100.0189");
  },
  get "0190"() {
    return t("taxes.taxes.expenseLabels100.otherExpenses");
  },
  get "0191"() {
    return t("taxes.taxes.expenseLabels100.expenses");
  },
  get "0192"() {
    return t("taxes.taxes.expenseLabels100.0192");
  },
  get "0193"() {
    return t("taxes.taxes.expenseLabels100.0193");
  },
  get "0194"() {
    return t("taxes.taxes.expenseLabels100.0194");
  },
  get "0198"() {
    return t("taxes.taxes.expenseLabels100.other2");
  },
  get "0199"() {
    return t("taxes.taxes.expenseLabels100.services");
  },
  get "0200"() {
    return t("taxes.taxes.expenseLabels100.0200");
  },
  get "0202"() {
    return t("taxes.taxes.expenseLabels100.otherServices");
  },
  get "0203"() {
    return t("taxes.taxes.expenseLabels100.expenses2");
  },
  get "0205"() {
    return t("taxes.taxes.expenseLabels100.vatSurcharge");
  },
  get "0206"() {
    return t("taxes.taxes.expenseLabels100.other3");
  },
  get "0208"() {
    return t("taxes.taxes.expenseLabels100.0208");
  },
  get "0227"() {
    return t("taxes.taxes.expenseLabels100.0227");
  },
  get "0214"() {
    return t("taxes.taxes.expenseLabels100.losses");
  },
  get "0215"() {
    return t("taxes.taxes.expenseLabels100.0215");
  },
  get "0216"() {
    return t("taxes.taxes.expenseLabels100.expensesActivities");
  },
  get "0217"() {
    return t("taxes.taxes.expenseLabels100.otherConcepts");
  },
};

export function layout100(year: number, simplified: boolean): FormSection[] {
  return [
    {
      title: t("taxes.taxes.layout100.income"),
      rows: [
        row(t("taxes.taxes.layout100.income2"), "0171"),
        row(t("taxes.taxes.layout100.income3"), "0172"),
        row(t("taxes.taxes.layout100.income4"), "0173"),
        row(t("taxes.taxes.layout100.incomeCapital"), "0174"),
        info(t("taxes.taxes.layout100.services"), t("taxes.taxes.layout100.incomeType"), "0175"),
        info(t("taxes.taxes.layout100.vatSurcharge"), t("taxes.taxes.layout100.incomeType"), "0176"),
        info(t("taxes.taxes.layout100.rows"), t("taxes.taxes.layout100.incomeType"), "0177"),
        row(t("taxes.taxes.layout100.otherIncome"), "0178"),
        info(t("taxes.taxes.layout100.rows2"), t("taxes.taxes.layout100.rows3"), "0179"),
        total(t("taxes.taxes.layout100.totalIncome"), "0180"),
      ],
      note: t("taxes.taxes.layout100.boxes"),
    },
    {
      title: t("taxes.taxes.layout100.expenses"),
      rows: [
        ...EXPENSE_BOXES_100.map((box) =>
          MANUAL_EXPENSE_BOXES_100.has(box)
            ? info(EXPENSE_LABELS_100[box], t("taxes.taxes.layout100.expensesType"), box)
            : row(EXPENSE_LABELS_100[box], box),
        ),
        total(t("taxes.taxes.layout100.expenses2"), "0218"),
      ],
    },
    ...(simplified
      ? [
          {
            title: t("taxes.taxes.layout100.normal"),
            rows: [
              row(t("taxes.taxes.layout100.rows4"), leave("0219")),
              row(t("taxes.taxes.layout100.totalExpenses"), leave("0220")),
            ],
            note: t("taxes.taxes.layout100.normal2"),
          },
        ]
      : []),
    {
      title: simplified ? t("taxes.taxes.layout100.title") : t("taxes.taxes.layout100.normal"),
      rows: simplified
        ? [
            row(t("taxes.taxes.layout100.rows5"), "0221"),
            {
              label: t("taxes.taxes.layout100.rowsLabel"),
              cells: ["0222"],
              hint: t("taxes.taxes.layout100.rowsHint", hardToJustifyTerms(year)),
            },
            total(t("taxes.taxes.layout100.totalExpenses2"), "0223"),
          ]
        : [row(t("taxes.taxes.layout100.rows4"), "0219"), total(t("taxes.taxes.layout100.totalExpenses3"), "0220")],
    },
    {
      title: t("taxes.taxes.layout100.income5"),
      rows: [
        total(t("taxes.taxes.layout100.income5"), "0224"),
        info(t("taxes.taxes.layout100.rows6"), t("taxes.taxes.layout100.rows7"), "0225"),
        total(t("taxes.taxes.layout100.income6"), "0226"),
      ],
    },
    {
      title: t("taxes.taxes.layout100.withholdingsPaymentsAccount"),
      rows: [
        info(t("taxes.taxes.layout100.withholdings"), t("taxes.taxes.layout100.rows8"), "0598"),
        info(t("taxes.taxes.layout100.withholdingsActivities"), t("taxes.taxes.layout100.rows9"), "0599"),
        {
          label: t("taxes.taxes.layout100.rowsLabel2"),
          cells: ["0604"],
          hint: t("taxes.taxes.layout100.rowsHint2"),
        },
      ],
    },
  ];
}

const perceptorColumns = () => [
  t("taxes.taxes.perceptorColumns.message"),
  t("taxes.taxes.perceptorColumns.amount"),
  t("taxes.taxes.perceptorColumns.amountWithholdings"),
];

export const layout111 = (): FormSection[] => [
  {
    get title() {
      return t("taxes.taxes.layout111.work");
    },
    columns: perceptorColumns(),
    rows: [
      {
        get label() {
          return t("taxes.taxes.layout111.rowsLabel");
        },
        cells: ["01", "02", "03"],
        get hint() {
          return t("taxes.taxes.layout111.rowsHint");
        },
      },
      info(t("taxes.taxes.layout111.rows"), t("taxes.taxes.layout111.rows2"), "04", "05", "06"),
    ],
    get note() {
      return t("taxes.taxes.layout111.withholdings");
    },
  },
  {
    get title() {
      return t("taxes.taxes.layout111.activities");
    },
    columns: perceptorColumns(),
    rows: [
      {
        get label() {
          return t("taxes.taxes.layout111.rowsLabel");
        },
        cells: ["07", "08", "09"],
        get hint() {
          return t("taxes.taxes.layout111.rowsHint2");
        },
      },
      row(t("taxes.taxes.layout111.rows"), "10", "11", "12"),
    ],
  },
  {
    get title() {
      return t("taxes.taxes.layout111.title");
    },
    columns: perceptorColumns(),
    rows: [row(t("taxes.taxes.layout111.rows3"), "25", "26", "27")],
  },
  {
    get title() {
      return t("taxes.taxes.layout111.total");
    },
    rows: [
      totalInfo(
        t("taxes.taxes.layout111.withholdingsIncomeAccount"),
        t("taxes.taxes.layout111.withholdingsOtherConcepts"),
        "28",
      ),
      info(t("taxes.taxes.layout111.rows4"), t("taxes.taxes.layout111.previous"), "29"),
      totalInfo(t("taxes.taxes.layout111.pay"), t("taxes.taxes.layout111.rows5"), "30"),
    ],
  },
];

/** Boxes of forms 111 and 115 holding a number of perceptors. */
export const COUNT_BOXES_111 = new Set(["01", "04", "07", "10", "25"]);
export const COUNT_BOXES_115 = new Set(["01"]);

export const layout115 = (): FormSection[] => [
  {
    get title() {
      return t("taxes.taxes.layout115.withholdingsIncomeAccount");
    },
    rows: [
      info(t("taxes.taxes.layout115.rows"), t("taxes.taxes.layout115.number"), "01"),
      info(t("taxes.taxes.layout115.baseWithholdingsIncome"), t("taxes.taxes.layout115.baseInvoices"), "02"),
      info(t("taxes.taxes.layout115.withholdingsIncomeAccount"), t("taxes.taxes.layout115.withholdingsInvoices"), "03"),
      info(t("taxes.taxes.layout115.rows2"), t("taxes.taxes.layout115.previous"), "04"),
      totalInfo(t("taxes.taxes.layout115.pay"), t("taxes.taxes.layout115.rows3"), "05"),
    ],
  },
];

/* Questions of the forms that the books don't answer, with what to answer from the tax setup. */

export interface FormAnswer {
  label: string;
  answer: ReactNode;
  /** Box or key of the form, when it has one. */
  box?: string;
}

const yesNo = (yes: boolean) => (yes ? t("taxes.taxes.yesNo.message") : "NO");
const blankAnswer = () => t("taxes.taxes.blank.message");
const uncheckedAnswer = () => t("taxes.taxes.unchecked.message");

/**
 * Identification of the 303. In Q4, `exemption` holds the control that answers whether the filer
 * is exempt from form 390, and the year's volume of operations when they are.
 */
export function answers303(tax: TaxSetup, exemption?: { control: ReactNode; volume: number | null }): FormAnswer[] {
  return [
    { label: t("taxes.taxes.answers303.record"), answer: "NO" },
    {
      label: t("taxes.taxes.answers303.regime"),
      answer: yesNo(tax.vatRegime === "simplified"),
    },
    { label: t("taxes.taxes.answers303.label"), answer: "NO" },
    {
      label: t("taxes.taxes.answers303.regime2"),
      answer: yesNo(tax.vatRegime === "cashBasis"),
    },
    {
      label: t("taxes.taxes.answers303.operations"),
      answer: "NO",
    },
    { label: t("taxes.taxes.answers303.option"), answer: blankAnswer() },
    {
      label: t("taxes.taxes.answers303.option2"),
      answer: blankAnswer(),
    },
    { label: t("taxes.taxes.answers303.label2"), answer: "NO" },
    { label: t("taxes.taxes.answers303.label3"), answer: "NO" },
    {
      label: t("taxes.taxes.answers303.summary"),
      answer: exemption?.control ?? "NO",
    },
    {
      label: t("taxes.taxes.answers303.annualOperations"),
      answer: exemption?.volume == null ? blankAnswer() : yesNo(exemption.volume !== 0),
    },
  ];
}

export function answers390(tax: TaxSetup): FormAnswer[] {
  return [
    { label: t("taxes.taxes.answers390.recordRefundPeriod"), answer: uncheckedAnswer() },
    { label: t("taxes.taxes.answers390.regime"), answer: uncheckedAnswer() },
    { label: t("taxes.taxes.answers390.label"), answer: "NO" },
    {
      label: t("taxes.taxes.answers390.regime2"),
      answer: yesNo(tax.vatRegime === "cashBasis"),
    },
    {
      label: t("taxes.taxes.answers390.operations"),
      answer: "NO",
    },
  ];
}

/** Statistical data of form 390: the activities, main one first, ordered by volume. */
export function activities390(tax: TaxSetup): FormAnswer[] {
  return tax.activities.map((a, i) => ({
    label: `${i === 0 ? t("taxes.taxes.activities390.label") : ""}${i + 1}. ${activityTypeLabel(a.type)}`,
    answer: a.code ? `${a.code} ${a.name}` : a.name,
  }));
}

export function answers100(tax: TaxSetup): FormAnswer[] {
  const main = tax.activities[0];
  return [
    {
      label: t("taxes.taxes.answers100.activity"),
      answer: t("taxes.taxes.answers100.incomeTax"),
      box: "0165",
    },
    {
      label: t("taxes.taxes.answers100.codeTypeActivity"),
      answer: main ? activityTypeLabel(main.type) : t("taxes.taxes.answers100.taxes"),
      box: "0166",
    },
    {
      label: t("taxes.taxes.answers100.label"),
      answer: main?.code ? `${main.code} ${main.name}` : (main?.name ?? t("taxes.taxes.answers100.taxes")),
      box: "0167",
    },
    {
      label: t("taxes.taxes.answers100.method"),
      answer:
        tax.incomeTaxMethod === "normal" ? t("taxes.taxes.answers100.normal") : t("taxes.taxes.answers100.answer"),
      box: "0168",
    },
    { label: t("taxes.taxes.answers100.collections"), answer: blankAnswer(), box: "0169" },
    { label: t("taxes.taxes.answers100.label2"), answer: blankAnswer(), box: "0170" },
  ];
}

const ACTIVITY_TYPE_NAMES: Record<string, string> = {
  get A01() {
    return t("taxes.taxes.activityTypeNames.a01");
  },
  get A02() {
    return t("taxes.taxes.activityTypeNames.a02");
  },
  get A03() {
    return t("taxes.taxes.activityTypeNames.activities");
  },
  get A04() {
    return t("taxes.taxes.activityTypeNames.activities2");
  },
  get A05() {
    return t("taxes.taxes.activityTypeNames.activities3");
  },
  get B01() {
    return t("taxes.taxes.activityTypeNames.activity");
  },
  get B02() {
    return t("taxes.taxes.activityTypeNames.activity2");
  },
  get B03() {
    return t("taxes.taxes.activityTypeNames.activity3");
  },
  get B04() {
    return t("taxes.taxes.activityTypeNames.b04");
  },
  get B05() {
    return t("taxes.taxes.activityTypeNames.activity4");
  },
  get B06() {
    return t("taxes.taxes.activityTypeNames.activities4");
  },
  get C() {
    return t("taxes.taxes.activityTypeNames.activities5");
  },
};

const activityTypeLabel = (type: string) => (ACTIVITY_TYPE_NAMES[type] ? `${type} ${ACTIVITY_TYPE_NAMES[type]}` : type);
