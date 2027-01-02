import { dateLabels } from "@/i18n/dates";
import { t } from "@/i18n";
import { useState, type CSSProperties, type FormEvent } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronDown, FilePen, FilePlus2, Landmark } from "lucide-react";
import {
  cents,
  deductibleExpense,
  isDuplicateExpense,
  isSupportedDate,
  newId,
  toIsoDate,
  type Cents,
} from "@cuentalibre/core";
import type {
  Attachment,
  Expense,
  ExpenseType,
  OtherPayee,
  PurchaseExtraction,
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { useDiscardOnLeave } from "@/data/files";
import { lockedMessage } from "@/features/closing/closing-model";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { LockedNotice } from "@/features/closing/locked-notice";
import { AnimatedAmount } from "@/components/animated-amount";
import { useFormErrors } from "@/components/form-error-summary";
import {
  ReviewActions,
  ReviewBackLink,
  ReviewNotice,
  reviewFlags,
  type FormReview,
} from "@/features/transfer/form-review";
import { BackLink, Notice, Page, PageHeader } from "@/components/page";
import { contactsStore, useContacts } from "@/features/contacts/contacts-store";
import { NewContactDialog } from "@/features/contacts/new-contact-dialog";
import { TagsField } from "@/features/sales/document-editor";
import { CheckField, Field, GroupedSelect, Section, SectionsAtAGlance } from "@/features/sales/form-fields";
import { RENTAL_LOCATIONS, periodKeyOf } from "@/features/sales/sales-model";
import { formatEurosInput, parseEuros } from "@/lib/format";
import { settingsStore } from "@/features/settings/settings-store";
import { SOCIAL_SECURITY } from "@/mocks/expenses";
import { MethodDialog } from "@/features/settings/method-dialog";
import { defaultPaymentMethodId, paymentMethodOptions } from "@/features/settings/settings-model";
import { EXPENSES_PATH, NEW_EXPENSE_PATH, expenseIdentity, payeeOf } from "./expenses-model";
import { expensesStore } from "./expenses-store";
import { PercentInput, ReceiptDrop, parseImputation } from "./form-parts";
import { EXPENSE_TYPE_GROUPS, NEW_PURCHASE_PATH } from "./purchases-model";
import { BULK_PATHS, batchOf, problemWarnings, trackSave } from "./bulk-reading";
import { ReadSummary, ReadingNotice, handedOff, useHandoff, useReading, useSendToForm } from "./reading";
import { betterForm, draftTotal, expenseFlags, isReadable, type ExpenseFlag } from "./reading-model";
import { scrollPageTo } from "@/lib/page-scroll";

/** Values of the payee select besides the supplier ids. */
const NO_PAYEE = "none";
const OTHER_PAYEE = "other";
const DEFAULT_EXPENSE_TYPE: ExpenseType = "629";

interface Preset {
  label: string;
  expenseType: ExpenseType;
  concept: (date: string) => string;
  /** Read when the preset is applied, so it follows the settings. */
  amount?: () => Cents;
  payee?: OtherPayee;
}

/** The expenses a freelancer registers most often, one click away on a new expense. */
const PRESETS: Preset[] = [
  {
    get label() {
      return t("purchases.expenseForm.presets.contribution");
    },
    expenseType: "6422",
    concept: (date) => {
      const [year, month] = date.split("-").map(Number);
      return year
        ? t("purchases.expenseForm.presets.contribution2", { lowerCase: dateLabels.monthInSentence(month! - 1), year })
        : t("purchases.expenseForm.presets.contribution");
    },
    amount: () => settingsStore.get().tax.socialSecurityFee,
    payee: SOCIAL_SECURITY,
  },
  {
    get label() {
      return t("purchases.expenseForm.presets.label");
    },
    expenseType: "626",
    concept: () => t("purchases.expenseForm.presets.label"),
  },
  {
    get label() {
      return t("purchases.expenseForm.presets.label2");
    },
    expenseType: "631",
    concept: () => t("purchases.expenseForm.presets.feeConcept"),
  },
  {
    get label() {
      return t("purchases.expenseForm.presets.label3");
    },
    expenseType: "6292",
    concept: () => t("purchases.expenseForm.presets.travelConcept"),
  },
];

interface FormState {
  date: string;
  number: string;
  concept: string;
  amount: string;
  expenseType: ExpenseType;
  imputation: string;
  /** A supplier id, NO_PAYEE or OTHER_PAYEE. */
  payee: string;
  otherName: string;
  otherTaxId: string;
  paid: boolean;
  paidOn: string;
  paymentMethodId: string;
  rental: boolean;
  rentalLocation: RentalLocation;
  cadastralRef: string;
  privateNotes: string;
  tags: string[];
  attachments: Attachment[];
}

type ErrorKey = "date" | "number" | "concept" | "amount" | "imputation" | "otherName" | "paidOn" | "paymentMethodId";
type Errors = Partial<Record<ErrorKey, string>>;

/** What happens after creating, from the create button's menu. */
type AfterSave = "list" | "edit" | "another";

/** A supplier's last expense proposes the type and imputation; its sheet, the payment method. */
function prefillFromPayee(f: FormState, supplierId: string): FormState {
  const last = expensesStore
    .all()
    .filter((e) => e.supplierId === supplierId)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const method = contactsStore.get("supplier", supplierId)?.paymentMethodId;
  return {
    ...f,
    payee: supplierId,
    ...(last && { expenseType: last.expenseType, imputation: String(last.imputation) }),
    ...(method && { paymentMethodId: method }),
  };
}

/** The form starts from an existing expense (edit), one to copy, or blank. */
function initialState(base: Expense | undefined, isCopy: boolean): FormState {
  const today = toIsoDate(new Date());
  const date = isCopy || !base ? today : base.date;
  return {
    date,
    number: isCopy ? "" : (base?.number ?? ""),
    concept: base?.concept ?? "",
    amount: base ? formatEurosInput(base.amount) : "",
    expenseType: base?.expenseType ?? DEFAULT_EXPENSE_TYPE,
    imputation: String(base?.imputation ?? 100),
    payee: base?.supplierId ?? (base?.otherPayee ? OTHER_PAYEE : NO_PAYEE),
    otherName: base?.otherPayee?.name ?? "",
    otherTaxId: base?.otherPayee?.taxId ?? "",
    // Most expenses are paid on the spot
    paid: isCopy || !base ? true : base.payment !== null,
    paidOn: (!isCopy && base?.payment?.date) || date,
    paymentMethodId: base?.payment?.paymentMethodId ?? defaultPaymentMethodId(),
    rental: base?.rental ?? false,
    rentalLocation: base?.rentalLocation ?? "spain",
    cadastralRef: base?.cadastralRef ?? "",
    privateNotes: isCopy ? "" : (base?.privateNotes ?? ""),
    tags: base?.tags ?? [],
    attachments: isCopy ? [] : (base?.attachments ?? []),
  };
}

export function ExpenseFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const existing = id ? expensesStore.get(id) : undefined;

  if (id && !existing) {
    return (
      <Page>
        <PageHeader title={t("purchases.expenseForm.expenseFormPage.title")} />
        <p className="m-0 text-muted-foreground">{t("purchases.expenseForm.expenseFormPage.expense")}</p>
        <Link to={EXPENSES_PATH} className={cn(buttonVariants({ variant: "secondary" }), "self-start")}>
          {t("purchases.expenseForm.expenseFormPage.backExpenses")}
        </Link>
      </Page>
    );
  }

  const source = !existing ? expensesStore.get(params.get("desde") ?? "") : undefined;
  const justSaved = !existing ? expensesStore.get(params.get("registrado") ?? "") : undefined;
  return (
    <SectionsAtAGlance when={Boolean(existing)}>
      <ExpenseForm
        // A new ?desde= or ?registrado= starts over
        key={existing?.id ?? params.toString()}
        existing={existing}
        source={source}
        justSaved={justSaved}
        presetSupplierId={!existing && !source ? params.get("proveedor") : null}
        handoffId={!existing ? params.get("leer") : null}
      />
    </SectionsAtAGlance>
  );
}

