import { localizedOption, t, type LocalizedOption } from "@/i18n";
import {
  checkSpanishTaxId,
  formatIban,
  isValidEmail,
  isValidIban,
  missingIssuerFields,
  type IssuerField,
} from "@cuentalibre/core";
import type {
  BusinessKind,
  BusinessProfile,
  FiscalRegion,
  IncomeTaxMethod,
  PaymentMethod,
  PaymentMethodType,
  TaxSetup,
  VatRegime,
} from "@cuentalibre/contracts";
import type { BadgeProps } from "@cuentalibre/ui/components/badge";
import type { Option } from "@/features/sales/sales-model";
import { settingsStore, useSettings, type Settings } from "./settings-store";

export const SETTINGS_PATH = "/configuracion";
export const BUSINESS_PATH = "/configuracion/empresa";
export const TAX_SETTINGS_PATH = "/configuracion/impuestos";
export const PAYMENT_METHODS_PATH = "/configuracion/formas-de-cobro-y-pago";
/** Old addresses of the payment methods, from when they hung from treasury accounts. */
export const OLD_PAYMENT_METHODS_PATHS = ["/configuracion/cuentas", "/configuracion/metodos-de-pago"];
export const INVOICE_SETTINGS_PATH = "/configuracion/facturas";
export const PROFILE_PATH = "/configuracion/datos-personales";
export const ACCESS_PATH = "/configuracion/credenciales";
export const DRAFT_SETTINGS_PATH = "/configuracion/facturas-borrador";
export const QUOTE_SETTINGS_PATH = "/configuracion/presupuestos";
export const DELIVERY_NOTE_SETTINGS_PATH = "/configuracion/albaranes";
export const CONTACT_SETTINGS_PATH = "/configuracion/clientes-proveedores";
export const USERS_PATH = "/configuracion/usuarios";
export const TAGS_PATH = "/configuracion/etiquetas";
export const PREFERENCES_PATH = "/configuracion/filtros-de-listados";
export const EMAIL_TEMPLATES_PATH = "/configuracion/plantillas-correo";
export const API_KEYS_PATH = "/configuracion/api";
export const HELP_PATH = "/configuracion/ayuda";
export const FILES_PATH = "/configuracion/archivos";
/** Where Stripe sends people back to, after paying or managing their subscription. */
export const BILLING_PATH = "/configuracion/plan";

/* ───────────────────────────── Business profile ───────────────────────────── */

export const BUSINESS_KINDS: Option<BusinessKind>[] = [
  {
    value: "selfEmployed",
    get label() {
      return t("settings.settings.businessKinds.selfEmployedLabel");
    },
  },
  {
    value: "company",
    get label() {
      return t("settings.settings.businessKinds.companyLabel");
    },
  },
];

export type ProfileErrors = Partial<Record<keyof BusinessProfile, string>>;

/** A self-employed worker files with their NIF or NIE; a company with its CIF. */
export function taxIdError(kind: BusinessKind, taxId: string): string | undefined {
  const check = checkSpanishTaxId(taxId);
  if (!check.valid) {
    if (check.reason === "empty") return t("settings.settings.taxIdError.enterTaxId");
    if (check.reason === "checksum") return t("settings.settings.taxIdError.message");
    return t("settings.settings.taxIdError.formatTaxId");
  }
  if (kind === "selfEmployed" && check.kind === "cif") return t("settings.settings.taxIdError.message2");
  if (kind === "company" && check.kind !== "cif") return t("settings.settings.taxIdError.message3");
  return undefined;
}

/** What stops the profile from being saved: the tax ID, the name and a well-formed email. */
export function profileErrors(p: BusinessProfile): ProfileErrors {
  const errors: ProfileErrors = {};
  const taxId = taxIdError(p.kind, p.taxId);
  if (taxId) errors.taxId = taxId;
  if (p.kind === "selfEmployed") {
    if (!p.firstName.trim()) errors.firstName = t("settings.settings.profileErrors.enterName");
    if (!p.lastName.trim()) errors.lastName = t("settings.settings.profileErrors.enter");
  } else if (!p.legalName.trim()) errors.legalName = t("settings.settings.profileErrors.enterLegal");
  if (p.email.trim() && !isValidEmail(p.email)) errors.email = t("settings.settings.profileErrors.message");
  return errors;
}

