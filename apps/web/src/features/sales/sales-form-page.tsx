import { useIssuance } from "./issuance";
import { t } from "@/i18n";
import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronDown, FilePen, Mail, Pencil, Plus, Settings } from "lucide-react";
import {
  DEFAULT_RECTIFICATION,
  newId,
  WITHHOLDING_RATES,
  addDays,
  defaultIncomeAccount,
  applyRate,
  cents,
  invoiceTotals,
  isSupportedDate,
  lineBase,
  operationChargesVat,
  rectifiedPastZero,
  unrectifiedLines,
  substitutionLines,
  toIsoDate,
  type Cents,
  type InvoiceLine,
  type OperationType,
  type Rectification,
  type WithholdingKind,
  viesCheckIsCurrent,
} from "@cuentalibre/core";
import type {
  Contact,
  IncomeType,
  InvoiceSeries,
  InvoiceSeriesDefinition,
  RentalLocation,
  SalesDocument,
  SalesKind,
  SalesLine,
} from "@cuentalibre/contracts";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@cuentalibre/ui/components/dropdown-menu";
import { Input, Textarea } from "@cuentalibre/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@cuentalibre/ui/components/select";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { useFormErrors } from "@/components/form-error-summary";
import { BackLink, Notice, Page, PageHeader } from "@/components/page";
import { stockShortageMessage } from "@/features/catalog/catalog-store";
import { lockedMessage } from "@/features/closing/closing-model";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { LockedNotice } from "@/features/closing/locked-notice";
import { isIntraEu } from "@/features/contacts/contacts-model";
import { contactsStore, useContacts } from "@/features/contacts/contacts-store";
import { NewContactDialog } from "@/features/contacts/new-contact-dialog";
import { clientFailsVies } from "@/features/contacts/vies";
import { formatDate, formatDecimalInput, formatEurosInput, parseEuros } from "@/lib/format";
import { defaultPaymentMethodId, missingIssuerData, paymentMethodOptions } from "@/features/settings/settings-model";
import { MethodDialog } from "@/features/settings/method-dialog";
import { SettingsLink } from "@/features/settings/settings-parts";
import { settingsStore, useSettings } from "@/features/settings/settings-store";
import {
  LinesEditor,
  TagsField,
  Totals,
  emptyLine,
  linesError,
  parseLine,
  toLineDraft,
  toLines,
  type LineDraft,
} from "./document-editor";
import {
  CLIENT_DEFAULT,
  CheckField,
  Field,
  GroupedSelect,
  LocaleFields,
  Section,
  SectionsAtAGlance,
} from "./form-fields";
import { defaultNumberFormat } from "./invoice-locale";
import { documentSettingsStore, invoiceSettingsStore, useInvoiceSettings } from "./invoice-settings";
import {
  INCOME_TYPE_GROUPS,
  KINDS,
  OPERATION_TYPES,
  RECTIFICATION_METHODS,
  RECTIFICATION_REASONS,
  RENTAL_LOCATIONS,
  WITHHOLDING_GROUPS,
  clientOf,
  defaultSeries,
  groupLinesByTax,
  invoiceSeriesList,
  laterInvoice,
  linesToRectify,
  originalToRectify,
  outOfOrderInvoice,
  rectifyingInvoicesOf,
  nextNumber,
  periodKeyOf,
  printedDocument,
  seriesGroups,
  seriesOf,
  seriesRefOf,
  type SeriesRef,
} from "./sales-model";
import { SeriesDialog } from "./series-dialog";
import { canSendEmail } from "@/data/email";
import { SendDialog, sendWithMailClient } from "./document-dialogs";
import { RecordDetail } from "./verifactu";
import { IssueConfirmDialog, type IssueSummary } from "./issue-confirm-dialog";
import { CensusCheck } from "@/features/contacts/census";
import { IssuedNotice } from "./issued-notice";
import { IssuerDialog } from "./issuer-dialog";
import { IssuerNotice } from "./issuer-notice";
import { salesStore, useSalesDocuments } from "./sales-store";

const DUE_TERMS = [30, 60, 90] as const;
const SETTINGS_PATH = "/configuracion/facturas";
/** Value of the "Crear nueva serie" entry of the series select; series ids are UUIDs or the series types. */
const NEW_SERIES = "new";
/** Radix Select can't hold an empty value: this stands for "no client". */
const NO_CLIENT = "none";

interface FormState {
  clientId: string;
  number: string;
  series: InvoiceSeries;
  /** Custom series of an invoice; absent for the built-in one of `series`. */
  seriesId?: string;
  rectifiesId: string;
  rectification: Rectification;
  issuedOn: string;
  dueOn: string | null;
  incomeType: IncomeType;
  withholding: WithholdingKind;
  operationType: OperationType;
  operationOn: string;
  cashBasis: boolean;
  rental: boolean;
  rentalLocation: RentalLocation;
  cadastralRef: string;
  markPaid: boolean;
  paidOn: string;
  paymentMethodId: string;
  lines: LineDraft[];
  supplies: string;
  publicNotes: string;
  privateNotes: string;
  tags: string[];
  language: string;
  numberFormat: string;
}

type Errors = Partial<
  Record<"clientId" | "number" | "rectifiesId" | "issuedOn" | "operationType" | "lines" | "paymentMethodId", string>
>;

/** What happens after saving, from the create button's menu. */
type AfterSave = "list" | "edit" | "send";

/**
 * A copy of a rectifying invoice by substitution is a new invoice like the one
 * it issued: its original is already rectified, so it can't be replaced again.
 */
const copiesSubstitution = (base: SalesDocument | undefined, isCopy: boolean, rectify: boolean) =>
  isCopy && !rectify && base?.kind === "invoice" && base.rectification?.method === "substitution";

/**
 * Invoices and drafts keep the series they have; a new one, a rectifying one,
 * and a copy or a draft in an inactive series take the default series of
 * their type. The other kinds have a single series of their own.
 */
function initialSeries(kind: SalesKind, base: SalesDocument | undefined, isCopy: boolean, rectify: boolean): SeriesRef {
  if (kind !== "invoice" && kind !== "draft") return { series: "normal" };
  if (rectify) return seriesRefOf(defaultSeries("rectifying"));
  if (copiesSubstitution(base, isCopy, rectify)) return seriesRefOf(defaultSeries("normal"));
  if (base && (base.kind === "invoice" || base.kind === "draft")) {
    const own = seriesOf(base);
    // Drafts don't show their series, so they can't stay in one deactivated since
    return (isCopy || base.kind === "draft") && own.active === false
      ? seriesRefOf(defaultSeries(own.type))
      : seriesRefOf(own);
  }
  return seriesRefOf(defaultSeries("normal"));
}

