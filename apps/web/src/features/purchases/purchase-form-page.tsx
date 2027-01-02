import { t } from "@/i18n";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronDown, FilePen, FilePlus2, Landmark, Plus, Trash2 } from "lucide-react";
import {
  ASSET_CATEGORIES,
  newId,
  WITHHOLDING_RATES,
  addDays,
  amortizableValue,
  amountOutstanding,
  applyRate,
  cents,
  deductibleAmounts,
  invoiceTotals,
  isBookedLate,
  isDuplicatePurchase,
  isSupportedDate,
  isValidBookingDate,
  lineBase,
  paymentStatus,
  purchaseCarriesVat,
  quarterOfMonth,
  sumCents,
  toIsoDate,
  type Cents,
  type PurchaseOperationType,
  type WithholdingKind,
} from "@cuentalibre/core";
import type {
  Attachment,
  Contact,
  ExpenseType,
  ExtractedPurchase,
  PurchaseExtraction,
  PurchaseInvoice,
  RentalLocation,
} from "@cuentalibre/contracts";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@cuentalibre/ui/components/dropdown-menu";
import { Input, Textarea } from "@cuentalibre/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@cuentalibre/ui/components/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { useDiscardOnLeave } from "@/data/files";
import { lockedMessage } from "@/features/closing/closing-model";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { LockedNotice } from "@/features/closing/locked-notice";
import { AnimatedAmount } from "@/components/animated-amount";
import { useFormErrors } from "@/components/form-error-summary";
import { BackLink, Notice, Page, PageHeader } from "@/components/page";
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
} from "@/features/sales/document-editor";
import { isIntraEu } from "@/features/contacts/contacts-model";
import { contactsStore, useContacts } from "@/features/contacts/contacts-store";
import { NewContactDialog } from "@/features/contacts/new-contact-dialog";
import { CheckField, Field, GroupedSelect, Section, SectionsAtAGlance } from "@/features/sales/form-fields";
import { RENTAL_LOCATIONS, WITHHOLDING_GROUPS, periodKeyOf } from "@/features/sales/sales-model";
import { formatDate, formatDecimalInput, formatEurosInput, parseEuros, periodLabel } from "@/lib/format";
import { MethodDialog } from "@/features/settings/method-dialog";
import { defaultPaymentMethodId, paymentMethodOptions } from "@/features/settings/settings-model";
import {
  ASSETS_PATH,
  EXPENSE_TYPE_GROUPS,
  NEW_ASSET_PATH,
  NEW_PURCHASE_PATH,
  PURCHASES_PATH,
  PURCHASE_OPERATION_TYPES,
  lastExpenseType,
  supplierOf,
} from "./purchases-model";
import { AssetSection, assetDraftError, toAsset, toAssetDraft, type AssetDraft } from "./asset-fields";
import { PercentInput, ReceiptDrop, parseImputation } from "./form-parts";
import { NEW_EXPENSE_PATH } from "./expenses-model";
import {
  LinesDoubt,
  ReviewActions,
  ReviewBackLink,
  ReviewNotice,
  doubtsAdvanced,
  reviewFlags,
  withReviewed,
  type FormReview,
} from "@/features/transfer/form-review";
import { BULK_PATHS, batchOf, problemWarnings, trackSave } from "./bulk-reading";
import { ReadSummary, ReadingNotice, handedOff, useHandoff, useReading, useSendToForm } from "./reading";
import {
  betterForm,
  contactFromDraft,
  invoiceFlags,
  isReadable,
  linesFromDraft,
  totalDiffers,
  withholdingKindOf,
  type InvoiceFlag,
} from "./reading-model";
import { purchasesStore } from "./purchases-store";
import { scrollPageTo } from "@/lib/page-scroll";

const DUE_TERMS = [30, 60, 90] as const;
/** Default expense account when the supplier has no previous invoices. */
const DEFAULT_EXPENSE_TYPE: ExpenseType = "600";

/** The form registers received invoices and investment goods, which are received invoices that get amortized. */
export type PurchaseFormKind = "invoice" | "asset";

const FORM_KINDS = {
  invoice: {
    listPath: PURCHASES_PATH,
    newPath: NEW_PURCHASE_PATH,
    get back() {
      return t("purchases.purchaseForm.formKinds.invoiceBack");
    },
    get newTitle() {
      return t("purchases.purchaseForm.formKinds.invoiceNewTitle");
    },
    get editTitle() {
      return t("navigation.labels.receivedInvoice");
    },
    expenseTypes: [
      {
        get label() {
          return t("purchases.purchaseForm.formKinds.invoiceExpenseTypesLabel");
        },
        options: [],
      },
      ...EXPENSE_TYPE_GROUPS,
    ],
    defaultExpenseType: DEFAULT_EXPENSE_TYPE,
  },
  asset: {
    listPath: ASSETS_PATH,
    newPath: NEW_ASSET_PATH,
    get back() {
      return t("purchases.purchaseForm.formKinds.assetBack");
    },
    get newTitle() {
      return t("purchases.purchaseForm.formKinds.assetNewTitle");
    },
    get editTitle() {
      return t("navigation.labels.asset");
    },
    // Investment goods are no expense: they go to the amortization accounts
    expenseTypes: EXPENSE_TYPE_GROUPS.filter((g) => g.label?.startsWith("68")),
    defaultExpenseType: "681" as ExpenseType,
  },
} satisfies Record<PurchaseFormKind, unknown>;

interface PaymentDraft {
  id: string;
  date: string;
  amount: string;
  paymentMethodId: string;
}

interface FormState {
  supplierId: string;
  number: string;
  issuedOn: string;
  bookedOn: string;
  dueOn: string | null;
  expenseType: ExpenseType;
  imputation: string;
  vatImputation: string;
  withholding: WithholdingKind;
  operationType: PurchaseOperationType;
  operationOn: string;
  customsDocument: string;
  cashBasis: boolean;
  rental: boolean;
  rentalLocation: RentalLocation;
  cadastralRef: string;
  rectifiesId: string;
  lines: LineDraft[];
  payments: PaymentDraft[];
  privateNotes: string;
  tags: string[];
  attachments: Attachment[];
  asset: AssetDraft;
}

type ErrorKey =
  | "supplierId"
  | "number"
  | "issuedOn"
  | "bookedOn"
  | "imputation"
  | "vatImputation"
  | "customsDocument"
  | "lines"
  | "payments"
  | "asset";
type Errors = Partial<Record<ErrorKey, string>>;

/** What happens after creating, from the create button's menu. */
type AfterSave = "list" | "edit" | "another";

/** The form starts from an existing invoice (edit), a source to copy (duplicate, credit note) or blank. */
/** What a supplier's sheet proposes for a first invoice: withholding, intra-EU and discount. */
function withSupplierDefaults(form: FormState, supplier: Contact): FormState {
  const intraEu = isIntraEu(supplier);
  const operationType = intraEu ? "intraEu" : form.operationType === "intraEu" ? "national" : form.operationType;
  const vat = purchaseCarriesVat(operationType);
  const discount = supplier.discount ? formatDecimalInput(supplier.discount) : null;
  return {
    ...form,
    withholding: supplier.withholding ?? form.withholding,
    operationType,
    lines: form.lines.map((l) => ({
      ...l,
      ...(vat !== purchaseCarriesVat(form.operationType) && { vatRate: vat ? 0.21 : 0, surchargeRate: 0 }),
      ...(discount && (l.discount === "0" || l.discount === "") && { discount }),
    })),
  };
}

