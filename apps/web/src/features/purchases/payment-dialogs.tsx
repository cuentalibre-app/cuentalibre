import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Plus, Undo2 } from "lucide-react";
import { toIsoDate } from "@cuentalibre/core";
import type { Expense, PurchaseInvoice } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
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
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { Notice } from "@/components/page";
import { focusPanel } from "@/features/sales/detail-parts";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import { PaymentsDialog } from "@/features/sales/payments-dialog";
import { MethodDialog } from "@/features/settings/method-dialog";
import { defaultPaymentMethodId, paymentMethodName, paymentMethodOptions } from "@/features/settings/settings-model";
import { formatDate } from "@/lib/format";
import { EXPENSE_STATUS, expenseStatus } from "./expenses-model";
import { expensesStore, useExpenses } from "./expenses-store";
import { PURCHASE_STATUS, purchaseStatus, purchaseTotals } from "./purchases-model";
import { purchasesStore, usePurchaseInvoices } from "./purchases-store";

/** Payments of a received invoice. Changes apply at once. */
export function PurchasePaymentsDialog({
  doc,
  onOpenChange,
}: {
  doc: PurchaseInvoice;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const current = usePurchaseInvoices().find((d) => d.id === doc.id) ?? doc;
  const { total } = purchaseTotals(current);
  const status = PURCHASE_STATUS[purchaseStatus(current, new Date())];
  return (
    <PaymentsDialog
      side="payment"
      description={t("purchases.paymentDialogs.purchasePaymentsDialog.paymentsInvoiceTotal", {
        number: current.number,
        eUR: formatEUR(total),
      })}
      total={total}
      payments={current.payments}
      status={<Badge tone={status.tone}>{status.label}</Badge>}
      onChange={(payments) => purchasesStore.update(current.id, { payments })}
      onOpenChange={onOpenChange}
    />
  );
}

/** The payment of an expense: it is paid in one go, so only its date and method are asked. */
export function ExpensePaymentDialog({ doc, onOpenChange }: { doc: Expense; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const current = useExpenses().find((e) => e.id === doc.id) ?? doc;
  const status = EXPENSE_STATUS[expenseStatus(current)];
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [methodId, setMethodId] = useState(defaultPaymentMethodId());
  const [creatingMethod, setCreatingMethod] = useState(false);
  const { payment } = current;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" onOpenAutoFocus={payment ? focusPanel : undefined}>
        <DialogTitle>{t("purchases.paymentDialogs.expensePaymentDialog.payment")}</DialogTitle>
        <DialogDescription>
          {t("purchases.paymentDialogs.expensePaymentDialog.paymentExpense", {
            concept: current.concept,
            eUR: formatEUR(current.amount),
          })}
        </DialogDescription>
        {payment ? (
          <Notice tone="success">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {t("purchases.paymentDialogs.expensePaymentDialog.paid", {
                  date: formatDate(payment.date),
                  value: paymentMethodName(payment.paymentMethodId) ?? t("common.removedPaymentMethod"),
                })}
              </span>
              <Button variant="secondary" size="sm" onClick={() => expensesStore.update(current.id, { payment: null })}>
                <Undo2 strokeWidth={1.8} aria-hidden="true" />
                {t("purchases.paymentDialogs.expensePaymentDialog.removePayment")}
              </Button>
            </div>
          </Notice>
        ) : (
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (date && methodId) expensesStore.update(current.id, { payment: { date, paymentMethodId: methodId } });
            }}
          >
            <div className="grid grid-cols-2 gap-4">
              <Field label={t("common.date")} required>
                {(p) => <Input {...p} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />}
              </Field>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">
                  {t("purchases.paymentDialogs.expensePaymentDialog.statusExpense")}
                </span>
                <span className="flex min-h-10 items-center">
                  <Badge tone={status.tone}>{status.label}</Badge>
                </span>
              </div>
              <div className="col-span-2">
                <Field label={t("purchases.paymentDialogs.expensePaymentDialog.methodPayment")} required>
                  {(p) => (
                    <div className="flex items-center gap-2.5">
                      <div className="min-w-0 flex-1 [&>*]:w-full">
                        <GroupedSelect
                          {...p}
                          value={methodId}
                          onChange={setMethodId}
                          groups={[{ options: paymentMethodOptions(methodId) }]}
                        />
                      </div>
                      <Button type="button" variant="secondary" onClick={() => setCreatingMethod(true)}>
                        <Plus aria-hidden="true" />
                        {t("purchases.paymentDialogs.expensePaymentDialog.newMethod")}
                      </Button>
                    </div>
                  )}
                </Field>
              </div>
            </div>
            <div className="flex justify-center">
              <Button type="submit" disabled={!date || !methodId}>
                {t("purchases.paymentDialogs.expensePaymentDialog.recordPayment")}
              </Button>
            </div>
          </form>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.close")}</Button>
          </DialogClose>
        </DialogFooter>
        {creatingMethod && <MethodDialog open onOpenChange={setCreatingMethod} method={null} onCreated={setMethodId} />}
      </DialogContent>
    </Dialog>
  );
}