const ISSUER_FIELD_LABELS: Record<IssuerField, string> = {
  get taxId() {
    return t("settings.settings.issuerFieldLabels.taxId");
  },
  get firstName() {
    return t("settings.settings.issuerFieldLabels.name");
  },
  get lastName() {
    return t("settings.settings.issuerFieldLabels.lastName");
  },
  get legalName() {
    return t("settings.settings.issuerFieldLabels.legal");
  },
  get address() {
    return t("settings.settings.issuerFieldLabels.address");
  },
  get postalCode() {
    return t("settings.settings.issuerFieldLabels.code");
  },
  get city() {
    return t("settings.settings.issuerFieldLabels.city");
  },
};

/**
 * What the profile lacks to issue invoices, with its verb, as in "falta el NIF"
 * or "faltan la dirección y el código postal"; null when it has it all.
 */
export function missingIssuerData(profile: BusinessProfile): string | null {
  const labels = missingIssuerFields(profile).map((field) => ISSUER_FIELD_LABELS[field]);
  if (labels.length === 0) return null;
  const list = new Intl.ListFormat("es", { type: "conjunction" }).format(labels);
  return `${labels.length === 1 ? "falta" : "faltan"} ${list}`;
}

/** Full name of a self-employed worker, or the company's legal name. */
export function fullName(profile: BusinessProfile): string {
  if (profile.kind === "company") return profile.legalName.trim();
  return [profile.firstName, profile.lastName, profile.secondLastName]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");
}

/** The name printed on invoices and reports. */
export const businessName = (profile: BusinessProfile) => profile.tradeName.trim() || fullName(profile);

/** The name on the account menu: the business name, or the email until the profile is filled in. */
export const accountName = (profile: BusinessProfile) => businessName(profile) || profile.email.trim();

/** "Calle del Pez 12, 3º B · 28004 Madrid", for the invoice header. */
export function addressLine(profile: BusinessProfile): string {
  const town = [profile.postalCode, profile.city]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");
  return [profile.address.trim(), town].filter(Boolean).join(" · ");
}

export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "?";
}

/* ───────────────────────────────── Taxes ───────────────────────────────── */

export const REGIONS: Option<FiscalRegion>[] = [
  {
    value: "peninsula",
    get label() {
      return t("settings.settings.regions.peninsulaLabel");
    },
  },
  {
    value: "canarias",
    get label() {
      return t("settings.settings.regions.canariasLabel");
    },
  },
  {
    value: "ceutaMelilla",
    get label() {
      return t("settings.settings.regions.ceutaMelillaLabel");
    },
  },
  {
    value: "navarra",
    get label() {
      return t("settings.settings.regions.navarraLabel");
    },
  },
  {
    value: "alava",
    get label() {
      return t("settings.settings.regions.alavaLabel");
    },
  },
  {
    value: "vizcaya",
    get label() {
      return t("settings.settings.regions.vizcayaLabel");
    },
  },
  {
    value: "guipuzcoa",
    get label() {
      return t("settings.settings.regions.guipuzcoaLabel");
    },
  },
];

export const INCOME_TAX_METHODS: Option<IncomeTaxMethod>[] = [
  {
    value: "simplified",
    get label() {
      return t("settings.settings.incomeTaxMethods.simplifiedLabel");
    },
  },
  {
    value: "normal",
    get label() {
      return t("settings.settings.incomeTaxMethods.normalLabel");
    },
  },
  {
    value: "modules",
    get label() {
      return t("settings.settings.incomeTaxMethods.modulesLabel");
    },
  },
];

export const VAT_REGIMES: Option<VatRegime>[] = [
  {
    value: "general",
    get label() {
      return t("settings.settings.vatRegimes.generalLabel");
    },
  },
  {
    value: "cashBasis",
    get label() {
      return t("settings.settings.vatRegimes.cashBasisLabel");
    },
  },
  {
    value: "simplified",
    get label() {
      return t("settings.settings.vatRegimes.simplifiedLabel");
    },
  },
  {
    value: "surcharge",
    get label() {
      return t("settings.settings.vatRegimes.surchargeLabel");
    },
  },
];

