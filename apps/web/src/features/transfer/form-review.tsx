import { useTranslation } from "react-i18next";
import type { Cents } from "@cuentalibre/core";
import type { Contact } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { focusField } from "@cuentalibre/ui/components/error-summary";
import { cn } from "@cuentalibre/ui/lib/cn";
import { BackLink, Notice } from "@/components/page";
import { closingStore, useLockedQuarter } from "@/features/closing/closing-store";
import type { ContactDraft } from "@/features/contacts/contact-draft";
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
  /** What is in doubt, by the form's `data-field`. */
  doubts: { field: string; message: string }[];
  /** The concepts hold something that couldn't be read: saving waits until they are changed or confirmed. */
  asksLines: boolean;
  /** What the file says the invoice adds up to. */
  statedTotal: Cents | null;
  /** The file's other documents, which can't be the same as this one. */
  others: D[];
  /** Where it is in the file: «fila 12 de la hoja «Gastos»». */
  place: string;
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

/** The saved contacts and the document's own, so the form can show it before it is created. */
export const withReviewed = (contacts: Contact[], contact: Contact | undefined) =>
  contact && !contacts.some((c) => c.id === contact.id) ? [...contacts, contact] : contacts;

export function ReviewBackLink() {
  const { t } = useTranslation();
  return <BackLink to={IMPORT_PATH} label={t("importReview.form.back")} />;
}

/** What to check in the document, each doubt leading to its field, until nothing is left. */
export function ReviewNotice({
  review,
  date,
  flags,
  errors,
}: {
  review: FormReview<unknown>;
  /** The form's date, for its quarter. */
  date: string;
  /** The form's marks: the doubts of the fields not changed yet, and what is wrong with them now. */
  flags: Record<string, string | undefined>;
  errors: Record<string, string | undefined>;
}) {
  const { t } = useTranslation();
  const { periodLabel } = useDateLabels();
  const locked = useLockedQuarter()(date);
  const open = review.doubts
    .map(({ field, message }) => ({ field, message: flags[field] ? message : errors[field] }))
    .filter((d) => d.message);
  const settled = open.length === 0 && !locked;
  return (
    <Notice tone={settled ? "success" : "danger"} role="status">
      <div className="flex flex-col items-start gap-1.5">
        <p className="m-0 font-semibold">
          {t(settled ? "importReview.form.settled" : "importReview.form.title")}
          <span className="block font-normal text-muted-foreground">{review.place}</span>
        </p>
        {open.map(({ field, message }) => (
          <button
            key={`${field}-${message}`}
            type="button"
            onClick={() => focusField(field)}
            className="cursor-pointer border-0 bg-transparent p-0 text-left text-destructive underline decoration-destructive/40 underline-offset-2 hover:decoration-destructive"
          >
            {message}
          </button>
        ))}
        {locked && (
          <>
            <p className="m-0">{t("importReview.form.locked", { quarter: periodLabel(locked) })}</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void closingStore.reopen(locked)}>
              {t("importReview.form.reopen", { quarter: periodLabel(locked) })}
            </Button>
          </>
        )}
      </div>
    </Notice>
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
