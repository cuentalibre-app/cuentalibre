import { useTranslation } from "react-i18next";
import { useState } from "react";
import { toIsoDate, type Cents } from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { Input, Textarea } from "@cuentalibre/ui/components/input";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { defaultPaymentMethodId, paymentMethodOptions } from "@/features/settings/settings-model";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import { parseEuros } from "@/lib/format";
import { treasuryStore } from "./treasury-store";

/* Building blocks shared by the treasury pages. */

/** Green for money in, plain for money out, with an explicit sign. */
export function SignedAmount({ value, className }: { value: Cents; className?: string }) {
  return (
    <span className={cn("amount whitespace-nowrap", value > 0 && "text-success", className)}>
      {value > 0 ? "+" : ""}
      {formatEUR(value)}
    </span>
  );
}

/* ─────────────────────────────── Manual payment ─────────────────────────────── */

export function ManualPaymentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [methodId, setMethodId] = useState(defaultPaymentMethodId());
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const value = parseEuros(amount);
  const errors = {
    amount: value === null || value === 0 ? t("treasury.treasuryParts.errors.enterAmount") : undefined,
    date: date ? undefined : t("treasury.treasuryParts.errors.date"),
    method: methodId ? undefined : t("treasury.treasuryParts.errors.method"),
    description: description.trim() ? undefined : t("treasury.treasuryParts.errors.collectionPayment"),
  };
  const show = (key: keyof typeof errors) => (submitted ? errors[key] : undefined);

  const save = () => {
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    void treasuryStore.addManualPayment({
      amount: value!,
      date,
      paymentMethodId: methodId,
      description: description.trim(),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{t("treasury.treasuryParts.manualPaymentDialog.newCollectionPaymentManual")}</DialogTitle>
        <DialogDescription>{t("treasury.treasuryParts.manualPaymentDialog.without")}</DialogDescription>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {/* Side by side on phones too, so the sheet fits without scrolling */}
          <div className="grid grid-cols-2 gap-4">
            <Field label={t("treasury.treasuryParts.manualPaymentDialog.quantity")} required error={show("amount")}>
              {(p) => (
                <Input
                  {...p}
                  inputMode="decimal"
                  placeholder="-1.500,00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="text-right amount"
                />
              )}
            </Field>
            <Field label={t("common.date")} required error={show("date")}>
              {(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
          </div>
          <Field
            label={t("treasury.treasuryParts.manualPaymentDialog.methodCollectionPayment")}
            required
            error={show("method")}
          >
            {(p) => (
              <GroupedSelect
                {...p}
                value={methodId}
                onChange={setMethodId}
                groups={[{ options: paymentMethodOptions(methodId) }]}
              />
            )}
          </Field>
          <Field label={t("common.description")} required error={show("description")}>
            {(p) => <Textarea {...p} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{t("common.cancel")}</Button>
            </DialogClose>
            <Button type="submit">{t("common.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