/** The fields a reading can mark, in the form's order, by their `data-field`. */
const FLAG_LABELS = {
  get date() {
    return t("common.date");
  },
  get concept() {
    return t("common.concept");
  },
  get amount() {
    return t("common.amount");
  },
  get payee() {
    return t("purchases.expenseForm.flagLabels.paid");
  },
  get number() {
    return t("purchases.expenseForm.flagLabels.number");
  },
} as const;

export function ExpenseForm({
  existing,
  source,
  justSaved,
  presetSupplierId,
  handoffId,
  review,
}: {
  existing?: Expense;
  source?: Expense;
  /** From "Nuevo gasto" on a supplier's sheet. */
  presetSupplierId: string | null;
  /** The expense registered right before, with "Registrar y añadir otro". */
  justSaved?: Expense;
  /** A file handed over to be read, from the list or the received invoice form. */
  handoffId: string | null;
  /** From another app's spreadsheet: saving settles the expense, which is imported later. */
  review?: FormReview<Expense>;
}) {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => {
    const initial = initialState(existing ?? source ?? review?.document, !existing && !review);
    return presetSupplierId && contactsStore.get("supplier", presetSupplierId)
      ? prefillFromPayee(initial, presetSupplierId)
      : initial;
  });
  // Files picked here are only stored if the form is saved
  useDiscardOnLeave(form.attachments);
  const suppliers = useContacts("supplier");
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const [creatingMethod, setCreatingMethod] = useState(false);
  const { t } = useTranslation();
  const formErrors = useFormErrors<ErrorKey>(
    {
      date: t("formErrors.fields.date"),
      concept: t("formErrors.fields.concept"),
      amount: t("formErrors.fields.amount"),
      imputation: t("formErrors.fields.imputation"),
      otherName: t("formErrors.fields.otherName"),
      number: t("formErrors.fields.number"),
      paidOn: t("formErrors.fields.paidOn"),
      paymentMethodId: t("formErrors.fields.paymentMethod"),
    },
    { fromStart: Boolean(review) },
  );
  const lockedQuarterOf = useLockedQuarter();
  const locked = existing ? lockedQuarterOf(existing.date) : null;
  // Whether the payment date follows the expense date, until it is changed by hand
  const [paidOnFollows, setPaidOnFollows] = useState(form.paidOn === form.date);
  // Prefill from the payee's last expense only on a blank form, until the user picks a type
  const [prefill, setPrefill] = useState(!existing && !source && !review);

  // Fields a reading with AI flagged, until they are changed
  const [flags, setFlags] = useState<
    Partial<Record<ExpenseFlag | "number" | "concept" | "imputation" | "expenseType", string>>
  >(() => reviewFlags(review));
  // The expense type the model proposed, when the supplier had no expense to go by
  const [readType, setReadType] = useState<ExpenseType | null>(null);
  const clearFlag = (key: string) => setFlags((f) => (key in f ? { ...f, [key]: undefined } : f));
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    clearFlag(key);
    if (key === "otherTaxId" || key === "otherName") clearFlag("payee");
  };

  const amount = parseEuros(form.amount);
  const imputation = parseImputation(form.imputation);
  const deductible = amount !== null && imputation !== null ? deductibleExpense(amount, imputation) : null;
  const title =
    existing || review ? t("purchases.expenseForm.title.editExpense") : t("purchases.expenseForm.title.newExpense");

  const changeDate = (date: string) => {
    setForm((f) => ({ ...f, date, paidOn: paidOnFollows ? date : f.paidOn }));
    clearFlag("date");
  };

  const changePayee = (payee: string) => {
    setForm((f) =>
      !prefill || payee === NO_PAYEE || payee === OTHER_PAYEE ? { ...f, payee } : prefillFromPayee(f, payee),
    );
    clearFlag("payee");
  };

  const applyPreset = (preset: Preset) => {
    setForm((f) => ({
      ...f,
      expenseType: preset.expenseType,
      concept: preset.concept(f.date),
      amount: preset.amount ? formatEurosInput(preset.amount()) : f.amount,
      ...(preset.payee && { payee: OTHER_PAYEE, otherName: preset.payee.name, otherTaxId: preset.payee.taxId }),
    }));
    setPrefill(false);
    clearFlag("amount");
  };

  /** Fills the form with what was read: a saved supplier by its tax ID, or the payee as read. */
  const applyReading = ({ draft, supplierId, issues }: PurchaseExtraction, attachment: Attachment) => {
    const total = draftTotal(draft);
    const proposedType =
      prefill && !(supplierId && expensesStore.all().some((e) => e.supplierId === supplierId))
        ? draft.expenseType
        : null;
    setForm((f) => {
      const base = supplierId
        ? prefill
          ? prefillFromPayee(f, supplierId)
          : { ...f, payee: supplierId }
        : draft.supplier.name.trim()
          ? { ...f, payee: OTHER_PAYEE, otherName: draft.supplier.name, otherTaxId: draft.supplier.taxId }
          : f;
      const date = draft.issuedOn ?? base.date;
      return {
        ...base,
        date,
        paidOn: paidOnFollows ? date : base.paidOn,
        number: draft.number.trim() || base.number,
        concept: draft.concept.trim() || base.concept,
        amount: total !== null ? formatEurosInput(total) : base.amount,
        expenseType: proposedType ?? base.expenseType,
      };
    });
    formErrors.reset();
    // Sent from the import page to fix something: that field is marked too
    setFlags({
      ...expenseFlags(issues, draft, Boolean(supplierId)),
      ...problemWarnings(t, handedOff(attachment.id)?.problem, "expense"),
    });
    setReadType(proposedType);
  };
  const reading = useReading(applyReading);
  const sendToForm = useSendToForm();
  // Opened from the import page to review a reading: saving goes back there
  const [searchParams] = useSearchParams();
  const batch = handoffId ? batchOf(searchParams.get("lote")) : null;
  useHandoff(handoffId, (a) => setForm((f) => ({ ...f, attachments: [...f.attachments, a] })), reading);
  // A new expense reads the first PDF or photo attached to it
  const autoRead = reading.available && !existing && !source && reading.state.status === "idle";
  const changeAttachments = (attachments: Attachment[]) => {
    const added = attachments.find((a) => isReadable(a.name) && !form.attachments.some((x) => x.id === a.id));
    set("attachments", attachments);
    if (autoRead && added) void reading.read(added);
  };
  const readDone = reading.state.status === "done" ? reading.state : null;
  const suggestInvoice = readDone && betterForm(readDone.extraction.draft, "expense") === "invoice";
  const readCurrency = readDone?.extraction.draft.currency.toUpperCase();
  // The marked fields, in the form's order, for the reading's notice to lead to; the payee's mark sits on the
  // NIF when it was typed in
  const flagged = (Object.keys(FLAG_LABELS) as (keyof typeof FLAG_LABELS)[])
    .filter((key) => flags[key])
    .map((key) => ({
      field: key === "payee" && form.payee === OTHER_PAYEE ? "otherTaxId" : key,
      label: key === "payee" && form.payee === OTHER_PAYEE ? t("common.taxId") : FLAG_LABELS[key],
    }));

  function toExpense(): Expense {
    const other = form.payee === OTHER_PAYEE;
    const supplierId = form.payee === NO_PAYEE || other ? null : form.payee;
    return {
      id: existing?.id ?? review?.document.id ?? newId(),
      date: form.date,
      number: form.number.trim(),
      concept: form.concept.trim(),
      amount: amount ?? cents(0),
      expenseType: form.expenseType,
      imputation: imputation ?? 0,
      supplierId,
      otherPayee: other ? { name: form.otherName.trim(), taxId: form.otherTaxId.trim().toUpperCase() } : undefined,
      payment: form.paid ? { date: form.paidOn, paymentMethodId: form.paymentMethodId } : null,
      rental: form.rental,
      rentalLocation: form.rental ? form.rentalLocation : undefined,
      cadastralRef: form.rental ? form.cadastralRef.trim() || undefined : undefined,
      privateNotes: form.privateNotes.trim(),
      tags: form.tags.length ? form.tags : undefined,
      attachments: form.attachments.length ? form.attachments : undefined,
    };
  }

  function validate(doc: Expense): Errors {
    const next: Errors = {};
    if (!form.date) next.date = t("purchases.expenseForm.validate.dateExpense");
    else if (!isSupportedDate(form.date)) next.date = t("purchases.expenseForm.validate.date");
    else if (lockedQuarterOf(form.date)) next.date = lockedMessage(lockedQuarterOf(form.date)!);
    if (!form.concept.trim()) next.concept = t("purchases.expenseForm.validate.expense");
    next.amount = amountError(form.amount);
    if (imputation === null) next.imputation = t("purchases.expenseForm.validate.number");
    if (form.payee === OTHER_PAYEE && !form.otherName.trim()) next.otherName = t("purchases.expenseForm.validate.paid");
    if (form.paid && !form.paidOn) next.paidOn = t("purchases.expenseForm.validate.message");
    else if (form.paid && !isSupportedDate(form.paidOn)) next.paidOn = t("purchases.expenseForm.validate.date");
    if (form.paid && !form.paymentMethodId) next.paymentMethodId = t("purchases.expenseForm.validate.method");
    if (
      !next.date &&
      !next.concept &&
      !next.amount &&
      isDuplicateExpense(expenseIdentity(doc), [...expensesStore.all(), ...(review?.others ?? [])].map(expenseIdentity))
    ) {
      if (doc.number) next.number = t("purchases.expenseForm.validate.expense2");
      else next.amount = t("purchases.expenseForm.validate.expense3");
    }
    return next;
  }

  function save(after: AfterSave = "list") {
    const doc = toExpense();
    if (!formErrors.passes(validate(doc))) return;

    if (review) {
      review.onSave(doc);
      return;
    }
    if (existing) expensesStore.update(existing.id, doc);
    // Back in the batch, its row waits for the server before leaving it
    else if (batch) void trackSave(doc.attachments, expensesStore.add(doc));
    else expensesStore.add(doc);

    if (after === "edit") navigate(`${EXPENSES_PATH}/${doc.id}`);
    else if (after === "another") {
      navigate(`${NEW_EXPENSE_PATH}?registrado=${doc.id}`);
      scrollPageTo(0);
    } else if (batch) navigate(BULK_PATHS[batch]);
    else navigate(`${EXPENSES_PATH}?periodo=${periodKeyOf(doc.date)}`);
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
              {t("purchases.expenseForm.actions.recordExpense")}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("purchases.expenseForm.actions.methodsRecord")}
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
                  {t("purchases.expenseForm.actions.record")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => save("another")}>
                  <FilePlus2 aria-hidden="true" />
                  {t("purchases.expenseForm.actions.recordAdd")}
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

  const payeeGroups = [
    {
      options: [
        { value: NO_PAYEE, label: t("purchases.expenseForm.payeeGroups.noPayeeLabel") },
        { value: OTHER_PAYEE, label: t("purchases.expenseForm.payeeGroups.otherPayeeLabel") },
      ],
    },
    {
      label: t("navigation.labels.suppliers"),
      options: [...suppliers]
        .sort((a, b) => a.name.localeCompare(b.name, "es"))
        .map((s) => ({ value: s.id, label: `${s.name} · ${s.taxId}` })),
    },
  ];

  // After a failed save, the save's own check keeps the errors it found up to date
  const errors = formErrors.current(() => validate(toExpense()));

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
              <BackLink to={EXPENSES_PATH} label={t("purchases.expenseForm.backExpenses")} />
            )
          }
          title={title}
          actions={!locked && actions("hidden lg:flex")}
        />

        {locked && <LockedNotice period={locked} noun={t("purchases.expenseForm.thisExpense")} />}

        {justSaved && !source && (
          <Notice role="status" tone="success">
            {t("purchases.expenseForm.expenseAdd", { concept: justSaved.concept, eUR: formatEUR(justSaved.amount) })}
          </Notice>
        )}

        {source && !existing && (
          <Notice tone="info">
            {t("purchases.expenseForm.expenseDate", {
              concept: source.concept,
              value: payeeOf(source) ? ` de ${payeeOf(source)!.name}` : "",
            })}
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
              prompt={t("purchases.expenseForm.dropReceipt")}
              pickLabel={t("purchases.expenseForm.attachReceipt")}
              readLabel={autoRead ? t("purchases.expenseForm.readWithAi") : undefined}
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
                  <p className="m-0">{t("purchases.expenseForm.amount", { readCurrency })}</p>
                )}
                {suggestInvoice && (
                  <p className="m-0">
                    {t("purchases.expenseForm.invoiceVat")}
                    <Button
                      variant="link"
                      onClick={() => sendToForm(NEW_PURCHASE_PATH, readDone.attachment, readDone.extraction)}
                    >
                      {t("purchases.expenseForm.invoiceReceived")}
                    </Button>
                  </p>
                )}
              </div>
            )}
          </ReadingNotice>

          <Section title={t("purchases.expenseForm.detailsExpense")} index={1}>
            {!existing && !source && !review && (
              <div
                role="group"
                aria-label={t("purchases.expenseForm.expenses")}
                className="flex flex-wrap items-center gap-1.5"
              >
                <span className="mr-1 text-sm text-muted-foreground">{t("purchases.expenseForm.expenses2")}</span>
                {PRESETS.map((preset) => (
                  <Button key={preset.label} variant="chip" onClick={() => applyPreset(preset)}>
                    {preset.label}
                  </Button>
                ))}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 @5xl:grid-cols-3">
              <Field
                label={t("common.date")}
                required
                name="date"
                error={errors.date}
                warning={flags.date}
                help={t("purchases.expenseForm.quarterHelp")}
              >
                {(p) => <Input {...p} type="date" value={form.date} onChange={(e) => changeDate(e.target.value)} />}
              </Field>

              <Field
                label={t("common.concept")}
                name="concept"
                required
                error={errors.concept}
                warning={flags.concept}
                className="@5xl:col-span-2"
              >
                {(p) => (
                  <Input
                    {...p}
                    value={form.concept}
                    placeholder={t("purchases.expenseForm.sampleContributionPlaceholder")}
                    onChange={(e) => set("concept", e.target.value)}
                  />
                )}
              </Field>

              <Field
                label={t("common.amount")}
                required
                name="amount"
                error={errors.amount}
                warning={flags.amount}
                help={t("purchases.expenseForm.paidTaxesWithoutHelp")}
              >
                {(p) => (
                  <span className="relative flex w-40 items-center">
                    <Input
                      {...p}
                      inputMode="decimal"
                      value={form.amount}
                      onChange={(e) => set("amount", e.target.value)}
                      className="pr-7 text-right amount"
                    />
                    <span
                      className="pointer-events-none absolute right-3 text-sm text-muted-foreground"
                      aria-hidden="true"
                    >
                      €
                    </span>
                  </span>
                )}
              </Field>

              <Field
                label={t("purchases.expenseForm.typeExpense")}
                name="expenseType"
                warning={flags.expenseType}
                help={t("purchases.expenseForm.accountPlanHelp")}
                hint={
                  prefill && expensesStore.all().some((e) => e.supplierId === form.payee)
                    ? t("purchases.expenseForm.expenseSupplierHint")
                    : prefill && readType === form.expenseType
                      ? t("purchases.expenseForm.readDocumentHint")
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
                    groups={[{ label: t("purchases.expenseForm.group6"), options: [] }, ...EXPENSE_TYPE_GROUPS]}
                  />
                )}
              </Field>

              <Field
                label={t("purchases.expenseForm.label")}
                name="imputation"
                error={errors.imputation}
                warning={flags.imputation}
                help={t("purchases.expenseForm.expenseDeductibleHelp")}
              >
                {(p) => <PercentInput {...p} value={form.imputation} onChange={(v) => set("imputation", v)} />}
              </Field>
            </div>
          </Section>

          <Section title={t("navigation.labels.supplier")} index={2}>
            <div className="grid gap-4 sm:grid-cols-2 @5xl:grid-cols-3">
              <Field
                label={t("purchases.expenseForm.paid")}
                name="payee"
                warning={form.payee === OTHER_PAYEE ? undefined : flags.payee}
                action={
                  <Button variant="link" onClick={() => setCreatingSupplier(true)}>
                    {t("purchases.newSupplier")}
                  </Button>
                }
              >
                {(p) => <GroupedSelect {...p} value={form.payee} onChange={changePayee} groups={payeeGroups} />}
              </Field>
              {form.payee === OTHER_PAYEE && (
                <>
                  <Field
                    label={t("purchases.expenseForm.nameLegal")}
                    name="otherName"
                    required
                    error={errors.otherName}
                  >
                    {(p) => (
                      <Input
                        {...p}
                        value={form.otherName}
                        placeholder={t("purchases.expenseForm.placeholder")}
                        onChange={(e) => set("otherName", e.target.value)}
                      />
                    )}
                  </Field>
                  <Field
                    label={t("common.taxId")}
                    name="otherTaxId"
                    hint={t("purchases.expenseForm.receiptHint")}
                    warning={flags.payee}
                  >
                    {(p) => (
                      <Input
                        {...p}
                        value={form.otherTaxId}
                        onChange={(e) => set("otherTaxId", e.target.value)}
                        className="tabular-nums"
                      />
                    )}
                  </Field>
                </>
              )}
              <Field
                label={t("purchases.expenseForm.number")}
                name="number"
                error={errors.number}
                warning={flags.number}
                help={t("purchases.expenseForm.numberReceiptReceiptHelp")}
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
            </div>
            <p className="m-0 text-sm text-muted-foreground">
              <Trans
                t={t}
                i18nKey="purchases.expenseForm.supplierInvoice"
                components={{ action: <Link to={NEW_PURCHASE_PATH} className={buttonVariants({ variant: "link" })} /> }}
              />
            </p>
          </Section>

          <DeductibleStrip amount={deductible} imputation={imputation} />

          <Section title={t("purchases.expenseForm.payment")} index={4}>
            <CheckField
              label={t("purchases.expenseForm.paid2")}
              hint={form.paid ? undefined : t("purchases.expenseForm.pendingPaymentHint")}
              checked={form.paid}
              onChange={(v) => set("paid", v)}
            />
            {form.paid && (
              <>
                <div className="grid gap-4 pl-7.5 sm:grid-cols-[10rem_minmax(0,16rem)]">
                  <Field label={t("purchases.expenseForm.datePayment")} name="paidOn" required error={errors.paidOn}>
                    {(p) => (
                      <Input
                        {...p}
                        type="date"
                        value={form.paidOn}
                        onChange={(e) => {
                          setPaidOnFollows(e.target.value === form.date);
                          set("paidOn", e.target.value);
                        }}
                      />
                    )}
                  </Field>
                  <Field
                    label={t("purchases.expenseForm.methodPayment")}
                    required
                    name="paymentMethodId"
                    error={errors.paymentMethodId}
                    action={
                      <Button variant="link" onClick={() => setCreatingMethod(true)}>
                        {t("common.newPaymentMethod")}
                      </Button>
                    }
                  >
                    {(p) => (
                      <GroupedSelect
                        {...p}
                        value={form.paymentMethodId}
                        onChange={(v) => set("paymentMethodId", v)}
                        groups={[{ options: paymentMethodOptions(form.paymentMethodId) }]}
                        placeholder={t("purchases.expenseForm.methodPlaceholder")}
                        empty={t("purchases.expenseForm.payment2")}
                      />
                    )}
                  </Field>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-7.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="secondary" aria-disabled className="cursor-not-allowed opacity-50">
                        <Landmark strokeWidth={1.8} aria-hidden="true" />
                        {t("purchases.expenseForm.movement")}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-64">{t("purchases.expenseForm.accounts")}</TooltipContent>
                  </Tooltip>
                </div>
              </>
            )}
          </Section>

          <Section title={t("purchases.expenseForm.notes")} index={5}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("purchases.expenseForm.notes2")} help={t("purchases.expenseForm.help")}>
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

          <Section title={t("purchases.expenseForm.titleText")} index={6} defaultOpen={form.rental}>
            <CheckField
              label={t("purchases.expenseForm.operation")}
              help={t("purchases.expenseForm.help2")}
              checked={form.rental}
              onChange={(v) => set("rental", v)}
            />
            {form.rental && (
              <div className="grid gap-4 pl-7.5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Field label={t("purchases.expenseForm.label2")}>
                  {(p) => (
                    <GroupedSelect
                      {...p}
                      value={form.rentalLocation}
                      onChange={(v) => set("rentalLocation", v as RentalLocation)}
                      groups={[{ options: RENTAL_LOCATIONS }]}
                    />
                  )}
                </Field>
                <Field label={t("purchases.expenseForm.reference")}>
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
          </Section>
        </fieldset>

        {/* Mobile: actions at the end of the form */}
        {!locked && actions("lg:hidden")}
        {review ? (
          <ReviewNotice review={review} date={form.date} flags={flags} errors={errors} formErrors={formErrors} />
        ) : (
          formErrors.render(errors)
        )}
        <NewContactDialog
          role="supplier"
          open={creatingSupplier}
          onOpenChange={setCreatingSupplier}
          onCreated={(c) => {
            setForm((f) => prefillFromPayee(f, c.id));
          }}
        />
        {creatingMethod && (
          <MethodDialog
            open
            onOpenChange={setCreatingMethod}
            method={null}
            onCreated={(id) => set("paymentMethodId", id)}
          />
        )}
      </form>
    </TooltipProvider>
  );
}