/** The form starts from an existing document (edit), a source to copy (duplicate, rectify, convert) or blank. */
function initialState(kind: SalesKind, base: SalesDocument | undefined, isCopy: boolean, rectify: boolean): FormState {
  const today = toIsoDate(new Date());
  const issuedOn = isCopy || !base ? today : base.issuedOn;
  // Only invoices have rectifying series; the other kinds have a single series of their own
  const { series, seriesId } = initialSeries(kind, base, isCopy, rectify);
  const dueOn = KINDS[kind].dueLabel === null ? null : isCopy || !base ? addDays(issuedOn, 30) : base.dueOn;
  // Invoicing a delivery note copies its lines or, if the settings say so, one line per tax rate
  const groupedOnInvoice =
    kind === "invoice" &&
    isCopy &&
    base?.kind === "deliveryNote" &&
    !documentSettingsStore.get("deliveryNote").keepLinesOnInvoice;
  const number =
    base && !isCopy && base.number ? base.number : nextNumber(kind, { series, seriesId }, issuedOn, salesStore.all());
  const rectified = base?.rectifiesId && salesStore.all().find((d) => d.id === base.rectifiesId);
  // A substitution is edited as the invoice that replaces the original
  const shown = base && !rectify ? printedDocument(base, rectified || undefined) : base;
  const unlinked = copiesSubstitution(base, isCopy, rectify);
  // Rectifying a rectifying invoice rectifies its original again, undoing it
  const original = rectify && base ? originalToRectify(base, salesStore.all()) : undefined;

  return {
    clientId: base?.clientId ?? "",
    number,
    series,
    seriesId,
    rectifiesId: rectify ? (original?.id ?? "") : unlinked ? "" : (base?.rectifiesId ?? ""),
    rectification: (!rectify && !unlinked && base?.rectification) || DEFAULT_RECTIFICATION,
    issuedOn,
    dueOn,
    incomeType: base?.incomeType ?? defaultIncomeAccount(settingsStore.get().tax.activities[0]),
    withholding: base?.withholding ?? settingsStore.get().tax.defaultWithholding,
    operationType: base?.operationType ?? "national",
    operationOn: (!isCopy && base?.operationOn) || "",
    cashBasis: base?.cashBasis ?? false,
    rental: base?.rental ?? false,
    rentalLocation: base?.rentalLocation ?? "spain",
    cadastralRef: base?.cadastralRef ?? "",
    markPaid: !isCopy && base?.status === "paid",
    paidOn: (!isCopy && base?.payments?.at(-1)?.date) || issuedOn,
    paymentMethodId: base?.payments?.at(-1)?.paymentMethodId ?? defaultPaymentMethodId(),
    lines: (rectify && base
      ? linesToRectify(base, salesStore.all())
      : groupedOnInvoice
        ? groupLinesByTax(base!)
        : shown?.lines
    )?.map((l) => toLineDraft(l)) ?? [emptyLine(settingsStore.get().tax.defaultVatRate)],
    supplies: shown?.supplies ? formatEurosInput(shown.supplies) : "0",
    publicNotes:
      rectify && original?.number
        ? t("sales.salesForm.initialState.invoice", { number: original.number })
        : unlinked &&
            rectified &&
            base?.publicNotes === t("sales.salesForm.initialState.invoice", { number: rectified.number })
          ? ""
          : (base?.publicNotes ?? ""),
    privateNotes: isCopy ? "" : (base?.privateNotes ?? ""),
    tags: base?.tags ?? [],
    language: base?.language ?? "",
    numberFormat: base?.numberFormat ?? "",
  };
}

/**
 * What a new rectifying invoice starts from: the original's quantities
 * reversed, less what earlier rectifying invoices took, or those of the
 * rectifying invoice it undoes.
 */
function rectifyNotice(source: SalesDocument, rectification: Rectification) {
  if (source.series === "rectifying")
    return t("sales.salesForm.rectifyNotice.invoiceCorrective", { number: source.number });
  if (rectification.method !== "differences")
    return t("sales.salesForm.rectifyNotice.invoice", { number: source.number });
  const earlier = rectifyingInvoicesOf(source.id, salesStore.all()).length > 0;
  return t("sales.salesForm.rectifyNotice.invoice2", {
    number: source.number,
    value: earlier ? t("sales.salesForm.rectifyNotice.remainingNegative") : t("sales.salesForm.rectifyNotice.negative"),
  });
}

/** "la factura" → "Información de la factura"; "el presupuesto" → "Información del presupuesto". */
const infoTitle = (noun: string) =>
  t("sales.salesForm.infoTitle.information", { replace: noun.replace(/^el /, "del ").replace(/^la /, "de la ") });

export function SalesFormPage({ kind: routeKind }: { kind: SalesKind }) {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const documents = useSalesDocuments();
  const existing = id ? documents.find((doc) => doc.id === id) : undefined;

  if (id && !existing) {
    const config = KINDS[routeKind];
    return (
      <Page>
        <PageHeader
          title={t("sales.salesForm.salesFormPage.title")}
          description={t("sales.salesForm.salesFormPage.document")}
        />
        <Link to={config.path} className={cn(buttonVariants({ variant: "secondary" }), "self-start")}>
          {t("sales.salesForm.salesFormPage.back", { lowerCase: config.title.toLowerCase() })}
        </Link>
      </Page>
    );
  }

  const source = !existing ? salesStore.get(params.get("desde") ?? "") : undefined;
  return (
    <SectionsAtAGlance when={Boolean(existing)}>
      <SalesForm
        // A new ?desde= starts over
        key={existing?.id ?? source?.id ?? "new"}
        kind={existing?.kind ?? routeKind}
        existing={existing}
        source={source}
        rectify={params.get("rectificar") === "1"}
        presetClient={!existing && !source ? contactsStore.get("client", params.get("cliente") ?? "") : undefined}
      />
    </SectionsAtAGlance>
  );
}

interface SalesFormProps {
  kind: SalesKind;
  existing?: SalesDocument;
  source?: SalesDocument;
  rectify: boolean;
  /** From "Nueva factura" on a client's sheet. */
  presetClient?: Contact;
}

/** What a client's sheet proposes for their documents: withholding, collection method, intra-EU and discount. */
function withClientDefaults(form: FormState, client: Contact): FormState {
  const intraEu = isIntraEu(client);
  const operationType = intraEu ? "intraEu" : form.operationType === "intraEu" ? "national" : form.operationType;
  const vat = operationChargesVat(operationType);
  const discount = client.discount ? formatDecimalInput(client.discount) : null;
  return {
    ...form,
    clientId: client.id,
    withholding: intraEu ? "none" : (client.withholding ?? form.withholding),
    paymentMethodId: client.paymentMethodId ?? form.paymentMethodId,
    operationType,
    lines: form.lines.map((l) => ({
      ...l,
      ...(vat !== operationChargesVat(form.operationType) && { vatRate: vat ? 0.21 : 0, surchargeRate: 0 }),
      // Only lines still without a discount take the client's
      ...(discount && (l.discount === "0" || l.discount === "") && { discount }),
    })),
  };
}

