import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorSummary } from "@cuentalibre/ui/components/error-summary";

/**
 * The summary a failed save shows of what's left to fix. `labels` names each error key, in the form's order;
 * each key must match the `data-field` (or `Field`'s `name`) around its field. Call `show()` when a save fails.
 */
export function useErrorSummary<K extends string>(
  errors: Partial<Record<K, string | undefined>>,
  labels: Record<K, string>,
) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const items = shown
    ? (Object.keys(labels) as K[]).filter((key) => errors[key]).map((key) => ({ field: key, label: labels[key] }))
    : [];
  return {
    show: () => setShown(true),
    render: ({ floating = true }: { floating?: boolean } = {}) => (
      <ErrorSummary
        items={items}
        title={t("formErrors.title")}
        lead={t("formErrors.lead")}
        dismissLabel={t("formErrors.dismiss")}
        onDismiss={() => setShown(false)}
        floating={floating}
      />
    ),
  };
}