const label = <T extends string>(options: Option<T>[], value: T) =>
  options.find((o) => o.value === value)?.label ?? value;
export const regionLabel = (region: FiscalRegion) => label(REGIONS, region);
export const incomeTaxMethodLabel = (method: IncomeTaxMethod) => label(INCOME_TAX_METHODS, method);
/** How the business's profit is taxed: a company pays corporate tax, a self-employed worker IRPF by its method. */
export const profitTaxLabel = (kind: BusinessKind, method: IncomeTaxMethod) =>
  kind === "company" ? t("settings.settings.profitTaxLabel.tax") : incomeTaxMethodLabel(method);
export const vatRegimeLabel = (regime: VatRegime) => label(VAT_REGIMES, regime);

/**
 * What the tax pages can't compute for this setup. cuentalibre prepares forms 303 and 130 of the
 * common territory, general VAT regime and direct estimation; anything else is flagged.
 */
export function unsupportedSetup(tax: Pick<TaxSetup, "region" | "incomeTaxMethod" | "vatRegime">): string[] {
  const notes: string[] = [];
  if (tax.region === "canarias") notes.push(t("settings.settings.unsupportedSetup.message"));
  if (tax.region === "ceutaMelilla") notes.push(t("settings.settings.unsupportedSetup.message2"));
  if (["navarra", "alava", "vizcaya", "guipuzcoa"].includes(tax.region))
    notes.push(t("settings.settings.unsupportedSetup.forms"));
  if (tax.incomeTaxMethod === "modules") notes.push(t("settings.settings.unsupportedSetup.paymentForm"));
  if (tax.vatRegime === "simplified") notes.push(t("settings.settings.unsupportedSetup.regimeContribution"));
  if (tax.vatRegime === "surcharge") notes.push(t("settings.settings.unsupportedSetup.surcharge"));
  if (tax.vatRegime === "cashBasis") notes.push(t("settings.settings.unsupportedSetup.cashVat"));
  return notes;
}

/** Activity types of forms 036/037. Their epígrafes live in the lazily loaded IAE catalog. */
export const ACTIVITY_TYPES: { group: string; options: Option[] }[] = [
  {
    get group() {
      return t("settings.settings.activityTypes.activities");
    },
    options: [
      {
        value: "A01",
        get label() {
          return t("settings.settings.activityTypes.a01Label");
        },
      },
      {
        value: "A02",
        get label() {
          return t("settings.settings.activityTypes.a02Label");
        },
      },
      {
        value: "A03",
        get label() {
          return t("settings.settings.activityTypes.a03Label");
        },
      },
      {
        value: "A04",
        get label() {
          return t("settings.settings.activityTypes.a04Label");
        },
      },
      {
        value: "A05",
        get label() {
          return t("settings.settings.activityTypes.a05Label");
        },
      },
    ],
  },
  {
    get group() {
      return t("settings.settings.activityTypes.activities2");
    },
    options: [
      {
        value: "B01",
        get label() {
          return t("settings.settings.activityTypes.b01Label");
        },
      },
      {
        value: "B02",
        get label() {
          return t("settings.settings.activityTypes.b02Label");
        },
      },
      {
        value: "B03",
        get label() {
          return t("settings.settings.activityTypes.b03Label");
        },
      },
      {
        value: "B04",
        get label() {
          return t("settings.settings.activityTypes.b04Label");
        },
      },
      {
        value: "B05",
        get label() {
          return t("settings.settings.activityTypes.b05Label");
        },
      },
      {
        value: "B06",
        get label() {
          return t("settings.settings.activityTypes.b06Label");
        },
      },
    ],
  },
  {
    get group() {
      return t("settings.settings.activityTypes.group");
    },
    options: [
      {
        value: "C",
        get label() {
          return t("settings.settings.activityTypes.optionsLabel");
        },
      },
    ],
  },
];

/** The options in effect for forms 130 and 100. */
export const taxOptions = () => {
  const { incomeTaxMethod, installments } = settingsStore.get().tax;
  return { simplified: incomeTaxMethod !== "normal", installments };
};