function SalesForm({ kind, existing, source, rectify, presetClient }: SalesFormProps) {
  const navigate = useNavigate();
  const config = KINDS[kind];
  const [form, setForm] = useState(() => {
    const initial = initialState(kind, existing ?? source, !existing, rectify);
    return presetClient ? withClientDefaults(initial, presetClient) : initial;
  });
  const clients = useContacts("client");
  const [creatingClient, setCreatingClient] = useState(false);
  const [creatingMethod, setCreatingMethod] = useState(false);
  const [creatingSeries, setCreatingSeries] = useState(false);
  const { series: storedSeries, validateVies } = useInvoiceSettings();
  /** Asking VIES about the client before issuing an intra-EU invoice. */
  const [checkingVies, setCheckingVies] = useState(false);
  /** The document just saved to be sent, and where to go after. */
  const [sending, setSending] = useState<{ doc: SalesDocument; next: string } | null>(null);
  const { t } = useTranslation();
  const formErrors = useFormErrors<keyof Errors>({
    clientId: t("formErrors.fields.client"),
    number: t("formErrors.fields.number"),
    rectifiesId: t("formErrors.fields.rectifies"),
    issuedOn: t("formErrors.fields.date"),
    operationType: t("formErrors.fields.operationType"),
    lines: t("formErrors.fields.lines"),
    paymentMethodId: t("formErrors.fields.collectionMethod"),
  });
  // The kind the last save tried, whose rules check the errors it found until they're fixed
  const [savedAs, setSavedAs] = useState<SalesKind>(kind);
  /** The original a rectifying invoice would take past zero, and what's left of it. */
  const [pastZero, setPastZero] = useState<{ original: SalesDocument; left: SalesLine[] } | null>(null);
  const lockedQuarterOf = useLockedQuarter();
  const issued = existing?.kind === "invoice";
  // Drafts, quotes and delivery notes are not booked, so only invoices belong to a closed quarter
  const locked = issued ? lockedQuarterOf(existing.issuedOn) : null;
  // Issued invoices can be revised while their quarter is open, as they could be deleted
  const revisable = issued && !locked && !existing.verifactu;
  const readOnly = issued && !revisable;
  // New invoices and drafts are the documents this form issues
  const issuable = (kind === "invoice" && !existing) || kind === "draft";
  const issuance = useIssuance();
  /** The invoice about to be issued and sent to the AEAT, and how `save` goes on once confirmed. */
  const [confirming, setConfirming] = useState<{ summary: IssueSummary; go: () => void } | null>(null);
  const missingIssuer = missingIssuerData(useSettings().profile);
  /** Asking for the issuer's data: to fill it in, or before issuing as `save` was asked to. */
  const [askingIssuer, setAskingIssuer] = useState<{ issue?: { asKind: SalesKind; after: AfterSave } } | null>(null);
  const [advanced, setAdvanced] = useState(
    () => form.lines.some((l) => l.surchargeRate || l.detail || l.serviceFrom || l.serviceTo) || form.supplies !== "0",
  );
  const [reordering, setReordering] = useState(false);
  // The collection date follows the invoice date until the user picks another one
  const [paidOnFollows, setPaidOnFollows] = useState(() => form.paidOn === form.issuedOn);
  const [dueTerm, setDueTerm] = useState<number | null | "custom">(() =>
    form.dueOn === null ? null : (DUE_TERMS.find((d) => addDays(form.issuedOn, d) === form.dueOn) ?? "custom"),
  );

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setLines = (update: (lines: LineDraft[]) => LineDraft[]) => setForm((f) => ({ ...f, lines: update(f.lines) }));
  const setLine = (lineId: string, changes: Partial<LineDraft>) =>
    setLines((lines) => lines.map((l) => (l.id === lineId ? { ...l, ...changes } : l)));

  const chargesVat = operationChargesVat(form.operationType);
  const parsedLines = form.lines.map(parseLine);
  const totals = invoiceTotals(
    parsedLines.filter((l) => l !== null),
    WITHHOLDING_RATES[form.withholding],
    parseEuros(form.supplies || "0") ?? cents(0),
  );

  const isInvoice = kind === "invoice";
  const rectifying = isInvoice && form.series === "rectifying";
  const rectified = rectifying ? salesStore.all().find((d) => d.id === form.rectifiesId) : undefined;
  // A substitution keeps the original's withholding and kind of operation, so it books the change
  const substitution = rectifying && form.rectification.method === "substitution" && rectified;
  const client = clients.find((c) => c.id === form.clientId);
  // An issued invoice shows the client as it froze them
  const frozen = existing?.issued?.client;
  const summaryClient = client && frozen ? { ...client, ...EMPTY_ADDRESS, ...frozen } : client;
  // New lines take the client's default discount
  const lineDiscount = client?.discount ? formatDecimalInput(client.discount) : "0";

  const changeClient = (clientId: string) => {
    const picked = clients.find((c) => c.id === clientId);
    // An existing document, or a substitution, keeps its terms; a new one takes the client's
    setForm((f) => (picked && !existing && !substitution ? withClientDefaults(f, picked) : { ...f, clientId }));
  };
  /** Whether another invoice already rectifies this one: then only by differences, as the server checks. */
  const alreadyRectified = (id: string) =>
    salesStore.all().some((d) => d.kind === "invoice" && d.rectifiesId === id && d.id !== existing?.id);
  const methods = RECTIFICATION_METHODS.map((o) =>
    o.value === "substitution" && rectified && alreadyRectified(rectified.id) ? { ...o, disabled: true } : o,
  );
  /** The original's lines, as a substitution replaces them or reversed to cancel them by differences. */
  const startFrom = (original: SalesDocument, rectification: Rectification): Partial<FormState> =>
    rectification.method === "substitution"
      ? {
          lines: original.lines.map((l) => toLineDraft(l)),
          withholding: original.withholding,
          operationType: original.operationType,
          supplies: original.supplies ? formatEurosInput(original.supplies) : "0",
        }
      : { lines: linesToRectify(original, salesStore.all(), existing?.id).map((l) => toLineDraft(l)) };
  const changeRectification = (changes: Partial<Rectification>) =>
    setForm((f) => {
      const rectification = { ...f.rectification, ...changes };
      const original = salesStore.all().find((d) => d.id === f.rectifiesId);
      const restart = original && rectification.method !== f.rectification.method;
      return { ...f, rectification, ...(restart && startFrom(original, rectification)) };
    });
  const changeRectified = (rectifiesId: string) => {
    setForm((f) => {
      const original = salesStore.all().find((d) => d.id === rectifiesId);
      if (!original || f.rectification.method !== "substitution") return { ...f, rectifiesId };
      const rectification: Rectification = alreadyRectified(rectifiesId)
        ? { ...f.rectification, method: "differences" }
        : f.rectification;
      return { ...f, rectifiesId, rectification, ...startFrom(original, rectification) };
    });
  };
  /** What the invoice books: a substitution reverses the original's lines and supplies before its own. */
  const booked = (lines: SalesLine[], supplies: Cents) =>
    substitution
      ? {
          lines: substitutionLines(
            substitution.lines.map((l) => ({ ...l, id: newId() })),
            lines,
          ),
          supplies: cents(supplies - (substitution.supplies ?? 0)),
        }
      : { lines, supplies };

  const rectifiable = salesStore
    .all()
    .filter((d) => d.kind === "invoice" && d.series === "normal" && d.id !== existing?.id);
  const title = existing
    ? `${config.singular} ${existing.number ?? t("sales.salesForm.title.withoutNumber")}`
    : rectify
      ? t("sales.salesForm.title.newInvoiceCorrective")
      : config.newLabel;

  const changeIssuedOn = (issuedOn: string) => {
    setForm((f) => ({
      ...f,
      issuedOn,
      dueOn: typeof dueTerm === "number" && issuedOn ? addDays(issuedOn, dueTerm) : f.dueOn,
      paidOn: paidOnFollows && issuedOn ? issuedOn : f.paidOn,
    }));
  };

  const suggestedNumber = (series: SeriesRef) =>
    nextNumber(kind, series, form.issuedOn || toIsoDate(new Date()), salesStore.all());
  // The server numbers invoices when they are issued: a new one shows the number it will most likely get
  const invoiceNumber = (asKind: SalesKind) =>
    asKind === "invoice" && !issued
      ? nextNumber("invoice", form, form.issuedOn || toIsoDate(new Date()), salesStore.all())
      : null;

  const pickSeries = (series: InvoiceSeriesDefinition) => {
    const ref = seriesRefOf(series);
    setForm((f) => ({ ...f, ...ref, number: existing ? f.number : suggestedNumber(ref) }));
  };
  const changeSeries = (value: string) => {
    // "Crear nueva serie" opens its dialog in place, so nothing typed is lost
    if (value === NEW_SERIES) setCreatingSeries(true);
    else if (!isInvoice) set("series", value as InvoiceSeries);
    else pickSeries(invoiceSeriesList(storedSeries).find((s) => s.id === value)!);
  };

  const changeOperationType = (operationType: OperationType) => {
    const vat = operationChargesVat(operationType);
    setForm((f) => ({
      ...f,
      operationType,
      // Operations without VAT go at 0%; going back to national restores the general rate
      lines:
        vat === operationChargesVat(f.operationType)
          ? f.lines
          : f.lines.map((l) => ({ ...l, vatRate: vat ? 0.21 : 0, surchargeRate: 0 })),
    }));
  };

  const changeLanguage = (value: string) => {
    const language = value === CLIENT_DEFAULT ? "" : value;
    setForm((f) => ({ ...f, language, numberFormat: defaultNumberFormat(language) }));
  };

  /** Kind of the document this one is made from when it converts it (quote → invoice…), for the stock rules. */
  const originKind = (asKind: SalesKind) =>
    existing && existing.kind !== asKind ? existing.kind : source && source.kind !== asKind ? source.kind : undefined;

  /** What's wrong with the lines saved as `asKind`: an incomplete line, or stock that falls short. */
  const linesProblem = (asKind: SalesKind) =>
    linesError(form.lines) ??
    stockShortageMessage(
      { id: existing?.id ?? "", kind: asKind, lines: booked(toLines(form.lines), totals.supplies).lines },
      originKind(asKind),
    );

  function validate(asKind: SalesKind): Errors {
    const next: Errors = {};
    if (KINDS[asKind].clientRequired && !form.clientId) next.clientId = t("sales.salesForm.validate.client");
    if (!form.issuedOn) next.issuedOn = t("sales.salesForm.validate.date");
    else if (!isSupportedDate(form.issuedOn)) next.issuedOn = t("sales.salesForm.validate.date2");
    else if (asKind === "invoice" && lockedQuarterOf(form.issuedOn))
      next.issuedOn = lockedMessage(lockedQuarterOf(form.issuedOn)!);
    else if (issued && form.issuedOn !== existing.issuedOn) {
      if (form.issuedOn.slice(0, 4) !== existing.issuedOn.slice(0, 4))
        next.issuedOn = t("sales.salesForm.validate.methodNumber");
      else {
        const jumped = outOfOrderInvoice({ ...existing, number: existing.number! }, form.issuedOn, salesStore.all());
        if (jumped)
          next.issuedOn = t("sales.salesForm.validate.invoiceSeries", {
            number: jumped.number,
            date: formatDate(jumped.issuedOn),
          });
      }
    } else if (asKind === "invoice" && !issued) {
      const later = laterInvoice(form, form.issuedOn, salesStore.all());
      if (later)
        next.issuedOn = t("sales.salesForm.validate.invoiceSeries2", {
          number: later.number,
          date: formatDate(later.issuedOn),
        });
    }
    // Invoices take the next number of their series, so only the other kinds' own number is checked
    if (asKind === kind && asKind !== "invoice") {
      if (!form.number.trim()) next.number = t("sales.salesForm.validate.number");
      else if (
        salesStore.all().some((d) => d.id !== existing?.id && d.kind === asKind && d.number === form.number.trim())
      )
        next.number = t("sales.salesForm.validate.documentNumber");
    }
    if (rectifying && !existing && !form.rectifiesId) next.rectifiesId = t("sales.salesForm.validate.invoice");
    // Its last check, made before issuing (see save), says the client can't take an intra-EU invoice
    if (asKind === "invoice" && !issued && validateVies && form.operationType === "intraEu" && client?.viesCheck) {
      const { viesCheck } = client;
      if (!viesCheck.valid && viesCheckIsCurrent(viesCheck, client, form.issuedOn))
        next.operationType = t("vies.issue.fieldError", { name: client.name });
    }
    if (asKind === "invoice" && form.markPaid && !form.paymentMethodId)
      next.paymentMethodId = t("sales.salesForm.validate.method");
    next.lines = linesProblem(asKind);
    return next;
  }

  /** Saving goes on after the VIES check with the form as it is then, not as it was when the check began. */
  const latestSave = useRef(save);
  latestSave.current = save;
  const latestClientId = useRef(form.clientId);
  latestClientId.current = form.clientId;

  function save(
    asKind: SalesKind,
    after: AfterSave = "list",
    issuerReady = false,
    viesCheckedFor?: string,
    confirmed = false,
  ) {
    if (readOnly || (checkingVies && !viesCheckedFor)) return;
    if (asKind === "invoice" && !issued && !issuance.allowed) {
      window.alert(t("activation.blocked"));
      return;
    }
    setSavedAs(asKind);
    if (!formErrors.passes(validate(asKind))) return;
    // Shown in a dialog: the form looks fine, so an error under the lines goes unnoticed
    if (asKind === "invoice" && rectified) {
      const others = rectifyingInvoicesOf(rectified.id, salesStore.all(), existing?.id).map((d) => d.lines);
      if (rectifiedPastZero(rectified.lines, [...others, booked(toLines(form.lines), totals.supplies).lines])) {
        setPastZero({ original: rectified, left: unrectifiedLines(rectified.lines, others) });
        return;
      }
    }
    // Asked once the rest is valid, so saving the profile goes on to issue
    if (asKind === "invoice" && !issued && missingIssuer && !issuerReady) {
      setAskingIssuer({ issue: { asKind, after } });
      return;
    }
    // The server refuses an intra-EU invoice VIES rejects: ask first, so it can go out with Spanish VAT
    // A client picked while the last check ran is checked too
    const viesPending = viesCheckedFor !== client?.id;
    if (asKind === "invoice" && !issued && viesPending && validateVies && form.operationType === "intraEu" && client) {
      setCheckingVies(true);
      void clientFailsVies(client, form.issuedOn).then((fails) => {
        setCheckingVies(false);
        // Another client was picked meanwhile: that one is checked instead
        if (latestClientId.current !== client.id) latestSave.current(asKind, after, issuerReady, client.id);
        // Shown like any other field error; it goes once the operation type changes
        else if (fails) formErrors.passes({ operationType: t("vies.issue.fieldError", { name: client.name }) });
        else latestSave.current(asKind, after, issuerReady, client.id);
      });
      return;
    }

    // A record sent to the AEAT can only be rectified: show what it will say first
    if (asKind === "invoice" && !issued && issuance.verifactu && !confirmed) {
      setConfirming({
        summary: {
          number: invoiceNumber(asKind)!,
          issuedOn: form.issuedOn,
          total: totals.total,
          client: client && { name: client.name, taxId: client.taxId },
        },
        go: () => save(asKind, after, issuerReady, client?.id, true),
      });
      return;
    }

    const { lines, supplies } = booked(toLines(form.lines), totals.supplies);
    const charged = substitution
      ? invoiceTotals(lines, WITHHOLDING_RATES[form.withholding], supplies).total
      : totals.total;
    const asInvoice = asKind === "invoice";
    const paid = asInvoice && form.markPaid;
    const number =
      invoiceNumber(asKind) ??
      (asKind === kind ? form.number.trim() : nextNumber(asKind, form, form.issuedOn, salesStore.all()));
    const doc: SalesDocument = {
      id: existing?.id ?? newId(),
      kind: asKind,
      number,
      series: form.series,
      seriesId: form.seriesId,
      rectifiesId: rectifying ? form.rectifiesId || undefined : undefined,
      rectification: rectifying ? form.rectification : undefined,
      clientId: form.clientId,
      issuedOn: form.issuedOn,
      dueOn: KINDS[asKind].dueLabel === null ? null : form.dueOn,
      incomeType: form.incomeType,
      withholding: form.withholding,
      operationType: form.operationType,
      operationOn: form.operationOn || null,
      cashBasis: form.cashBasis,
      rental: form.rental,
      rentalLocation: form.rental ? form.rentalLocation : undefined,
      cadastralRef: form.rental ? form.cadastralRef.trim() || undefined : undefined,
      lines,
      supplies: supplies || undefined,
      status: asInvoice
        ? paid
          ? "paid"
          : "pending"
        : (existing?.status ?? (asKind === "draft" ? "pending" : "created")),
      // Marked as collected when issued: one collection of the whole total
      payments: paid
        ? [
            {
              id: newId(),
              date: form.paidOn || form.issuedOn,
              amount: charged,
              paymentMethodId: form.paymentMethodId,
            },
          ]
        : undefined,
      publicNotes: form.publicNotes.trim(),
      privateNotes: form.privateNotes.trim(),
      tags: form.tags.length ? form.tags : undefined,
      language: form.language || undefined,
      numberFormat: form.numberFormat || undefined,
      attachments: existing?.attachments,
    };

    // A revised invoice keeps its collections; the server freezes its client and totals again
    if (issued)
      salesStore.update(existing.id, {
        ...doc,
        payments: existing.payments,
        status: existing.status,
        issued: undefined,
      });
    else if (asInvoice) salesStore.issue(doc, { origin: originKind(asKind) });
    else if (existing) salesStore.update(existing.id, doc);
    else salesStore.add(doc, originKind(asKind));
    // Invoicing a quote or delivery note closes it
    if (source && (source.kind === "quote" || source.kind === "deliveryNote") && (asInvoice || asKind === "draft"))
      salesStore.update(source.id, { status: "invoiced" });

    if (after === "edit") {
      navigate(`${KINDS[asKind].path}/${doc.id}`);
      return;
    }
    const next = `${KINDS[asKind].path}?periodo=${periodKeyOf(doc.issuedOn)}`;
    if (after === "send" && canSendEmail()) {
      // Leave once the email is sent or the dialog closed
      setSending({ doc, next });
      return;
    }
    if (after === "send") sendWithMailClient(doc);
    navigate(next);
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save(kind);
  };

  const primaryLabel = existing ? t("common.saveChanges") : config.createLabel;
  const secondary =
    kind === "draft" ? { label: t("sales.salesForm.secondary.issueInvoice"), onClick: () => save("invoice") } : null;

  const actions = (className?: string) => (
    <div className={cn("flex gap-2.5", className)}>
      {secondary && (
        <Button variant="secondary" onClick={secondary.onClick} disabled={checkingVies} className="flex-1 lg:flex-none">
          {secondary.label}
        </Button>
      )}
      {!existing ? (
        <div className="flex flex-1 lg:flex-none">
          <Button type="submit" disabled={checkingVies} className="flex-1 rounded-r-none lg:flex-none">
            {primaryLabel}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("sales.salesForm.actions.methodsCreate")}
              className={cn(
                buttonVariants({ size: "lg" }),
                "rounded-l-none border-l border-primary-foreground/25 px-2.5",
              )}
            >
              <ChevronDown aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => save(kind, "edit")}>
                <FilePen aria-hidden="true" />
                {t("sales.salesForm.actions.create")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => save(kind, "send")}>
                <Mail aria-hidden="true" />
                {t("sales.salesForm.actions.createSend")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : (
        <Button type="submit" disabled={checkingVies} className="flex-1 lg:flex-none">
          {primaryLabel}
        </Button>
      )}
    </div>
  );

  const vatLabel = (line: InvoiceLine | null) => (line ? formatEUR(applyRate(lineBase(line), line.vatRate)) : "—");

  // After a failed save, the save's own check keeps the errors it found up to date
  const errors = formErrors.current(() => validate(savedAs));

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <form noValidate onSubmit={submit}>
        <Page>
          <PageHeader
            title={<span className="block truncate">{title}</span>}
            back={
              <BackLink to={config.path} label={t("sales.salesForm.back", { lowerCase: config.title.toLowerCase() })} />
            }
            actions={
              <>
                <SettingsLink
                  to={SETTINGS_PATH}
                  from={title[0]!.toLowerCase() + title.slice(1)}
                  aria-label={t("sales.salesForm.configure", { lowerCase: config.singular.toLowerCase() })}
                  title={t("sales.salesForm.configure", { lowerCase: config.singular.toLowerCase() })}
                  className={buttonVariants({ variant: "secondary", size: "icon" })}
                >
                  <Settings strokeWidth={1.8} aria-hidden="true" />
                </SettingsLink>
                {!readOnly && (
                  <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => setCreatingClient(true)}>
                    {t("sales.newClient")}
                  </Button>
                )}
                {!readOnly && actions("hidden lg:flex")}
              </>
            }
          />

          {issued && <RecordDetail doc={existing} />}
          {locked ? (
            <LockedNotice period={locked} noun={t("purchases.purchaseForm.thisInvoice")} />
          ) : (
            readOnly && <IssuedNotice invoice={existing} />
          )}
          {issuable && missingIssuer && <IssuerNotice missing={missingIssuer} onComplete={() => setAskingIssuer({})} />}
          <IssuerDialog
            open={askingIssuer !== null}
            issues={askingIssuer?.issue !== undefined}
            onOpenChange={(open) => !open && setAskingIssuer(null)}
            onSaved={() => {
              const issue = askingIssuer?.issue;
              // The profile saved is complete, though this render's `missingIssuer` doesn't know yet
              if (issue) save(issue.asKind, issue.after, true);
            }}
          />
          {pastZero && (
            <Dialog open onOpenChange={(open) => !open && setPastZero(null)}>
              <DialogContent className="max-w-md">
                <DialogTitle>{t("sales.salesForm.invoice", { number: pastZero.original.number })}</DialogTitle>
                <DialogDescription>
                  {pastZero.left.length > 0
                    ? t("sales.salesForm.dialogDescription", {
                        eUR: formatEUR(
                          invoiceTotals(pastZero.left, WITHHOLDING_RATES[pastZero.original.withholding]).total,
                        ),
                      })
                    : t("sales.salesForm.dialogDescription2")}
                </DialogDescription>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button>{t("sales.salesForm.reviewConcepts")}</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
          {confirming && (
            <IssueConfirmDialog
              summary={confirming.summary}
              onConfirm={confirming.go}
              onOpenChange={(open) => !open && setConfirming(null)}
            />
          )}
          {sending && <SendDialog doc={sending.doc} onOpenChange={(open) => !open && navigate(sending.next)} />}

          {source && !existing && (
            <Notice>
              {rectify
                ? rectifyNotice(source, form.rectification)
                : t("sales.salesForm.details", {
                    noun: KINDS[source.kind].noun,
                    value: source.number ?? t("sales.salesForm.noNumber"),
                  })}
            </Notice>
          )}

          <fieldset
            disabled={readOnly}
            className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0 lg:gap-6 disabled:[&_button:disabled]:opacity-60"
          >
            <Section title={infoTitle(config.noun)} index={1}>
              {summaryClient && <ClientSummary client={summaryClient} />}
              {issuable && client && <CensusCheck contact={client} />}

              <div className="grid gap-4 sm:grid-cols-2 @5xl:grid-cols-3">
                <Field
                  label={t("navigation.labels.client")}
                  name="clientId"
                  required={config.clientRequired}
                  error={errors.clientId}
                  action={
                    <Button variant="link" onClick={() => setCreatingClient(true)}>
                      {t("sales.newClient")}
                    </Button>
                  }
                >
                  {(fieldProps) => (
                    <Select
                      value={form.clientId}
                      // Radix fires "" when the options change (a client was just created); ignore it
                      onValueChange={(v) => v && changeClient(v === NO_CLIENT ? "" : v)}
                    >
                      <SelectTrigger {...fieldProps} className="w-full aria-invalid:border-destructive">
                        <span className="min-w-0 flex-1 truncate text-left">
                          <SelectValue placeholder={config.clientPlaceholder}>
                            {/* An issued invoice names the client as it froze them; Radix needs undefined to show the item */}
                            {frozen ? (
                              <>
                                {frozen.name} · <span className="tabular-nums">{frozen.taxId}</span>
                              </>
                            ) : undefined}
                          </SelectValue>
                        </span>
                        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                      </SelectTrigger>
                      <SelectContent>
                        {!config.clientRequired && (
                          <SelectItem value={NO_CLIENT} className="text-muted-foreground">
                            {config.clientPlaceholder}
                          </SelectItem>
                        )}
                        {[...clients]
                          .sort((a, b) => a.name.localeCompare(b.name, "es"))
                          .map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name} · <span className="tabular-nums">{c.taxId}</span>
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>

                {isInvoice ? (
                  <Field
                    label={t("sales.salesForm.number")}
                    help={issued ? t("sales.salesForm.numberHelp") : t("sales.salesForm.issueInvoiceHelp")}
                  >
                    {(p) => (
                      <Input {...p} readOnly value={invoiceNumber(kind) ?? form.number} className="tabular-nums" />
                    )}
                  </Field>
                ) : (
                  <Field
                    label={t("sales.salesForm.number")}
                    name="number"
                    required
                    error={errors.number}
                    help={t("sales.salesForm.numberSeriesHelp")}
                    action={
                      <Button variant="link" onClick={() => set("number", suggestedNumber(form))}>
                        {t("sales.salesForm.assignNumber")}
                      </Button>
                    }
                  >
                    {(p) => (
                      <Input
                        {...p}
                        value={form.number}
                        onChange={(e) => set("number", e.target.value)}
                        className="tabular-nums"
                      />
                    )}
                  </Field>
                )}

                <Field label={t("sales.salesForm.series")} required>
                  {(p) => (
                    <GroupedSelect
                      {...p}
                      value={isInvoice ? (form.seriesId ?? form.series) : "normal"}
                      onChange={changeSeries}
                      disabled={issued}
                      groups={
                        isInvoice
                          ? [
                              ...seriesGroups(invoiceSeriesList(storedSeries), form.seriesId ?? form.series),
                              {
                                label: t("sales.salesForm.seriesOptions"),
                                options: [{ value: NEW_SERIES, label: t("sales.salesForm.newSeries") }],
                              },
                            ]
                          : [{ options: [{ value: "normal", label: config.seriesLabel }] }]
                      }
                    />
                  )}
                </Field>

                {rectifying && (
                  <Field label={t("sales.salesForm.invoice2")} name="rectifiesId" required error={errors.rectifiesId}>
                    {(p) => (
                      <Select value={form.rectifiesId} onValueChange={changeRectified} disabled={issued}>
                        <SelectTrigger {...p} className="w-full aria-invalid:border-destructive">
                          <span className="min-w-0 flex-1 truncate text-left">
                            <SelectValue placeholder={t("sales.salesForm.invoicePlaceholder")} />
                          </span>
                          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                        </SelectTrigger>
                        <SelectContent>
                          {rectifiable.map((d) => (
                            <SelectItem key={d.id} value={d.id}>
                              <span className="tabular-nums">{d.number}</span> · {clientOf(d).name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                )}

                {rectifying && (
                  <>
                    <Field label={t("sales.salesForm.reason")} required>
                      {(p) => (
                        <GroupedSelect
                          {...p}
                          value={form.rectification.reason}
                          onChange={(v) => changeRectification({ reason: v as Rectification["reason"] })}
                          groups={[{ options: RECTIFICATION_REASONS }]}
                          disabled={issued}
                        />
                      )}
                    </Field>
                    <Field label={t("sales.salesForm.typeRectification")} required>
                      {(p) => (
                        <GroupedSelect
                          {...p}
                          value={form.rectification.method}
                          onChange={(v) => changeRectification({ method: v as Rectification["method"] })}
                          groups={[{ options: methods }]}
                          disabled={issued}
                        />
                      )}
                    </Field>
                  </>
                )}

                <Field label={t("common.date")} name="issuedOn" required error={errors.issuedOn}>
                  {(p) => (
                    <Input {...p} type="date" value={form.issuedOn} onChange={(e) => changeIssuedOn(e.target.value)} />
                  )}
                </Field>

                {config.dueLabel && (
                  <Field
                    label={config.dueLabel}
                    hint={
                      form.dueOn
                        ? t("sales.salesForm.hint", {
                            value: isInvoice ? t("sales.salesForm.due") : t("sales.salesForm.validUntil"),
                            date: formatDate(form.dueOn),
                          })
                        : t("sales.salesForm.withoutHint", { lowerCase: config.dueLabel.toLowerCase() })
                    }
                  >
                    {(p) => (
                      <div className="flex flex-col gap-2">
                        <Input
                          {...p}
                          type="date"
                          value={form.dueOn ?? ""}
                          onChange={(e) => {
                            set("dueOn", e.target.value || null);
                            setDueTerm(e.target.value ? "custom" : null);
                          }}
                        />
                        <div
                          role="group"
                          aria-label={t("sales.salesForm.ariaLabel")}
                          className="flex flex-wrap gap-1.5"
                        >
                          {[...DUE_TERMS, null].map((term) => (
                            <Button
                              key={term ?? "none"}
                              variant="chip"
                              aria-pressed={dueTerm === term}
                              onClick={() => {
                                setDueTerm(term);
                                set("dueOn", term === null ? null : addDays(form.issuedOn, term));
                              }}
                            >
                              {term === null ? t("sales.salesForm.withoutDate") : t("sales.salesForm.action", { term })}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </Field>
                )}

                {isInvoice && (
                  <Field label={t("sales.salesForm.typeIncome")} help={t("sales.salesForm.accountPlanHelp")}>
                    {(p) => (
                      <GroupedSelect
                        {...p}
                        value={form.incomeType}
                        onChange={(v) => set("incomeType", v as IncomeType)}
                        groups={[{ label: t("sales.salesForm.accountGroup"), options: [] }, ...INCOME_TYPE_GROUPS]}
                      />
                    )}
                  </Field>
                )}

                <Field label={t("common.withholding")} help={t("sales.salesForm.clientHelp")}>
                  {(p) => (
                    <GroupedSelect
                      {...p}
                      value={form.withholding}
                      onChange={(v) => set("withholding", v as WithholdingKind)}
                      groups={WITHHOLDING_GROUPS}
                      disabled={Boolean(substitution)}
                    />
                  )}
                </Field>
              </div>
            </Section>

            <Section
              title={t("sales.salesForm.concepts")}
              index={2}
              action={
                reordering ? (
                  <Button variant="secondary" size="sm" onClick={() => setReordering(false)}>
                    {t("common.finishReordering")}
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" aria-pressed={advanced} onClick={() => setAdvanced((a) => !a)}>
                    <ChevronDown
                      className={cn("transition-transform duration-200", advanced && "rotate-180")}
                      aria-hidden="true"
                    />
                    {advanced ? t("common.hideAdvanced") : t("common.showAdvanced")}
                  </Button>
                )
              }
            >
              <div data-field="lines" className="contents">
                <LinesEditor
                  lines={form.lines}
                  parsed={parsedLines}
                  chargesVat={chargesVat}
                  advanced={advanced}
                  reordering={reordering}
                  invalid={Boolean(errors.lines)}
                  vatLabel={vatLabel}
                  onChange={setLine}
                  onRemove={(lineId) =>
                    setLines((lines) =>
                      lines.length > 1
                        ? lines.filter((l) => l.id !== lineId)
                        : [emptyLine(settingsStore.get().tax.defaultVatRate, lineDiscount)],
                    )
                  }
                  onDuplicate={(lineId) =>
                    setLines((lines) => lines.flatMap((l) => (l.id === lineId ? [l, { ...l, id: newId() }] : [l])))
                  }
                  onMove={(from, to) =>
                    setLines((lines) => {
                      const next = [...lines];
                      next.splice(to, 0, next.splice(from, 1)[0]!);
                      return next;
                    })
                  }
                  onReorder={() => setReordering(true)}
                />
                {errors.lines && (
                  <p role="alert" className="m-0 text-sm text-destructive">
                    {errors.lines}
                  </p>
                )}
              </div>
              <Button
                variant="secondary"
                className="self-start"
                onClick={() =>
                  set("lines", [
                    ...form.lines,
                    emptyLine(chargesVat ? settingsStore.get().tax.defaultVatRate : 0, lineDiscount),
                  ])
                }
              >
                <Plus strokeWidth={2} aria-hidden="true" />
                {t("sales.salesForm.addConcept")}
              </Button>
            </Section>

            <Totals
              totals={totals}
              withholding={form.withholding}
              advanced={advanced}
              supplies={form.supplies}
              onSuppliesChange={(v) => set("supplies", v)}
            />

            <Section title={t("sales.salesForm.notes")} index={3}>
              {/* Two columns that end level: the public notes box grows to match private notes plus tags */}
              <div className="grid gap-4 sm:grid-cols-2">
                <InvoiceNotes
                  label={t("sales.salesForm.notes2", { noun: config.noun })}
                  value={form.publicNotes}
                  onChange={(v) => set("publicNotes", v)}
                />
                <div className="flex flex-col gap-4">
                  <Field label={t("sales.salesForm.notes3")} help={t("sales.salesForm.help")} className="flex-1">
                    {(p) => (
                      <Textarea
                        {...p}
                        rows={2}
                        className="flex-1"
                        value={form.privateNotes}
                        onChange={(e) => set("privateNotes", e.target.value)}
                      />
                    )}
                  </Field>
                  <TagsField tags={form.tags} onChange={(tags) => set("tags", tags)} />
                </div>
              </div>
            </Section>

            {isInvoice && (
              <Section title={t("sales.salesForm.titleText")} index={4}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("sales.salesForm.dateOperation")} hint={t("sales.salesForm.dateHint")}>
                    {(p) => (
                      <Input
                        {...p}
                        type="date"
                        value={form.operationOn}
                        onChange={(e) => set("operationOn", e.target.value)}
                      />
                    )}
                  </Field>
                  <Field
                    label={t("sales.salesForm.typeOperation")}
                    name="operationType"
                    error={errors.operationType}
                    help={t("sales.salesForm.vatHelp")}
                  >
                    {(p) => (
                      <Select
                        value={form.operationType}
                        onValueChange={(v) => changeOperationType(v as OperationType)}
                        disabled={Boolean(substitution)}
                      >
                        <SelectTrigger {...p} className="w-full disabled:cursor-not-allowed disabled:opacity-50">
                          <span className="min-w-0 flex-1 truncate text-left">
                            <SelectValue>
                              {OPERATION_TYPES.find((o) => o.value === form.operationType)?.label}
                            </SelectValue>
                          </span>
                          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                        </SelectTrigger>
                        <SelectContent className="max-w-[min(36rem,calc(100vw-2rem))]">
                          {OPERATION_TYPES.map((o) => (
                            <SelectItem key={o.value} value={o.value} className="h-auto min-h-9 py-2">
                              {o.label}
                              <span className="block text-sm font-normal text-muted-foreground">{o.hint}</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                </div>
                <div className="flex flex-col gap-4">
                  <CheckField
                    label={t("sales.salesForm.invoiceIssuedCash")}
                    help={t("sales.salesForm.vatHelp2")}
                    checked={form.cashBasis}
                    onChange={(v) => set("cashBasis", v)}
                  />
                  <CheckField
                    label={t("sales.salesForm.operation")}
                    help={t("sales.salesForm.help2")}
                    checked={form.rental}
                    onChange={(v) => set("rental", v)}
                  />
                  {form.rental && (
                    <div className="grid gap-4 pl-7.5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                      <Field label={t("sales.salesForm.label")}>
                        {(p) => (
                          <Select
                            value={form.rentalLocation}
                            onValueChange={(v) => set("rentalLocation", v as RentalLocation)}
                          >
                            <SelectTrigger {...p} className="w-full">
                              <span className="min-w-0 flex-1 truncate text-left">
                                <SelectValue />
                              </span>
                              <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                            </SelectTrigger>
                            <SelectContent className="max-w-[min(40rem,calc(100vw-2rem))]">
                              {RENTAL_LOCATIONS.map((o) => (
                                <SelectItem key={o.value} value={o.value} className="h-auto min-h-9 py-2">
                                  {o.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </Field>
                      <Field label={t("sales.salesForm.reference")}>
                        {(p) => (
                          <Input
                            {...p}
                            value={form.cadastralRef}
                            onChange={(e) => set("cadastralRef", e.target.value)}
                            disabled={form.rentalLocation === "noCadastralRef" || form.rentalLocation === "abroad"}
                            className="tabular-nums"
                          />
                        )}
                      </Field>
                    </div>
                  )}
                  {/* An issued invoice's collections are managed from the list */}
                  {!issued && (
                    <>
                      <CheckField
                        label={t("sales.salesForm.markInvoice")}
                        checked={form.markPaid}
                        onChange={(v) => set("markPaid", v)}
                      />
                      {form.markPaid && (
                        <div className="flex flex-wrap items-end gap-3 pl-7.5">
                          <Field label={t("sales.salesForm.dateCollection")} className="w-44">
                            {(p) => (
                              <Input
                                {...p}
                                type="date"
                                value={form.paidOn}
                                onChange={(e) => {
                                  set("paidOn", e.target.value);
                                  setPaidOnFollows(false);
                                }}
                              />
                            )}
                          </Field>
                          <Field
                            label={t("sales.salesForm.methodCollection")}
                            name="paymentMethodId"
                            required
                            error={errors.paymentMethodId}
                            className="w-56"
                          >
                            {(p) => (
                              <GroupedSelect
                                {...p}
                                value={form.paymentMethodId}
                                onChange={(v) => set("paymentMethodId", v)}
                                groups={[{ options: paymentMethodOptions(form.paymentMethodId) }]}
                              />
                            )}
                          </Field>
                          <Button type="button" variant="secondary" onClick={() => setCreatingMethod(true)}>
                            <Plus aria-hidden="true" />
                            {t("sales.salesForm.newMethod")}
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </Section>
            )}

            <Section title={t("sales.salesForm.other")} index={isInvoice ? 5 : 4}>
              <LocaleFields
                language={form.language}
                numberFormat={form.numberFormat}
                onLanguageChange={changeLanguage}
                onNumberFormatChange={(v) => set("numberFormat", v === CLIENT_DEFAULT ? "" : v)}
              />
            </Section>
          </fieldset>

          {/* Mobile: actions at the end of the form */}
          {!readOnly && actions("lg:hidden")}
          {formErrors.render(errors)}
          <NewContactDialog
            role="client"
            open={creatingClient}
            onOpenChange={setCreatingClient}
            onCreated={(c) => {
              setForm((f) => (existing ? { ...f, clientId: c.id } : withClientDefaults(f, c)));
            }}
          />
          {creatingSeries && (
            <SeriesDialog open onOpenChange={setCreatingSeries} type={form.series} onCreated={pickSeries} />
          )}
          {creatingMethod && (
            <MethodDialog
              open
              onOpenChange={setCreatingMethod}
              method={null}
              onCreated={(id) => set("paymentMethodId", id)}
            />
          )}
        </Page>
      </form>
    </TooltipProvider>
  );
}

/** Contact and address of the chosen client, as they will print on the document. */
/** Address fields an issued invoice froze only when the client had them. */
const EMPTY_ADDRESS = {
  address: undefined,
  postalCode: undefined,
  city: undefined,
  province: undefined,
  country: undefined,
};

function ClientSummary({ client }: { client: Contact }) {
  const { t } = useTranslation();
  const row = (label: string, value: string | undefined) => (
    <div className="flex gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 min-w-0 break-words">{value || "—"}</dd>
    </div>
  );
  const city = [client.city, client.province].filter(Boolean).join(", ");
  return (
    <div className="grid gap-4 rounded-lg bg-muted p-4 text-sm sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <h3 className="m-0 text-sm font-semibold">{t("sales.salesForm.clientSummary.heading")}</h3>
        <dl className="m-0 flex flex-col gap-1">
          {row(t("navigation.labels.client"), client.name)}
          {row(t("common.taxId"), client.taxId)}
          {row(t("common.email"), client.email)}
          {row(t("common.phone"), client.phone)}
        </dl>
      </div>
      <div className="flex flex-col gap-1.5">
        <h3 className="m-0 text-sm font-semibold">{t("common.address")}</h3>
        <dl className="m-0 flex flex-col gap-1">
          {row(t("common.address"), client.address)}
          {row(t("common.city"), city)}
          {row(t("common.postalCode"), client.postalCode)}
          {row(t("common.country"), client.country)}
        </dl>
      </div>
    </div>
  );
}

/** Public notes, with saved templates that can be picked, created or edited. */
function InvoiceNotes({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation();
  const { noteTemplates } = useInvoiceSettings();
  const [templateId, setTemplateId] = useState("");
  const [editing, setEditing] = useState<{ title: string; text: string } | null>(null);
  const selected = noteTemplates.find((t) => t.id === templateId);

  const saveTemplate = () => {
    if (!editing?.title.trim()) return;
    const template = { id: selected?.id ?? newId(), title: editing.title.trim(), text: editing.text };
    invoiceSettingsStore.update({
      noteTemplates: selected
        ? noteTemplates.map((t) => (t.id === selected.id ? template : t))
        : [...noteTemplates, template],
    });
    setTemplateId(template.id);
    onChange(template.text);
    setEditing(null);
  };

  return (
    <Field label={label} help={t("sales.salesForm.invoiceNotes.documentHelp")}>
      {(p) => (
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex gap-2">
            <Select
              value={templateId}
              onValueChange={(id) => {
                setTemplateId(id);
                onChange(noteTemplates.find((t) => t.id === id)?.text ?? "");
              }}
            >
              <SelectTrigger className="min-w-0 flex-1" aria-label={t("sales.salesForm.invoiceNotes.note")}>
                <span className="min-w-0 flex-1 truncate text-left">
                  <SelectValue placeholder={t("sales.salesForm.invoiceNotes.notePlaceholder")} />
                </span>
                <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
              </SelectTrigger>
              <SelectContent>
                {noteTemplates.length === 0 && (
                  <p className="m-0 px-3 py-2 text-sm text-muted-foreground">
                    {t("sales.salesForm.invoiceNotes.notes")}
                  </p>
                )}
                {noteTemplates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="secondary"
              size="icon"
              aria-label={t("sales.salesForm.invoiceNotes.informationNote")}
              title={t("sales.salesForm.invoiceNotes.informationNote")}
              onClick={() =>
                setEditing(editing ? null : { title: selected?.title ?? "", text: selected?.text ?? value })
              }
            >
              <Pencil strokeWidth={1.8} aria-hidden="true" />
            </Button>
          </div>
          {editing && (
            <div className="flex flex-col gap-2 rounded-xl bg-muted p-4">
              <Input
                placeholder={t("sales.salesForm.invoiceNotes.titlePlaceholder")}
                aria-label={t("sales.salesForm.invoiceNotes.titleNote")}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
              <Textarea
                rows={2}
                placeholder={t("common.description")}
                aria-label={t("sales.salesForm.invoiceNotes.descriptionNote")}
                value={editing.text}
                onChange={(e) => setEditing({ ...editing, text: e.target.value })}
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setEditing(null)}>
                  {t("sales.salesForm.invoiceNotes.action")}
                </Button>
                <Button size="sm" onClick={saveTemplate} disabled={!editing.title.trim()}>
                  {selected ? t("sales.salesForm.invoiceNotes.update") : t("sales.salesForm.invoiceNotes.action2")}
                </Button>
              </div>
            </div>
          )}
          <Textarea {...p} rows={2} className="flex-1" value={value} onChange={(e) => onChange(e.target.value)} />
        </div>
      )}
    </Field>
  );
}