function amountError(text: string): string | undefined {
  const amount = parseEuros(text);
  if (amount === null) return t("purchases.expenseForm.amountError.amountPaid");
  if (amount <= 0) return t("purchases.expenseForm.amountError.amount");
  return undefined;
}

/** What the expense lowers in the income tax, after imputation. No VAT: there is no invoice. */
function DeductibleStrip({ amount, imputation }: { amount: Cents | null; imputation: number | null }) {
  const { t } = useTranslation();
  return (
    <div
      className="flex animate-rise-in flex-wrap items-center gap-x-6 gap-y-1 rounded-xl bg-muted px-4 py-3 text-sm"
      style={{ "--i": 3 } as CSSProperties}
    >
      <span className="font-semibold">{t("purchases.expenseForm.deductibleStrip.deductible")}</span>
      {amount === null ? (
        <span className="text-muted-foreground">{t("purchases.expenseForm.deductibleStrip.amount")}</span>
      ) : (
        <>
          <span>
            <span className="text-muted-foreground">
              {t("purchases.expenseForm.deductibleStrip.expense", { imputation })}
            </span>
            <AnimatedAmount value={amount} className="amount font-semibold" />
          </span>
          <span className="text-muted-foreground">
            {t("purchases.expenseForm.deductibleStrip.vatDeductibleWithoutInvoice")}
          </span>
        </>
      )}
    </div>
  );
}