/** Whether the business pays IRPF installments for a year: a company never does, nor someone exempt from them. */
export const paysInstallments = ({ profile, tax }: Pick<Settings, "profile" | "tax">, year: number) =>
  profile.kind === "selfEmployed" && tax.installments?.[year]?.method !== "exempt";

/* ───────────────────────────── Payment methods ───────────────────────────── */

export const METHOD_TYPES: LocalizedOption<PaymentMethodType>[] = [
  localizedOption("cash", "settings.settings.methodTypes.cashLabel"),
  localizedOption("card", "settings.settings.methodTypes.cardLabel"),
  localizedOption("transfer", "settings.settings.methodTypes.transferLabel"),
  localizedOption("directDebit", "settings.settings.methodTypes.directDebitLabel"),
  localizedOption("promissory", "settings.settings.methodTypes.promissoryLabel"),
  localizedOption("paypal", "settings.settings.methodTypes.paypalLabel"),
];

export const methodTypeLabel = (type: PaymentMethodType) => label(METHOD_TYPES, type);

export const ACTIVE_STATUS: Record<"active" | "inactive", { label: string; tone: BadgeProps["tone"] }> = {
  active: {
    get label() {
      return t("common.active");
    },
    tone: "success",
  },
  inactive: {
    get label() {
      return t("common.inactive");
    },
    tone: "neutral",
  },
};

/** Methods that go through a bank account, and so may name its IBAN. */
export const isBankMethod = (type: PaymentMethodType) =>
  type === "transfer" || type === "directDebit" || type === "promissory";

/** What the method's number holds; cash has none. */
export function numberLabel(type: PaymentMethodType): string | null {
  if (type === "cash") return null;
  if (type === "paypal") return t("settings.settings.numberLabel.message");
  if (type === "card") return t("settings.settings.numberLabel.numberCard");
  return "IBAN";
}

/** IBANs grouped in fours; card numbers masked; anything else as typed. */
export function displayNumber(method: Pick<PaymentMethod, "type" | "number">): string {
  if (isBankMethod(method.type) && isValidIban(method.number)) return formatIban(method.number);
  return method.type === "card" ? maskNumber(method.number) : method.number;
}

/** Masks all but the last four digits: "•••• 4821". Short numbers are shown whole. */
export function maskNumber(number: string): string {
  const digits = number.replace(/\s+/g, "");
  if (digits.length <= 4 || digits.includes("@")) return number;
  return `•••• ${digits.slice(-4)}`;
}

const sortDefaultFirst = (methods: PaymentMethod[], defaultId: string) =>
  [...methods].sort((a, b) => Number(b.id === defaultId) - Number(a.id === defaultId));

/** Every payment method, the default first. */
export function usePaymentMethods(): PaymentMethod[] {
  const { paymentMethods, defaultPaymentMethodId } = useSettings();
  return sortDefaultFirst(paymentMethods, defaultPaymentMethodId);
}

/*
 * Forms and lists read the methods when they render rather than subscribing: they only change
 * on the settings page, and every page renders afresh when it opens.
 */

/** Options for a payment method select: the active methods, default first, plus `currentId` if it was deactivated. */
export function paymentMethodOptions(currentId?: string): Option[] {
  const { paymentMethods, defaultPaymentMethodId } = settingsStore.get();
  return sortDefaultFirst(paymentMethods, defaultPaymentMethodId)
    .filter((m) => m.active || m.id === currentId)
    .map((m) => ({
      value: m.id,
      label: m.active ? m.name : t("settings.settings.paymentMethodOptions.label", { name: m.name }),
    }));
}

/** The method proposed on new documents: the default one while it's active. */
export function defaultPaymentMethodId(): string {
  const { paymentMethods, defaultPaymentMethodId: id } = settingsStore.get();
  return paymentMethods.find((m) => m.id === id && m.active)?.id ?? paymentMethods.find((m) => m.active)?.id ?? "";
}

export function paymentMethodName(id: string): string | undefined {
  return settingsStore.get().paymentMethods.find((m) => m.id === id)?.name;
}
