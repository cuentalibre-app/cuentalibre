import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import {
  formatSeriesNumber,
  newId,
  sameSeriesFormat,
  seriesMaskProblem,
  type SeriesMaskProblem,
} from "@cuentalibre/core";
import type { InvoiceSeries, InvoiceSeriesDefinition } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { Input } from "@cuentalibre/ui/components/input";
import { Field, GroupedSelect } from "./form-fields";
import { invoiceSettingsStore } from "./invoice-settings";
import { invoiceSeriesList, seriesUsage } from "./sales-model";
import { salesStore } from "./sales-store";

export const SERIES_TYPES: { value: InvoiceSeries; label: string }[] = [
  {
    value: "normal",
    get label() {
      return t("sales.seriesDialog.seriesTypes.normalLabel");
    },
  },
  {
    value: "rectifying",
    get label() {
      return t("sales.seriesDialog.seriesTypes.rectifyingLabel");
    },
  },
];

const MASK_PROBLEMS: Record<SeriesMaskProblem, string> = {
  get year() {
    return t("sales.seriesDialog.maskProblems.year");
  },
  get counter() {
    return t("sales.seriesDialog.maskProblems.counter");
  },
  get characters() {
    return t("sales.seriesDialog.maskProblems.without");
  },
};

/**
 * Creates an invoice series, or edits one: its type is fixed once created, and
 * its mask once it numbers an invoice or a draft. A form opening it selects the
 * new series.
 */
export function SeriesDialog({
  open,
  onOpenChange,
  series = null,
  type: presetType = "normal",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  series?: InvoiceSeriesDefinition | null;
  type?: InvoiceSeries;
  onCreated?: (series: InvoiceSeriesDefinition) => void;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<InvoiceSeries>(series?.type ?? presetType);
  const [name, setName] = useState(series?.name ?? "");
  const [mask, setMask] = useState(series?.mask ?? "AAAA-B-####");
  const [submitted, setSubmitted] = useState(false);
  const uses = series ? seriesUsage(series, salesStore.all()) : 0;

  const trimmedMask = mask.trim();
  const problem = seriesMaskProblem(trimmedMask);
  const taken = invoiceSeriesList().find((s) => s.id !== series?.id && sameSeriesFormat(s.mask, trimmedMask));
  const nameError = name.trim() ? undefined : t("sales.seriesDialog.nameError.nameSeries");
  const maskError = problem
    ? MASK_PROBLEMS[problem]
    : taken
      ? t("sales.seriesDialog.maskError.format", { name: taken.name })
      : undefined;

  const save = () => {
    setSubmitted(true);
    if (nameError || maskError) return;
    const saved: InvoiceSeriesDefinition = {
      ...series,
      id: series?.id ?? newId(),
      type,
      name: name.trim(),
      mask: trimmedMask,
    };
    void invoiceSettingsStore.saveSeries(saved);
    if (!series) onCreated?.(saved);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>
          {series ? t("sales.seriesDialog.editSeriesInvoices") : t("sales.seriesDialog.newSeriesInvoices")}
        </DialogTitle>
        <DialogDescription>{t("sales.seriesDialog.seriesInvoices")}</DialogDescription>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            // The dialog is portalled, but React still bubbles submit to a form around it
            e.preventDefault();
            e.stopPropagation();
            save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t("sales.seriesDialog.type")}
              required
              hint={series ? t("sales.seriesDialog.typeHint") : undefined}
            >
              {(p) => (
                <GroupedSelect
                  {...p}
                  value={type}
                  onChange={(v) => setType(v as InvoiceSeries)}
                  groups={[{ options: SERIES_TYPES }]}
                  disabled={series !== null}
                />
              )}
            </Field>
            <Field label={t("common.name")} required error={submitted ? nameError : undefined}>
              {(p) => (
                <Input
                  {...p}
                  autoFocus
                  value={name}
                  placeholder={t("sales.seriesDialog.invoicesSeriesPlaceholder")}
                  onChange={(e) => setName(e.target.value)}
                />
              )}
            </Field>
          </div>
          <Field
            label={t("sales.seriesDialog.label")}
            required
            error={maskError}
            hint={
              uses > 0
                ? t("sales.seriesDialog.hint", { count: uses })
                : t("sales.seriesDialog.sampleHint", {
                    seriesNumber: formatSeriesNumber(trimmedMask, new Date().getFullYear(), 1),
                  })
            }
            help={t("sales.seriesDialog.help")}
          >
            {(p) => (
              <Input
                {...p}
                value={mask}
                spellCheck={false}
                readOnly={uses > 0}
                onChange={(e) => setMask(e.target.value)}
                className="tabular-nums"
              />
            )}
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{t("common.cancel")}</Button>
            </DialogClose>
            <Button type="submit">{series ? t("common.save") : t("sales.seriesDialog.createSeries")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