/** A new invoice takes the terms of the supplier's last one or, without history, those on its sheet. */
function prefillFromSupplier(f: FormState, supplierId: string, kind: PurchaseFormKind): FormState {
  const sameKind = purchasesStore.all().filter((d) => Boolean(d.asset) === (kind === "asset"));
  const last = sameKind
    .filter((d) => d.supplierId === supplierId)
    .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))[0];
  if (!last) {
    const contact = contactsStore.get("supplier", supplierId);
    return contact ? withSupplierDefaults({ ...f, supplierId }, contact) : { ...f, supplierId };
  }
  const vat = purchaseCarriesVat(last.operationType);
  return {
    ...f,
    supplierId,
    expenseType: lastExpenseType(supplierId, sameKind) ?? f.expenseType,
    withholding: last.withholding,
    operationType: last.operationType,
    imputation: String(last.imputation),
    vatImputation: last.vatImputation == null ? "" : String(last.vatImputation),
    lines: vat ? f.lines : f.lines.map((l) => ({ ...l, vatRate: 0, surchargeRate: 0 })),
  };
}

function initialState(
  base: PurchaseInvoice | undefined,
  isCopy: boolean,
  creditNote: boolean,
  kind: PurchaseFormKind,
): FormState {
  const today = toIsoDate(new Date());
  const issuedOn = isCopy || !base ? today : base.issuedOn;
  return {
    supplierId: base?.supplierId ?? "",
    // The supplier gives the number: a copy or a credit note has its own
    number: isCopy ? "" : (base?.number ?? ""),
    issuedOn,
    bookedOn: isCopy || !base ? issuedOn : base.bookedOn,
    dueOn: isCopy ? null : (base?.dueOn ?? null),
    expenseType: base?.expenseType ?? FORM_KINDS[kind].defaultExpenseType,
    imputation: String(base?.imputation ?? 100),
    vatImputation: base?.vatImputation == null ? "" : String(base.vatImputation),
    withholding: base?.withholding ?? "none",
    operationType: base?.operationType ?? "national",
    operationOn: (!isCopy && base?.operationOn) || "",
    customsDocument: (!isCopy && base?.customsDocument) || "",
    cashBasis: base?.cashBasis ?? false,
    rental: base?.rental ?? false,
    rentalLocation: base?.rentalLocation ?? "spain",
    cadastralRef: base?.cadastralRef ?? "",
    rectifiesId: creditNote && base ? base.id : (base?.rectifiesId ?? ""),
    lines: base?.lines.length ? base.lines.map((l) => toLineDraft(l, creditNote)) : [emptyLine()],
    payments: isCopy ? [] : (base?.payments.map((p) => ({ ...p, amount: formatEurosInput(p.amount) })) ?? []),
    privateNotes:
      creditNote && base
        ? t("purchases.purchaseForm.initialState.invoice", { number: base.number })
        : isCopy
          ? ""
          : (base?.privateNotes ?? ""),
    tags: base?.tags ?? [],
    attachments: isCopy ? [] : (base?.attachments ?? []),
    asset: toAssetDraft(base?.asset),
  };
}

export function PurchaseFormPage({ kind = "invoice" }: { kind?: PurchaseFormKind }) {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const existing = id ? purchasesStore.get(id) : undefined;
  const copy = FORM_KINDS[kind];

  // An investment good opened from the invoices' path, or the other way round
  if (existing && Boolean(existing.asset) !== (kind === "asset")) {
    const other = existing.asset ? ASSETS_PATH : PURCHASES_PATH;
    return <Navigate to={`${other}/${existing.id}`} replace />;
  }

  if (id && !existing) {
    return (
      <Page>
        <PageHeader title={t("purchases.purchaseForm.purchaseFormPage.title")} />
        <p className="m-0 text-muted-foreground">{t("purchases.purchaseForm.purchaseFormPage.invoice")}</p>
        <Link to={copy.listPath} className={cn(buttonVariants({ variant: "secondary" }), "self-start")}>
          {copy.back}
        </Link>
      </Page>
    );
  }

  const source = !existing ? purchasesStore.get(params.get("desde") ?? "") : undefined;
  const creditNote = params.get("abono") === "1";
  const justSaved = !existing ? purchasesStore.get(params.get("registrada") ?? "") : undefined;
  return (
    <SectionsAtAGlance when={Boolean(existing)}>
      <PurchaseForm
        // A new ?desde= or ?registrada= starts over
        key={`${kind}-${existing?.id ?? params.toString()}`}
        kind={kind}
        existing={existing}
        source={source}
        creditNote={creditNote}
        justSaved={justSaved}
        presetSupplierId={!existing && !source ? params.get("proveedor") : null}
        handoffId={!existing ? params.get("leer") : null}
      />
    </SectionsAtAGlance>
  );
}

/** The fields a reading can mark, in the form's order, by their `data-field`. */
const FLAG_LABELS = {
  get supplierId() {
    return t("navigation.labels.supplier");
  },
  get number() {
    return t("purchases.purchaseForm.flagLabels.number");
  },
  get issuedOn() {
    return t("purchases.purchaseForm.flagLabels.dateInvoice");
  },
  get bookedOn() {
    return t("purchases.purchaseForm.flagLabels.date");
  },
  get withholding() {
    return t("common.withholding");
  },
  get lines() {
    return t("purchases.purchaseForm.flagLabels.concepts");
  },
  get operationType() {
    return t("purchases.purchaseForm.flagLabels.typeOperation");
  },
} as const;

