import { t } from "@/i18n";
import {
  DEFAULT_ORGANIZATION_SETTINGS,
  documentFontSchema,
  type DocumentKind,
  type DocumentLook,
  type DocumentSettings,
  type InvoiceSeriesDefinition,
  type InvoiceSettings,
  type InvoiceTemplate,
  type SalesKind,
} from "@cuentalibre/contracts";
import { createStore } from "@/data/store";
import { syncSettings } from "@/data/sync";
import { initialNoteTemplates } from "@/mocks/invoicing";

export const TEMPLATES: { value: InvoiceTemplate; label: string }[] = [
  {
    value: "classic",
    get label() {
      return t("sales.invoiceSettings.templates.classicLabel");
    },
  },
  {
    value: "classicTraditional",
    get label() {
      return t("sales.invoiceSettings.templates.classicTraditionalLabel");
    },
  },
  {
    value: "modern",
    get label() {
      return t("sales.invoiceSettings.templates.modernLabel");
    },
  },
  {
    value: "modernTraditional",
    get label() {
      return t("sales.invoiceSettings.templates.modernTraditionalLabel");
    },
  },
  {
    value: "elegant",
    get label() {
      return t("sales.invoiceSettings.templates.elegantLabel");
    },
  },
  {
    value: "elegantTraditional",
    get label() {
      return t("sales.invoiceSettings.templates.elegantTraditionalLabel");
    },
  },
  {
    value: "avantGarde",
    get label() {
      return t("sales.invoiceSettings.templates.avantGardeLabel");
    },
  },
];

export const FONTS = documentFontSchema.options;

export const DEFAULT_SETTINGS: InvoiceSettings = {
  ...DEFAULT_ORGANIZATION_SETTINGS.invoiceSettings,
  noteTemplates: initialNoteTemplates,
};

const settings = createStore<InvoiceSettings>(DEFAULT_SETTINGS);
syncSettings("invoiceSettings", settings.set);

export function useInvoiceSettings(): InvoiceSettings {
  return settings.use();
}

export const invoiceSettingsStore = {
  get: settings.get,
  update(changes: Partial<InvoiceSettings>) {
    const next = { ...settings.get(), ...changes };
    return settings.write(next, [{ type: "saveSettings", section: "invoiceSettings", data: next }]);
  },
  /** Creates a series or changes one; a built-in series is stored once it changes. */
  saveSeries(series: InvoiceSeriesDefinition) {
    const stored = settings.get().series ?? [];
    const exists = stored.some((s) => s.id === series.id);
    return invoiceSettingsStore.update({
      series: exists ? stored.map((s) => (s.id === series.id ? series : s)) : [...stored, series],
    });
  },
  removeSeries(id: string) {
    return invoiceSettingsStore.update({ series: (settings.get().series ?? []).filter((s) => s.id !== id) });
  },
  setDefaultSeries(series: InvoiceSeriesDefinition) {
    return invoiceSettingsStore.update({
      defaultSeries: { ...settings.get().defaultSeries, [series.type]: series.id },
    });
  },
};

/* ─────────────────── Drafts, quotes and delivery notes ─────────────────── */

export const DEFAULT_DOCUMENT_SETTINGS = DEFAULT_ORGANIZATION_SETTINGS.documentSettings;

const documentSettings = createStore(DEFAULT_DOCUMENT_SETTINGS);
syncSettings("documentSettings", documentSettings.set);

export function useDocumentSettings(kind: DocumentKind): DocumentSettings {
  return documentSettings.use()[kind];
}

export const documentSettingsStore = {
  get: (kind: DocumentKind) => documentSettings.get()[kind],
  update(kind: DocumentKind, changes: Partial<DocumentSettings>) {
    const all = documentSettings.get();
    const next = { ...all, [kind]: { ...all[kind], ...changes } };
    return documentSettings.write(next, [{ type: "saveSettings", section: "documentSettings", data: next }]);
  },
};

/** What the PDF of a document prints and how it looks, from its kind's settings. */
export interface PrintOptions {
  look: DocumentLook;
  showProductUnits: boolean;
  showServicePeriod: boolean;
  /** Invoices only; the other kinds have no such setting. */
  showOperationDate: boolean;
  /** Invoices only: drafts always print it. */
  showPaymentMethod: boolean;
  showPrices: boolean;
  showTaxes: boolean;
  hideZeroTaxes: boolean;
  hideNoteTitles: boolean;
  footer: string;
  /** Shared by every kind; set in the invoice settings. */
  logo?: string;
}

/** From the saved settings, or from `draft`: the settings of that kind being edited. */
export function printOptions(kind: SalesKind, draft?: InvoiceSettings | DocumentSettings): PrintOptions {
  if (kind === "invoice") {
    const s = (draft as InvoiceSettings | undefined) ?? settings.get();
    return {
      look: lookOf(s),
      showProductUnits: s.showProductUnits,
      showServicePeriod: s.showServicePeriod,
      showOperationDate: s.showOperationDate,
      showPaymentMethod: s.showPaymentMethod,
      showPrices: true,
      showTaxes: true,
      hideZeroTaxes: s.hideZeroTaxes,
      hideNoteTitles: s.hideNoteTitles,
      footer: s.footer,
      logo: s.logo,
    };
  }
  const s = (draft as DocumentSettings | undefined) ?? documentSettings.get()[kind];
  return {
    look: lookOf(s),
    showProductUnits: s.showProductUnits,
    showServicePeriod: s.showServicePeriod,
    showOperationDate: false,
    showPaymentMethod: true,
    showPrices: s.showPrices,
    showTaxes: kind === "deliveryNote" || s.showTaxes,
    hideZeroTaxes: kind !== "deliveryNote" && s.hideZeroTaxes,
    hideNoteTitles: s.hideNoteTitles,
    footer: s.footer,
    logo: settings.get().logo,
  };
}

const lookOf = ({ template, font, textColor, lineColor, backgroundColor, language, numberFormat }: DocumentLook) => ({
  template,
  font,
  textColor,
  lineColor,
  backgroundColor,
  language,
  numberFormat,
});
