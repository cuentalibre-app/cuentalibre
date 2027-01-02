import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorSummary, revealFirstInvalid } from "@cuentalibre/ui/components/error-summary";

type FormErrors<K extends string> = Partial<Record<K, string | undefined>>;

/**
 * The errors a failed save shows, and its summary of what's left to fix. The save flags the fields that failed;
 * from then on their errors follow the form, checked with the save's own rules, until they pass. A field the save
 * didn't flag shows no error while it's being filled in.
 *
 * `labels` names each field for the summary, in the form's order; each key must match the `data-field` (or `Field`'s
 * `name`) around its field. `within` narrows where the first error is looked for, such as to an open dialog.
 * With `fromStart`, a form that opens to be corrected shows every error at once, without waiting for a save.
 */
export function useFormErrors<K extends string>(labels: Record<K, string>, { within = "", fromStart = false } = {}) {
  const { t } = useTranslation();
  const [flagged, setFlagged] = useState<K[]>(() => (fromStart ? (Object.keys(labels) as K[]) : []));
  const [summary, setSummary] = useState(false);
  return {
    /** The flagged fields' errors as the form stands. `validate` is the save's check, run only once a save failed. */
    current(validate: () => FormErrors<K>): FormErrors<K> {
      if (flagged.length === 0) return {};
      const now = validate();
      return Object.fromEntries(flagged.filter((key) => now[key]).map((key) => [key, now[key]])) as FormErrors<K>;
    },
    /** Takes what a save's check found: when something failed, flags it, shows the summary and returns false. */
    passes(found: FormErrors<K>): boolean {
      const failed = (Object.keys(found) as K[]).filter((key) => found[key]);
      setFlagged(failed);
      setSummary(failed.length > 0);
      if (failed.length > 0) revealFirstInvalid(within);
      return failed.length === 0;
    },
    /** Forgets the errors, as when a reading with AI fills the form again. */
    reset() {
      setFlagged([]);
      setSummary(false);
    },
    render(errors: FormErrors<K>, { floating = true }: { floating?: boolean } = {}) {
      const items = summary
        ? (Object.keys(labels) as K[]).filter((key) => errors[key]).map((key) => ({ field: key, label: labels[key] }))
        : [];
      return (
        <ErrorSummary
          items={items}
          title={t("formErrors.title")}
          lead={t("formErrors.lead")}
          dismissLabel={t("formErrors.dismiss")}
          onDismiss={() => setSummary(false)}
          floating={floating}
        />
      );
    },
  };
}
