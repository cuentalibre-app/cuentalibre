import { useTranslation } from "react-i18next";
import type { Cents } from "@cuentalibre/core";
import type { Contact } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { ErrorSummary } from "@cuentalibre/ui/components/error-summary";
import { cn } from "@cuentalibre/ui/lib/cn";
import type { useFormErrors } from "@/components/form-error-summary";
import { BackLink } from "@/components/page";
import { closingStore, useLockedQuarter } from "@/features/closing/closing-store";
import type { ContactDraft } from "@/features/contacts/contact-draft";
import type { LineCell } from "@/features/sales/document-editor";
import { useDateLabels } from "@/i18n/dates";
import { IMPORT_PATH } from "./transfer-model";

/* A document of another app's spreadsheet, reviewed in the form that would create it. */

export interface FormReview<D> {
  /** As read from the file, with what couldn't be read left blank or at its default. */
  document: D;
  /** Its contact, which may not be saved yet. */
  contact?: Contact;
  /** What the file says of a contact that can't be saved without a valid tax ID. */
  newContact?: Partial<ContactDraft>;
  /** What is in doubt, by the form's `data-field`, and the field's name for the notice. */
  doubts: { field: string; label: string; message: string }[];
  /** The cells in doubt of each concept, in the document's order. */
  lineDoubts: LineCell[][];
  /** The concepts hold something that couldn't be read: saving waits until they are changed or confirmed. */
  asksLines: boolean;
  /** What the file says the invoice adds up to. */
  statedTotal: Cents | null;
  /** The file's other documents, which can't be the same as this one. */
  others: D[];
  /** How many others are left to review. */
  remaining: number;
  onSave(document: D, contact?: Contact): void;
}

/** The doubts as the forms keep their marks: one message per field, until it changes. */
export const reviewFlags = (review: FormReview<unknown> | undefined): Record<string, string | undefined> => {
  const flags: Record<string, string> = {};
  for (const { field, message } of review?.doubts ?? [])
    flags[field] = flags[field] ? `${flags[field]} ${message}` : message;
  return flags;
};

/** Whether a concept's doubt is in a cell that only the advanced editing shows. */
export const doubtsAdvanced = (review: FormReview<unknown> | undefined) =>
  Boolean(review?.lineDoubts.flat().some((c) => c === "surchargeRate" || c === "serviceFrom" || c === "serviceTo"));

/** The saved contacts and the document's own, so the form can show it before it is created. */
export const withReviewed = (contacts: Contact[], contact: Contact | undefined) =>
  contact && !contacts.some((c) => c.id === contact.id) ? [...contacts, contact] : contacts;

export function ReviewBackLink() {
  const { t } = useTranslation();
  return <BackLink to={IMPORT_PATH} label={t("importReview.form.back")} />;
}

/** What to check in the document, in the notice of a failed save, which takes its place when saving fails. */
export function ReviewNotice<K extends string>({
  review,
  date,
  flags,
  errors,
  formErrors: { summary, items, dismiss },
}: {
  review: FormReview<unknown>;
  /** The form's date, for its quarter. */
  date: string;
  /** The form's marks: the doubts of the fields not changed yet, and what is wrong with them now. */
  flags: Record<string, string | undefined>;
  errors: Partial<Record<K, string | undefined>>;
  formErrors: ReturnType<typeof useFormErrors<K>>;
}) {
  const { t } = useTranslation();
  const { periodLabel } = useDateLabels();
  const locked = useLockedQuarter()(date);
  if (!summary) return null;
  const failed = summary === "failed";
  const doubts = failed ? [] : review.doubts.filter(({ field }) => flags[field]);
  // By field: one may hold several doubts, or a doubt and an error
  const open = new Map([...doubts, ...items(errors)].map(({ field, label }) => [field, { field, label }]));
  return (
    <ErrorSummary
      items={[...open.values()]}
      title={t(failed ? "formErrors.title" : "importReview.form.title")}
      lead={t("formErrors.lead")}
      dismissLabel={t("formErrors.dismiss")}
      onDismiss={dismiss}
    >
      {locked && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-1 self-start"
          onClick={() => void closingStore.reopen(locked)}
        >
          {t("importReview.form.reopen", { quarter: periodLabel(locked) })}
        </Button>
      )}
    </ErrorSummary>
  );
}

export function ReviewActions({ remaining, className }: { remaining: number; className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn("flex gap-2.5", className)}>
      <Button type="submit" className="flex-1 lg:flex-none">
        {t(remaining > 0 ? "importReview.form.saveNext" : "importReview.form.save")}
      </Button>
    </div>
  );
}

/** What couldn't be read in the concepts, with a way to say that they are right as they are. */
export function LinesDoubt({ message, onConfirm }: { message: string; onConfirm?: () => void }) {
  const { t } = useTranslation();
  return (
    <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-destructive">
      {message}
      {onConfirm && (
        <Button type="button" variant="link" onClick={onConfirm}>
          {t("importReview.form.confirm")}
        </Button>
      )}
    </p>
  );
}