export function PurchaseForm({
  kind,
  existing,
  source,
  creditNote,
  justSaved,
  presetSupplierId,
  handoffId,
  review,
}: {
  kind: PurchaseFormKind;
  existing?: PurchaseInvoice;
  source?: PurchaseInvoice;
  creditNote: boolean;
  /** From "Nueva factura recibida" on a supplier's sheet. */
  presetSupplierId: string | null;
  /** The invoice registered right before, with "Registrar y añadir otra". */
  justSaved?: PurchaseInvoice;
  /** A file handed over to be read, from the list or the expense form. */
  handoffId: string | null;
  /** From another app's spreadsheet: saving settles the invoice, which is imported later. */
  review?: FormReview<PurchaseInvoice>;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const copy = FORM_KINDS[kind];
  const isAssetForm = kind === "asset";
  const [form, setForm] = useState(() => {
    const initial = initialState(existing ?? source ?? review?.document, !existing && !review, creditNote, kind);
    return presetSupplierId && contactsStore.get("supplier", presetSupplierId)
      ? prefillFromSupplier(initial, presetSupplierId, kind)
      : initial;
  });
  // Files picked here are only stored if the form is saved
  useDiscardOnLeave(form.attachments);
  const { t } = useTranslation();
  const formErrors = useFormErrors<ErrorKey>(
    {
      supplierId: t("formErrors.fields.supplier"),
      number: t("formErrors.fields.number"),
      issuedOn: t("formErrors.fields.issuedOn"),
      bookedOn: t("formErrors.fields.bookedOn"),
      imputation: t("formErrors.fields.imputation"),
      lines: t("formErrors.fields.lines"),
      asset: t("formErrors.fields.asset"),
      payments: t("formErrors.fields.payments"),
      vatImputation: t("formErrors.fields.vatImputation"),
      customsDocument: t("formErrors.fields.customsDocument"),
    },
    { fromStart: Boolean(review) },
  );
  const lockedQuarterOf = useLockedQuarter();
  // The booking date decides the quarter, so it's the one a closed quarter locks
  const locked = existing ? lockedQuarterOf(existing.bookedOn) : null;
  const [advanced, setAdvanced] = useState(
    () => form.lines.some((l) => l.surchargeRate || l.detail || l.serviceFrom || l.serviceTo) || doubtsAdvanced(review),
  );
  const [reordering, setReordering] = useState(false);
  const [dueTerm, setDueTerm] = useState<number | null | "custom">(() =>
    form.dueOn === null
      ? null
      : (form.issuedOn && DUE_TERMS.find((d) => addDays(form.issuedOn, d) === form.dueOn)) || "custom",
  );
  // Whether the booking date follows the issue date, until it is changed by hand
  const [bookedFollows, setBookedFollows] = useState(form.bookedOn === form.issuedOn);
  // Prefill from the supplier's last invoice only on a blank form, until the user picks a type
  const [prefill, setPrefill] = useState(!existing && !source && !review);

  // "Gestionar los pagos" links straight to the payments section
  const paymentsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (location.hash === "#pagos") paymentsRef.current?.scrollIntoView({ block: "start" });
  }, [location.hash]);

  // Fields a reading with AI flagged, until they are changed
  const [flags, setFlags] = useState<
    Partial<Record<InvoiceFlag | ErrorKey | "operationType" | "operationOn" | "dueOn" | "expenseType", string>>
  >(() => reviewFlags(review));
  // The total printed on the document read, to compare with the form's
  const [readTotal, setReadTotal] = useState<Cents | null>(review?.statedTotal ?? null);
  // The supplier read, when it isn't one of the user's yet
  const [readSupplier, setReadSupplier] = useState<ExtractedPurchase["supplier"] | null>(null);
  // The expense type the model proposed, when the supplier had no invoice to go by
  const [readType, setReadType] = useState<ExpenseType | null>(null);
  const clearFlag = (key: string) => setFlags((f) => (key in f ? { ...f, [key]: undefined } : f));
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    clearFlag(key);
  };
  const setLines = (update: (lines: LineDraft[]) => LineDraft[]) => {
    setForm((f) => ({ ...f, lines: update(f.lines) }));
    clearFlag("lines");
  };
  const setLine = (lineId: string, changes: Partial<LineDraft>) =>
    setLines((lines) => lines.map((l) => (l.id === lineId ? { ...l, ...changes } : l)));
  const setPayments = (update: (payments: PaymentDraft[]) => PaymentDraft[]) => {
    setForm((f) => ({ ...f, payments: update(f.payments) }));
    clearFlag("payments");
  };

  const carriesVat = purchaseCarriesVat(form.operationType);
  const parsedLines = form.lines.map(parseLine);
  const totals = invoiceTotals(
    parsedLines.filter((l) => l !== null),
    WITHHOLDING_RATES[form.withholding],
  );
  const imputation = parseImputation(form.imputation);
  const vatImputation = form.vatImputation.trim() === "" ? null : parseImputation(form.vatImputation);
  const deductible = deductibleAmounts(totals, imputation ?? 0, vatImputation);
  const paymentAmounts = form.payments.map((p) => parseEuros(p.amount) ?? cents(0));
  const pending = amountOutstanding(totals.total, paymentAmounts);
  const incompletePayment = form.payments.some(
    (p) => !p.date || parseEuros(p.amount) === null || parseEuros(p.amount) === 0 || !p.paymentMethodId,
  );
  const paymentsError = incompletePayment
    ? t("purchases.purchaseForm.paymentsError.paymentDateAmountMethod")
    : Math.abs(sumCents(paymentAmounts)) > Math.abs(totals.total)
      ? t("purchases.purchaseForm.paymentsError.paymentsTotal", { eUR: formatEUR(totals.total) })
      : undefined;
  const assetError = isAssetForm ? assetDraftError(form.asset) : undefined;
  const amortized =
    isAssetForm && !assetError && imputation !== null && form.issuedOn
      ? {
          value: amortizableValue(totals.base, totals.vat, imputation, vatImputation),
          startsOn: form.operationOn || form.issuedOn,
          plan: toAsset(form.asset),
        }
      : null;

  const suppliers = withReviewed(useContacts("supplier"), review?.contact);
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const supplier = suppliers.find((s) => s.id === form.supplierId);
  // New lines take the supplier's default discount
  const lineDiscount = supplier?.discount ? formatDecimalInput(supplier.discount) : "0";
  const isCreditNote = Boolean(form.rectifiesId) || (creditNote && !existing);
  const creditable = purchasesStore
    .all()
    .filter(
      (d) =>
        d.id !== existing?.id &&
        Boolean(d.asset) === isAssetForm &&
        (!form.supplierId || d.supplierId === form.supplierId) &&
        !d.rectifiesId,
    );
  const title = existing
    ? `${copy.editTitle} ${existing.number}`
    : review
      ? `${copy.editTitle} ${review.document.number}`
      : isCreditNote
        ? t("purchases.purchaseForm.title.newSupplier")
        : copy.newTitle;

  const changeSupplier = (supplierId: string) => {
    setForm((f) => (prefill ? prefillFromSupplier(f, supplierId, kind) : { ...f, supplierId }));
    clearFlag("supplierId");
    clearFlag("number");
  };

  const changeIssuedOn = (issuedOn: string) => {
    setForm((f) => ({
      ...f,
      issuedOn,
      bookedOn: bookedFollows ? issuedOn : f.bookedOn,
      dueOn: typeof dueTerm === "number" && issuedOn ? addDays(issuedOn, dueTerm) : f.dueOn,
    }));
    clearFlag("issuedOn");
  };

  const changeOperationType = (operationType: PurchaseOperationType) => {
    const vat = purchaseCarriesVat(operationType);
    clearFlag("operationType");
    setForm((f) => ({
      ...f,
      operationType,
      // Invoices without VAT go at 0%; going back to one with VAT restores the general rate
      lines:
        vat === purchaseCarriesVat(f.operationType)
          ? f.lines
          : f.lines.map((l) => ({ ...l, vatRate: vat ? 0.21 : 0, surchargeRate: 0 })),
    }));
  };

  /** Fills the form with what was read; the document wins over the supplier's usual terms. */
  const applyReading = ({ draft, supplierId, issues }: PurchaseExtraction, attachment: Attachment) => {
    const lines = linesFromDraft(draft);
    const proposedType =
      prefill && !isAssetForm && !(supplierId && lastExpenseType(supplierId, purchasesStore.all()))
        ? draft.expenseType
        : null;
    setForm((f) => {
      const base = supplierId ? (existing ? { ...f, supplierId } : prefillFromSupplier(f, supplierId, kind)) : f;
      const issuedOn = draft.issuedOn ?? base.issuedOn;
      return {
        ...base,
        expenseType: proposedType ?? base.expenseType,
        number: draft.number.trim() || base.number,
        issuedOn,
        bookedOn: bookedFollows ? issuedOn : base.bookedOn,
        dueOn: draft.dueOn ?? base.dueOn,
        lines: lines.length ? lines : base.lines,
        withholding: draft.withholding
          ? withholdingKindOf(draft.withholding.rate)
          : lines.length
            ? "none"
            : base.withholding,
      };
    });
    if (draft.dueOn) setDueTerm("custom");
    if (lines.some((l) => l.surchargeRate)) setAdvanced(true);
    formErrors.reset();
    // Sent from the import page to fix something: that field is marked too
    setFlags({
      ...invoiceFlags(issues, Boolean(supplierId)),
      ...problemWarnings(t, handedOff(attachment.id)?.problem, "invoice"),
    });
    setReadTotal(draft.total);
    setReadSupplier(!supplierId && draft.supplier.name.trim() ? draft.supplier : null);
    setReadType(proposedType);
  };
  const reading = useReading(applyReading);
  const sendToForm = useSendToForm();
  // Opened from the import page to review a reading: saving goes back there
  const [searchParams] = useSearchParams();
  const batch = handoffId ? batchOf(searchParams.get("lote")) : null;
  useHandoff(handoffId, (a) => setForm((f) => ({ ...f, attachments: [...f.attachments, a] })), reading);
  // A new invoice reads the first PDF or photo attached to it
  const autoRead = reading.available && !existing && !source && reading.state.status === "idle";
  const changeAttachments = (attachments: Attachment[]) => {
    const added = attachments.find((a) => isReadable(a.name) && !form.attachments.some((x) => x.id === a.id));
    set("attachments", attachments);
    if (autoRead && added) void reading.read(added);
  };
  const readDone = reading.state.status === "done" ? reading.state : null;
  const totalMismatch = readTotal !== null && totalDiffers(readTotal, totals.total, form.lines.length);
  // The marked fields, in the form's order, for the reading's notice to lead to
  const flagged = (Object.keys(FLAG_LABELS) as (keyof typeof FLAG_LABELS)[])
    .filter((key) => (key === "lines" ? flags.lines || totalMismatch : flags[key]))
    .map((key) => ({ field: key, label: FLAG_LABELS[key] }));
  const suggestExpense =
    readDone && kind === "invoice" && betterForm(readDone.extraction.draft, "invoice") === "expense";
  const readCurrency = readDone?.extraction.draft.currency.toUpperCase();

  function validate(): Errors {
    const next: Errors = {};
    if (!form.supplierId) next.supplierId = flags.supplierId ?? t("purchases.purchaseForm.validate.supplier");
    if (!form.number.trim()) next.number = t("purchases.purchaseForm.validate.number");
    else if (
      form.supplierId &&
      form.issuedOn &&
      isDuplicatePurchase(
        { id: existing?.id, supplierId: form.supplierId, number: form.number, issuedOn: form.issuedOn },
        [...purchasesStore.all(), ...(review?.others ?? [])],
      )
    )
      next.number = t("purchases.purchaseForm.validate.invoice");
    if (!form.issuedOn) next.issuedOn = t("purchases.purchaseForm.validate.dateInvoice");
    else if (!isSupportedDate(form.issuedOn)) next.issuedOn = t("purchases.purchaseForm.validate.date");
    if (!form.bookedOn) next.bookedOn = t("purchases.purchaseForm.validate.date2");
    else if (!isSupportedDate(form.bookedOn)) next.bookedOn = t("purchases.purchaseForm.validate.date");
    else if (form.issuedOn && !isValidBookingDate(form.issuedOn, form.bookedOn))
      next.bookedOn = t("purchases.purchaseForm.validate.previousDate");
    else if (lockedQuarterOf(form.bookedOn)) next.bookedOn = lockedMessage(lockedQuarterOf(form.bookedOn)!);
    if (imputation === null) next.imputation = t("purchases.purchaseForm.validate.number2");
    if (form.vatImputation.trim() !== "" && vatImputation === null)
      next.vatImputation = t("purchases.purchaseForm.validate.number3");
    if (form.operationType === "import" && totals.vat !== 0 && !form.customsDocument.trim())
      next.customsDocument = t("purchases.purchaseForm.validate.importsVatNumber");
    next.lines = linesError(form.lines) ?? (review?.asksLines ? flags.lines : undefined);
    if (isAssetForm) next.asset = assetError;
    next.payments = paymentsError;
    return next;
  }

  function save(after: AfterSave = "list") {
    if (!formErrors.passes(validate())) return;

    const doc: PurchaseInvoice = {
      id: existing?.id ?? review?.document.id ?? newId(),
      supplierId: form.supplierId,
      number: form.number.trim(),
      issuedOn: form.issuedOn,
      bookedOn: form.bookedOn,
      dueOn: form.dueOn,
      expenseType: form.expenseType,
      imputation: imputation!,
      vatImputation,
      withholding: form.withholding,
      operationType: form.operationType,
      operationOn: form.operationOn || null,
      customsDocument: form.operationType === "import" ? form.customsDocument.trim() || undefined : undefined,
      cashBasis: form.cashBasis,
      rental: form.rental,
      rentalLocation: form.rental ? form.rentalLocation : undefined,
      cadastralRef: form.rental ? form.cadastralRef.trim() || undefined : undefined,
      rectifiesId: form.rectifiesId || undefined,
      lines: toLines(form.lines),
      payments: form.payments.map((p) => ({
        id: p.id,
        date: p.date,
        amount: parseEuros(p.amount)!,
        paymentMethodId: p.paymentMethodId,
      })),
      privateNotes: form.privateNotes.trim(),
      tags: form.tags.length ? form.tags : undefined,
      attachments: form.attachments.length ? form.attachments : undefined,
      asset: isAssetForm ? toAsset(form.asset) : undefined,
    };

    if (review) {
      review.onSave(doc, supplier);
      return;
    }
    if (existing) purchasesStore.update(existing.id, doc);
    // Back in the batch, its row waits for the server before leaving it
    else if (batch) void trackSave(doc.attachments, purchasesStore.add(doc));
    else purchasesStore.add(doc);

    if (after === "edit") navigate(`${copy.listPath}/${doc.id}`);
    else if (after === "another") {
      navigate(`${copy.newPath}?registrada=${doc.id}`);
      scrollPageTo(0);
    } else if (batch) navigate(BULK_PATHS[batch]);
    else navigate(`${copy.listPath}?periodo=${periodKeyOf(doc.bookedOn)}`);
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save();
  };

  const actions = (className?: string) =>
    review ? (
      <ReviewActions remaining={review.remaining} className={className} />
    ) : (
      <div className={cn("flex gap-2.5", className)}>
        {!existing ? (
          <div className="flex flex-1 lg:flex-none">
            <Button type="submit" className="flex-1 rounded-r-none lg:flex-none">
              {isCreditNote
                ? t("purchases.purchaseForm.actions.record")
                : isAssetForm
                  ? t("purchases.purchaseForm.actions.record2")
                  : t("purchases.purchaseForm.actions.recordInvoice")}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("purchases.purchaseForm.actions.methodsRecord")}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "rounded-l-none border-l border-primary-foreground/25 px-2.5",
                )}
              >
                <ChevronDown aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => save("edit")}>
                  <FilePen aria-hidden="true" />
                  {t("purchases.purchaseForm.actions.record3")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => save("another")}>
                  <FilePlus2 aria-hidden="true" />
                  {isAssetForm
                    ? t("purchases.purchaseForm.actions.recordAdd")
                    : t("purchases.purchaseForm.actions.recordAdd2")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : (
          <Button type="submit" className="flex-1 lg:flex-none">
            {t("common.saveChanges")}
          </Button>
        )}
      </div>
    );

  const vatLabel = (line: ReturnType<typeof parseLine>) =>
    line ? formatEUR(applyRate(lineBase(line), line.vatRate)) : "—";

  // After a failed save, the save's own check keeps the errors it found up to date
  const errors = formErrors.current(validate);

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5 px-5 pt-6 pb-8 lg:gap-6 lg:px-8">
        <PageHeader
          back={
            review ? (
              <ReviewBackLink />
            ) : batch ? (
              <BackLink to={BULK_PATHS[batch]} label={t("bulkReading.backToBatch")} />
            ) : (
              <BackLink to={copy.listPath} label={copy.back} />
            )
          }
          title={title}
          actions={
            !locked && (
              <>
                <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => setCreatingSupplier(true)}>
                  {t("purchases.newSupplier")}
                </Button>
                {actions("hidden lg:flex")}
              </>
            )
          }
        />

        {locked && <LockedNotice period={locked} noun={t("purchases.purchaseForm.thisInvoice")} />}

        {justSaved && !source && (
          <Notice role="status" tone="success">
            {t(isAssetForm ? "purchases.purchaseForm.assetSaved" : "purchases.purchaseForm.invoiceSaved", {
              number: justSaved.number,
              supplier: supplierOf(justSaved).name,
            })}
          </Notice>
        )}

        {source && !existing && (
          <Notice tone="info">
            {creditNote
              ? t("purchases.purchaseForm.invoice", { number: source.number })
              : t("purchases.purchaseForm.invoiceNumber", { number: source.number })}
          </Notice>
        )}

        <fieldset
          disabled={Boolean(locked)}
          className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0 lg:gap-6 disabled:[&_button:disabled]:opacity-60"
        >
          {!review && (
            <ReceiptDrop
              attachments={form.attachments}
              onChange={changeAttachments}
              readLabel={autoRead ? t("purchases.purchaseForm.readWithAi") : undefined}
              onRead={reading.available ? (a) => void reading.read(a) : undefined}
              readingId={reading.state.status === "reading" ? reading.state.attachment.id : undefined}
            />
          )}

          <ReadingNotice
            state={reading.state}
            onRetry={() => reading.state.status === "failed" && void reading.read(reading.state.attachment)}
            tone={flagged.length > 0 || readCurrency !== "EUR" ? "warning" : "success"}
          >
            {readDone && (
              <div className="flex flex-col gap-1">
                <div>
                  <ReadSummary name={readDone.attachment.name} fields={flagged} />
                </div>
                {readCurrency && readCurrency !== "EUR" && (
                  <p className="m-0">{t("purchases.purchaseForm.description", { readCurrency })}</p>
                )}
                {readSupplier && !form.supplierId && (
                  <p className="m-0">
                    {readSupplier.name}
                    {readSupplier.taxId && ` (${readSupplier.taxId})`}
                    {t("purchases.purchaseForm.suppliers")}
                    <Button variant="link" onClick={() => setCreatingSupplier(true)}>
                      {t("purchases.purchaseForm.createSupplier")}
                    </Button>
                  </p>
                )}
                {suggestExpense && (
                  <p className="m-0">
                    {t("purchases.purchaseForm.withoutVat")}
                    <Button
                      variant="link"
                      onClick={() => sendToForm(NEW_EXPENSE_PATH, readDone.attachment, readDone.extraction)}
                    >
                      {t("purchases.purchaseForm.expense")}
                    </Button>
                  </p>
                )}
              </div>
            )}
          </ReadingNotice>

          <Section title={t("purchases.purchaseForm.informationInvoice")} index={1}>
            {supplier && <SupplierSummary supplier={supplier} />}

            <div className="grid gap-4 sm:grid-cols-2 @5xl:grid-cols-3">
              <Field
                label={t("navigation.labels.supplier")}
                required
                name="supplierId"
                error={errors.supplierId}
                warning={flags.supplierId}
                action={
                  <Button variant="link" onClick={() => setCreatingSupplier(true)}>
                    {t(review?.newContact && !form.supplierId ? "importReview.form.addTaxId" : "purchases.newSupplier")}
                  </Button>
                }
              >
                {(p) => (
                  <Select
                    value={form.supplierId}
                    // Radix fires "" when the options change (a supplier was just created); ignore it
                    onValueChange={(v) => v && changeSupplier(v)}
                  >
                    <SelectTrigger {...p} className="w-full font-normal aria-invalid:border-destructive">
                      <span className="min-w-0 flex-1 truncate text-left">
                        <SelectValue placeholder={t("purchases.purchaseForm.supplierPlaceholder")} />
                      </span>
                      <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                    </SelectTrigger>
                    <SelectContent>
                      {[...suppliers]
                        .sort((a, b) => a.name.localeCompare(b.name, "es"))
                        .map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name} · <span className="tabular-nums">{s.taxId}</span>
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>

              <Field
                label={t("purchases.purchaseForm.number")}
                required
                name="number"
                error={errors.number}
                warning={flags.number}
                help={t("purchases.purchaseForm.numberInvoiceHelp")}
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

              {isCreditNote && (
                <Field
                  label={t("purchases.purchaseForm.invoice2")}
                  help={t("purchases.purchaseForm.invoiceSupplierHelp")}
                >
                  {(p) => (
                    <GroupedSelect
                      {...p}
                      value={form.rectifiesId || "none"}
                      onChange={(v) => set("rectifiesId", v === "none" ? "" : v)}
                      groups={[
                        {
                          options: [
                            { value: "none", label: t("purchases.purchaseForm.noLinkedInvoice") },
                            ...creditable.map((d) => ({
                              value: d.id,
                              label: `${d.number} · ${supplierOf(d).name} · ${formatDate(d.issuedOn)}`,
                            })),
                          ],
                        },
                      ]}
                    />
                  )}
                </Field>
              )}

              <Field
                label={t("purchases.purchaseForm.dateInvoice")}
                name="issuedOn"
                required
                error={errors.issuedOn}
                warning={flags.issuedOn}
              >
                {(p) => (
                  <Input {...p} type="date" value={form.issuedOn} onChange={(e) => changeIssuedOn(e.target.value)} />
                )}
              </Field>

              <Field
                label={t("purchases.purchaseForm.date")}
                required
                name="bookedOn"
                error={errors.bookedOn}
                warning={flags.bookedOn}
                help={t("purchases.purchaseForm.quarterHelp")}
                hint={
                  form.issuedOn && form.bookedOn && !errors.bookedOn && isBookedLate(form.issuedOn, form.bookedOn)
                    ? t("purchases.purchaseForm.hint", { quarterName: quarterName(form.bookedOn) })
                    : undefined
                }
              >
                {(p) => (
                  <Input
                    {...p}
                    type="date"
                    min={form.issuedOn || undefined}
                    value={form.bookedOn}
                    onChange={(e) => {
                      setBookedFollows(e.target.value === form.issuedOn);
                      set("bookedOn", e.target.value);
                    }}
                  />
                )}
              </Field>

              <Field
                label={t("purchases.purchaseForm.dueDate")}
                name="dueOn"
                warning={flags.dueOn}
                hint={
                  form.dueOn
                    ? t("purchases.purchaseForm.hint2", { date: formatDate(form.dueOn) })
                    : t("purchases.purchaseForm.withoutDateDueDateHint")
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
                      aria-label={t("purchases.purchaseForm.ariaLabel")}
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
                          {term === null
                            ? t("purchases.purchaseForm.withoutDate")
                            : t("purchases.purchaseForm.action", { term })}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </Field>

              <Field
                label={t("purchases.purchaseForm.typeExpense")}
                name="expenseType"
                warning={flags.expenseType}
                help={t("purchases.purchaseForm.accountPlanHelp")}
                hint={
                  isAssetForm
                    ? t("purchases.purchaseForm.typeHint")
                    : prefill && lastExpenseType(form.supplierId, purchasesStore.all())
                      ? t("purchases.purchaseForm.invoiceSupplierHint")
                      : prefill && readType === form.expenseType
                        ? t("purchases.purchaseForm.readDocumentHint")
                        : undefined
                }
              >
                {(p) => (
                  <GroupedSelect
                    {...p}
                    value={form.expenseType}
                    onChange={(v) => {
                      set("expenseType", v as ExpenseType);
                      setPrefill(false);
                    }}
                    groups={copy.expenseTypes}
                  />
                )}
              </Field>

              <Field
                label={t("purchases.purchaseForm.label")}
                name="imputation"
                error={errors.imputation}
                warning={flags.imputation}
                help={t("purchases.purchaseForm.invoiceAccountHelp")}
              >
                {(p) => <PercentInput {...p} value={form.imputation} onChange={(v) => set("imputation", v)} />}
              </Field>

              <Field
                label={t("common.withholding")}
                name="withholding"
                warning={flags.withholding}
                help={t("purchases.purchaseForm.supplierProfessionalHelp")}
              >
                {(p) => (
                  <GroupedSelect
                    {...p}
                    value={form.withholding}
                    onChange={(v) => set("withholding", v as WithholdingKind)}
                    groups={WITHHOLDING_GROUPS}
                  />
                )}
              </Field>
            </div>
          </Section>

          <Section
            title={t("purchases.purchaseForm.concepts")}
            index={2}
            action={
              reordering ? (
                <Button variant="secondary" size="sm" onClick={() => setReordering(false)}>
                  {t("common.finishReordering")}
                </Button>
              ) : (
                <Button variant="secondary" size="sm" aria-pressed={advanced} onClick={() => setAdvanced((a) => !a)}>
                  <ChevronDown
                    className={cn("size-4 transition-transform duration-200", advanced && "rotate-180")}
                    aria-hidden="true"
                  />
                  {advanced ? t("common.hideAdvanced") : t("common.showAdvanced")}
                </Button>
              )
            }
          >
            {!carriesVat && (
              <p className="m-0 text-sm text-muted-foreground">
                {t("purchases.purchaseForm.typeOperation")}
                {PURCHASE_OPERATION_TYPES.find((o) => o.value === form.operationType)?.label}
                {t("purchases.purchaseForm.supplierInvoiceWithoutVat")}
              </p>
            )}
            <div data-field="lines" className="contents">
              <LinesEditor
                pricing="cost"
                lines={form.lines}
                parsed={parsedLines}
                chargesVat={carriesVat}
                advanced={advanced}
                reordering={reordering}
                invalid={Boolean(errors.lines)}
                doubts={flags.lines ? review?.lineDoubts : undefined}
                vatLabel={vatLabel}
                onChange={setLine}
                onRemove={(lineId) =>
                  setLines((lines) =>
                    lines.length > 1 ? lines.filter((l) => l.id !== lineId) : [emptyLine(undefined, lineDiscount)],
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
              {review && flags.lines ? (
                <LinesDoubt
                  message={flags.lines}
                  onConfirm={linesError(form.lines) ? undefined : () => clearFlag("lines")}
                />
              ) : errors.lines ? (
                <p role="alert" className="m-0 text-sm text-destructive">
                  {errors.lines}
                </p>
              ) : (
                flags.lines && <p className="m-0 text-sm text-destructive">{flags.lines}</p>
              )}
            </div>
            <Button
              variant="secondary"
              className="self-start"
              onClick={() => setLines((lines) => [...lines, emptyLine(carriesVat ? 0.21 : 0, lineDiscount)])}
            >
              <Plus strokeWidth={2} aria-hidden="true" />
              {t("purchases.purchaseForm.addConcept")}
            </Button>
          </Section>

          <Totals totals={totals} withholding={form.withholding} advanced={advanced} />

          {totalMismatch && !(review && flags.lines) && (
            <Notice tone="warning">
              {t("purchases.purchaseForm.totalDocument", { eUR: formatEUR(readTotal!), eUR2: formatEUR(totals.total) })}
            </Notice>
          )}

          <DeductibleStrip
            base={isAssetForm ? (amortized?.value ?? cents(0)) : deductible.base}
            baseLabel={isAssetForm ? t("purchases.purchaseForm.amortizableValue") : t("navigation.labels.expense")}
            vat={deductible.vat}
            imputation={imputation}
            vatImputation={vatImputation}
            invalid={imputation === null}
          />

          {isAssetForm && (
            <Section title={t("purchases.purchaseForm.information")} index={4}>
              <div data-field="asset" className="contents">
                <AssetSection
                  draft={form.asset}
                  error={errors.asset}
                  asset={amortized}
                  onChange={(asset) => {
                    // The kind of good decides the amortization account
                    const account = asset.category ? ASSET_CATEGORIES[asset.category].account : null;
                    setForm((f) => ({
                      ...f,
                      asset,
                      expenseType: account && asset.category !== f.asset.category ? account : f.expenseType,
                    }));
                  }}
                />
              </div>
            </Section>
          )}

          <div ref={paymentsRef} id="pagos" className="scroll-mt-4">
            <Section title={t("purchases.purchaseForm.payments")} index={4}>
              <div data-field="payments" className="contents">
                <Payments
                  payments={form.payments}
                  total={totals.total}
                  pending={pending}
                  status={paymentStatus(totals.total, paymentAmounts)}
                  error={errors.payments ?? flags.payments}
                  overpaid={Boolean(errors.payments) && !incompletePayment}
                  issuedOn={form.issuedOn}
                  onChange={setPayments}
                />
              </div>
            </Section>
          </div>

          <Section title={t("purchases.purchaseForm.notes")} index={5}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("purchases.purchaseForm.notes2")} help={t("purchases.purchaseForm.help")}>
                {(p) => (
                  <Textarea
                    {...p}
                    rows={2}
                    value={form.privateNotes}
                    onChange={(e) => set("privateNotes", e.target.value)}
                  />
                )}
              </Field>
              <TagsField tags={form.tags} onChange={(tags) => set("tags", tags)} />
            </div>
          </Section>

          <Section
            title={t("purchases.purchaseForm.titleText")}
            index={6}
            defaultOpen={hasAdvancedOptions(form) || Boolean(flags.operationOn || flags.operationType)}
          >
            <div className="grid gap-4 sm:grid-cols-2 @5xl:grid-cols-3">
              <Field
                label={t("purchases.purchaseForm.dateOperation")}
                name="operationOn"
                warning={flags.operationOn}
                hint={t("purchases.purchaseForm.dateHint")}
              >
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
                label={t("purchases.purchaseForm.typeOperation2")}
                name="operationType"
                warning={flags.operationType}
                help={t("purchases.purchaseForm.vatHelp")}
              >
                {(p) => (
                  <Select
                    value={form.operationType}
                    onValueChange={(v) => changeOperationType(v as PurchaseOperationType)}
                  >
                    <SelectTrigger {...p} className="w-full font-normal">
                      <span className="min-w-0 flex-1 truncate text-left">
                        <SelectValue>
                          {PURCHASE_OPERATION_TYPES.find((o) => o.value === form.operationType)?.label}
                        </SelectValue>
                      </span>
                      <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                    </SelectTrigger>
                    <SelectContent className="max-w-[min(36rem,calc(100vw-2rem))]">
                      {PURCHASE_OPERATION_TYPES.map((o) => (
                        <SelectItem key={o.value} value={o.value} className="h-auto min-h-9 py-2">
                          {o.label}
                          <span className="block text-sm font-normal text-muted-foreground">{o.hint}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Field
                label={t("purchases.purchaseForm.vat")}
                name="vatImputation"
                error={errors.vatImputation}
                warning={flags.vatImputation}
                hint={t("purchases.purchaseForm.hint3")}
                help={t("purchases.purchaseForm.vatHelp2")}
              >
                {(p) => (
                  <PercentInput
                    {...p}
                    value={form.vatImputation}
                    placeholder={form.imputation}
                    onChange={(v) => set("vatImputation", v)}
                  />
                )}
              </Field>
              {form.operationType === "import" && (
                <Field
                  label={t("purchases.purchaseForm.number2")}
                  required={totals.vat !== 0}
                  name="customsDocument"
                  error={errors.customsDocument}
                  help={t("purchases.purchaseForm.documentImportHelp")}
                >
                  {(p) => (
                    <Input
                      {...p}
                      value={form.customsDocument}
                      onChange={(e) => set("customsDocument", e.target.value)}
                      className="tabular-nums"
                    />
                  )}
                </Field>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <CheckField
                label={t("purchases.purchaseForm.supplierRegime")}
                help={t("purchases.purchaseForm.supplierVatHelp")}
                checked={form.cashBasis}
                onChange={(v) => set("cashBasis", v)}
              />
              <CheckField
                label={t("purchases.purchaseForm.operation")}
                help={t("purchases.purchaseForm.help2")}
                checked={form.rental}
                onChange={(v) => {
                  set("rental", v);
                  // Rentals of premises carry the 19 % withholding
                  if (v && form.withholding === "none") set("withholding", "rental");
                }}
              />
              {form.rental && (
                <div className="grid gap-4 pl-7.5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <Field label={t("purchases.purchaseForm.label2")}>
                    {(p) => (
                      <GroupedSelect
                        {...p}
                        value={form.rentalLocation}
                        onChange={(v) => set("rentalLocation", v as RentalLocation)}
                        groups={[{ options: RENTAL_LOCATIONS }]}
                      />
                    )}
                  </Field>
                  <Field label={t("purchases.purchaseForm.reference")}>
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
            </div>
          </Section>
        </fieldset>

        {/* Mobile: actions at the end of the form */}
        {!locked && actions("lg:hidden")}
        {review ? (
          <ReviewNotice review={review} date={form.bookedOn} flags={flags} errors={errors} formErrors={formErrors} />
        ) : (
          formErrors.render(errors)
        )}
        <NewContactDialog
          role="supplier"
          open={creatingSupplier}
          initial={
            form.supplierId
              ? undefined
              : (review?.newContact ?? (readSupplier ? contactFromDraft(readSupplier) : undefined))
          }
          onOpenChange={setCreatingSupplier}
          onCreated={(c) => {
            setForm((f) =>
              existing || review ? { ...f, supplierId: c.id } : withSupplierDefaults({ ...f, supplierId: c.id }, c),
            );
            clearFlag("supplierId");
          }}
        />
      </form>
    </TooltipProvider>
  );
}

function hasAdvancedOptions(form: FormState): boolean {
  return (
    form.operationType !== "national" ||
    form.vatImputation !== "" ||
    form.operationOn !== "" ||
    form.cashBasis ||
    form.rental
  );
}

/** "4T 2026" */
function quarterName(isoDate: string): string {
  const [year, month] = isoDate.split("-").map(Number);
  return periodLabel({ year: year!, quarter: quarterOfMonth(month! - 1) });
}

/** What the invoice lowers in the tax returns, after imputation. */
function DeductibleStrip({
  base,
  baseLabel,
  vat,
  imputation,
  vatImputation,
  invalid,
}: {
  base: Cents;
  baseLabel: string;
  vat: Cents;
  imputation: number | null;
  vatImputation: number | null;
  invalid: boolean;
}) {
  const { t } = useTranslation();
  const vatShare = vatImputation ?? imputation;
  return (
    <div
      className="flex animate-rise-in flex-wrap items-center gap-x-6 gap-y-1 rounded-xl bg-muted px-4 py-3 text-sm"
      style={{ "--i": 3 } as CSSProperties}
    >
      <span className="font-semibold">{t("purchases.purchaseForm.deductibleStrip.deductible")}</span>
      {invalid ? (
        <span className="text-muted-foreground">{t("purchases.purchaseForm.deductibleStrip.message")}</span>
      ) : (
        <>
          <span>
            <span className="text-muted-foreground">
              {baseLabel} ({imputation} %){" "}
            </span>
            <AnimatedAmount value={base} className="amount font-semibold" />
          </span>
          <span>
            <span className="text-muted-foreground">
              {t("purchases.purchaseForm.deductibleStrip.vat", { vatShare })}
            </span>
            <AnimatedAmount value={vat} className="amount font-semibold" />
          </span>
        </>
      )}
    </div>
  );
}

/** Contact and address of the chosen supplier, as on its invoice. */
function SupplierSummary({ supplier }: { supplier: Contact }) {
  const { t } = useTranslation();
  const row = (label: string, value: string | undefined) => (
    <div className="flex gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 min-w-0 break-words">{value || "—"}</dd>
    </div>
  );
  const province = supplier.province !== supplier.city ? supplier.province : undefined;
  const city = [[supplier.postalCode, supplier.city].filter(Boolean).join(" "), province].filter(Boolean).join(", ");
  return (
    <div className="grid gap-4 rounded-xl bg-muted p-4 text-sm sm:grid-cols-2">
      <dl className="m-0 flex flex-col gap-1">
        {row(t("navigation.labels.supplier"), supplier.name)}
        {row(t("common.taxId"), supplier.taxId)}
        {row(t("common.email"), supplier.email)}
      </dl>
      <dl className="m-0 flex flex-col gap-1">
        {row(t("common.address"), supplier.address)}
        {row(t("common.city"), city)}
        {row(t("common.country"), supplier.country)}
      </dl>
    </div>
  );
}

/** Payments made to the supplier: one for the whole amount, or several partial ones. */
function Payments({
  payments,
  total,
  pending,
  status,
  error,
  overpaid,
  issuedOn,
  onChange,
}: {
  payments: PaymentDraft[];
  total: Cents;
  pending: Cents;
  status: ReturnType<typeof paymentStatus>;
  error?: string;
  /** The payments add up to more than the total: every amount is marked, so a folded section opens. */
  overpaid: boolean;
  issuedOn: string;
  onChange: (update: (payments: PaymentDraft[]) => PaymentDraft[]) => void;
}) {
  const { t } = useTranslation();
  const [creatingMethod, setCreatingMethod] = useState(false);
  const update = (id: string, changes: Partial<PaymentDraft>) =>
    onChange((list) => list.map((p) => (p.id === id ? { ...p, ...changes } : p)));
  const addPayment = () =>
    onChange((list) => [
      ...list,
      {
        id: newId(),
        // Today, unless the invoice is dated later
        date: [toIsoDate(new Date()), issuedOn].sort().at(-1)!,
        amount: formatEurosInput(pending),
        paymentMethodId: list.at(-1)?.paymentMethodId ?? defaultPaymentMethodId(),
      },
    ]);
  const summary =
    status === "paid"
      ? t("purchases.purchaseForm.summary.message")
      : status === "partial"
        ? t("purchases.purchaseForm.summary.payment", { eUR: formatEUR(pending), eUR2: formatEUR(total) })
        : total === 0
          ? t("purchases.purchaseForm.summary.conceptsRecordPayment")
          : t("purchases.purchaseForm.summary.pendingPayment", { eUR: formatEUR(pending) });
  return (
    <div className="flex flex-col gap-3">
      <p className={cn("m-0 text-sm", status === "paid" ? "text-success" : "text-muted-foreground")}>{summary}</p>
      {payments.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {payments.map((p, i) => (
            <li
              key={p.id}
              className="grid grid-cols-2 items-end gap-2 rounded-lg border border-border p-3 sm:grid-cols-[10rem_9rem_minmax(0,14rem)_auto] sm:border-0 sm:p-0"
            >
              <label className="flex flex-col gap-1">
                <span className="field-label">{t("purchases.purchaseForm.messages.datePayment")}</span>
                <Input
                  type="date"
                  value={p.date}
                  aria-invalid={error && !p.date ? true : undefined}
                  onChange={(e) => update(p.id, { date: e.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="field-label">{t("common.amount")}</span>
                <span className="relative flex items-center">
                  <Input
                    inputMode="decimal"
                    value={p.amount}
                    aria-invalid={overpaid || (error && !parseEuros(p.amount)) ? true : undefined}
                    onChange={(e) => update(p.id, { amount: e.target.value })}
                    className="pr-7 text-right amount"
                  />
                  <span
                    className="pointer-events-none absolute right-3 text-sm text-muted-foreground"
                    aria-hidden="true"
                  >
                    €
                  </span>
                </span>
              </label>
              <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
                <span className="field-label" id={`${p.id}-method`}>
                  {t("purchases.purchaseForm.messages.methodPayment")}
                </span>
                <GroupedSelect
                  id={`${p.id}-method-select`}
                  aria-labelledby={`${p.id}-method`}
                  aria-invalid={error && !p.paymentMethodId ? true : undefined}
                  value={p.paymentMethodId}
                  onChange={(v) => update(p.id, { paymentMethodId: v })}
                  groups={[{ options: paymentMethodOptions(p.paymentMethodId) }]}
                  placeholder={t("purchases.purchaseForm.messages.methodPlaceholder")}
                  empty={t("purchases.purchaseForm.messages.payment")}
                />
              </label>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("purchases.purchaseForm.messages.removePayment", { value: i + 1 })}
                onClick={() => onChange((list) => list.filter((x) => x.id !== p.id))}
                className="col-span-2 justify-self-end text-muted-foreground hover:text-destructive sm:col-span-1"
              >
                <Trash2 strokeWidth={1.8} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="m-0 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={addPayment} disabled={status === "paid" || total === 0}>
          <Plus strokeWidth={2} aria-hidden="true" />
          {payments.length === 0
            ? t("purchases.purchaseForm.messages.mark")
            : t("purchases.purchaseForm.messages.recordPayment")}
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="secondary" aria-disabled className="cursor-not-allowed opacity-50">
              <Landmark strokeWidth={1.8} aria-hidden="true" />
              {t("purchases.purchaseForm.messages.movement")}
            </Button>
          </TooltipTrigger>
          <TooltipContent className="max-w-64">{t("purchases.purchaseForm.messages.accounts")}</TooltipContent>
        </Tooltip>
        <Button type="button" variant="secondary" className="ml-auto" onClick={() => setCreatingMethod(true)}>
          <Plus aria-hidden="true" />
          {t("purchases.purchaseForm.messages.newMethod")}
        </Button>
      </div>
      {creatingMethod && (
        <MethodDialog
          open
          onOpenChange={setCreatingMethod}
          method={null}
          // The new method goes to the payment being entered, the last one
          onCreated={(id) =>
            onChange((list) => list.map((p, i) => (i === list.length - 1 ? { ...p, paymentMethodId: id } : p)))
          }
        />
      )}
      {payments.length === 0 && total !== 0 && (
        <p className="m-0 text-xs text-muted-foreground">
          {t("purchases.purchaseForm.messages.markPayment", { eUR: formatEUR(pending) })}
        </p>
      )}
    </div>
  );
}
