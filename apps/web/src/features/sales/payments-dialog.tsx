import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { Fragment, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { amountOutstanding, cents, newId, toIsoDate, type Cents } from "@cuentalibre/core";
import type { LateClaim, Payment } from "@cuentalibre/contracts";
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
import { cn } from "@cuentalibre/ui/lib/cn";
import { Notice } from "@/components/page";
import { defaultPaymentMethodId, paymentMethodName, paymentMethodOptions } from "@/features/settings/settings-model";
import { MethodDialog } from "@/features/settings/method-dialog";
import { formatDate, formatEurosInput, parseEuros } from "@/lib/format";
import { focusPanel } from "./detail-parts";
import { Field, GroupedSelect } from "./form-fields";

/** Collections of an issued invoice, or payments of a received one: only the wording changes. */
export type PaymentSide = "collection" | "payment";

type Collection = Extract<LateClaim["entries"][number], { kind: "collection" }>;

// Join only the two parts of the same receipt. Charges never reduce the invoice balance.
function paymentRows(payments: Payment[], collections: Collection[]) {
  const byId = new Map(collections.map((entry) => [entry.id, entry]));
  const rows = payments.map((payment) => {
    const entry = byId.get(payment.id);
    byId.delete(payment.id);
    return { payment, entry };
  });
  if (!collections.length) return rows;
  return [...rows, ...Array.from(byId.values(), (entry) => ({ payment: undefined, entry }))].sort((a, b) =>
    (a.payment ?? a.entry).date.localeCompare((b.payment ?? b.entry).date),
  );
}

const WORDS: Record<
  PaymentSide,
  { title: string; amount: string; method: string; list: string; none: string; noun: string; done: string }
> = {
  collection: {
    get title() {
      return t("sales.paymentsDialog.words.collectionTitle");
    },
    get amount() {
      return t("sales.paymentsDialog.words.collectionAmount");
    },
    get method() {
      return t("sales.salesForm.methodCollection");
    },
    get list() {
      return t("sales.paymentsDialog.words.collectionList");
    },
    get none() {
      return t("sales.paymentsDialog.words.collectionNone");
    },
    get noun() {
      return t("sales.paymentsDialog.words.collectionNoun");
    },
    get done() {
      return t("sales.paymentsDialog.words.collectionDone");
    },
  },
  payment: {
    get title() {
      return t("sales.paymentsDialog.words.paymentTitle");
    },
    get amount() {
      return t("sales.paymentsDialog.words.paymentAmount");
    },
    get method() {
      return t("contacts.contactForm.methodPayment");
    },
    get list() {
      return t("sales.paymentsDialog.words.paymentList");
    },
    get none() {
      return t("sales.paymentsDialog.words.paymentNone");
    },
    get noun() {
      return t("sales.paymentsDialog.words.paymentNoun");
    },
    get done() {
      return t("sales.paymentsDialog.words.paymentDone");
    },
  },
};

/**
 * The payments of an invoice: register what
 * was paid (all of it, or part), see the payments so far and remove a wrong one. Each change
 * is applied at once through `onChange`.
 */
export function PaymentsDialog({
  side,
  description,
  total,
  payments,
  status,
  onChange,
  onOpenChange,
  validatePayment,
  lateCollections = [],
  removeCollection,
  children,
}: {
  side: PaymentSide;
  description: ReactNode;
  total: Cents;
  payments: Payment[];
  /** The invoice's status badge, kept next to the form. */
  status: ReactNode;
  onChange: (payments: Payment[]) => void;
  onOpenChange: (open: boolean) => void;
  validatePayment?: (date: string, amount: Cents) => string | undefined;
  lateCollections?: Collection[];
  removeCollection?: (entry: Collection) => void;
  /** More about the invoice, after the payments. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const words = WORDS[side];
  const breakdown = lateCollections.length > 0;
  const rows = paymentRows(payments, lateCollections);
  const pending = amountOutstanding(
    total,
    payments.map((p) => p.amount),
  );
  const [amount, setAmount] = useState(formatEurosInput(pending));
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [methodId, setMethodId] = useState(payments.at(-1)?.paymentMethodId ?? defaultPaymentMethodId());
  const [submitted, setSubmitted] = useState(false);
  const [creatingMethod, setCreatingMethod] = useState(false);

  const parsed = parseEuros(amount);
  const error =
    parsed === null || parsed === 0
      ? t("sales.paymentsDialog.error.message", { lowerCase: words.amount.toLowerCase() })
      : Math.sign(parsed) !== Math.sign(total) || Math.abs(parsed) > Math.abs(pending)
        ? t("sales.paymentsDialog.error.pending", { noun: words.noun, eUR: formatEUR(pending) })
        : validatePayment?.(date, parsed);

  const save = (next: Payment[]) => {
    onChange(next);
    setAmount(
      formatEurosInput(
        amountOutstanding(
          total,
          next.map((p) => p.amount),
        ),
      ),
    );
    setSubmitted(false);
  };
  const register = () => {
    setSubmitted(true);
    if (error || parsed === null || !date || !methodId) return;
    save([...payments, { id: newId(), date, amount: parsed, paymentMethodId: methodId }]);
  };

  const statusLine = (
    <span className="flex min-h-10 flex-wrap items-center gap-2 text-sm text-muted-foreground">
      {status}
      {pending !== 0 && pending !== total && (
        <span>{t("sales.paymentsDialog.statusLine.message", { eUR: formatEUR(pending) })}</span>
      )}
    </span>
  );

  return (
    <Dialog open onOpenChange={onOpenChange}>
      {/* Paid in full, the first focusable would be a remove button: focus the panel instead */}
      <DialogContent className="max-w-2xl" onOpenAutoFocus={pending === 0 ? focusPanel : undefined}>
        <DialogTitle>{words.title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {pending === 0 ? (
          <Notice tone="success">{words.done}</Notice>
        ) : (
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              register();
            }}
          >
            {/* Phones pair the amount with the date and the status with the button, so the sheet fits without scrolling */}
            <div className="grid grid-cols-2 gap-4">
              <Field label={words.amount} required error={submitted ? error : undefined}>
                {(p) => (
                  <span className="relative flex items-center">
                    <Input
                      {...p}
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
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
              <Field label={t("common.date")} required>
                {(p) => <Input {...p} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />}
              </Field>
              <Field label={words.method} required className="max-sm:col-span-2">
                {(p) => (
                  <div className="flex items-center gap-1">
                    <div className="min-w-0 flex-1 [&>*]:w-full">
                      <GroupedSelect
                        {...p}
                        value={methodId}
                        onChange={setMethodId}
                        groups={[{ options: paymentMethodOptions(methodId) }]}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      title={t("sales.paymentsDialog.newMethod")}
                      className="shrink-0 px-2.5"
                      onClick={() => setCreatingMethod(true)}
                    >
                      <Plus aria-hidden="true" />
                      <span className="sr-only">{t("sales.paymentsDialog.newMethod")}</span>
                    </Button>
                  </div>
                )}
              </Field>
              <div className="flex flex-col gap-1.5 max-sm:hidden">
                <span className="text-sm font-medium">{t("sales.paymentsDialog.statusInvoice")}</span>
                {statusLine}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 sm:justify-center">
              <div className="sm:hidden">{statusLine}</div>
              <Button type="submit">{t("sales.paymentsDialog.record")}</Button>
            </div>
          </form>
        )}

        <section aria-labelledby="pagos-realizados" className="overflow-hidden rounded-lg border border-border">
          <h3 id="pagos-realizados" className="m-0 border-b border-border px-3 py-2.5 text-sm font-semibold">
            {words.list}
          </h3>
          {rows.length === 0 ? (
            <p className="m-0 px-3 py-4 text-center text-sm text-muted-foreground">{words.none}</p>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead className="bg-muted text-xs text-foreground">
                <tr>
                  <th
                    className={
                      breakdown
                        ? "hidden px-3 py-2 text-left font-semibold sm:table-cell"
                        : "px-3 py-2 text-left font-semibold"
                    }
                  >
                    {t("common.date")}
                  </th>
                  {breakdown && (
                    <th className="border-border px-3 py-2 text-left font-semibold sm:border-l">
                      {t("common.concept")}
                    </th>
                  )}
                  <th className="border-l border-border px-3 py-2 text-right font-semibold first:border-l-0">
                    {t("sales.paymentsDialog.quantity")}
                  </th>
                  <th className="hidden border-l border-border px-3 py-2 text-left font-semibold sm:table-cell">
                    {words.method}
                  </th>
                  <th className="w-12 px-3 py-2">
                    <span className="sr-only">{t("sales.paymentsDialog.operations")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ payment, entry }) => {
                  const p = payment ?? entry;
                  const amount = cents((payment?.amount ?? 0) + (entry?.interest ?? 0) + (entry?.recovery ?? 0));
                  const method = paymentMethodName(p.paymentMethodId) ?? t("sales.paymentsDialog.withoutMethod");
                  const dateLabel = formatDate(p.date);
                  const lines = entry
                    ? [
                        { label: t("claim.invoice"), value: payment?.amount ?? cents(0) },
                        { label: t("claim.interest"), value: entry.interest },
                        { label: t("sales.lateInterest.recovery"), value: entry.recovery },
                      ].filter((line) => line.value)
                    : [];
                  return (
                    <Fragment key={p.id}>
                      {breakdown && (
                        <tr className="border-t border-border bg-muted/50 sm:hidden">
                          <td colSpan={3} className="px-3 py-2 text-xs">
                            <span className="font-medium">{dateLabel}</span> ·{" "}
                            <span className="wrap-anywhere text-muted-foreground">{method}</span>
                          </td>
                        </tr>
                      )}
                      <tr className="border-t border-border">
                        <td
                          rowSpan={lines.length + 1}
                          className={
                            breakdown ? "hidden px-3 py-2.5 align-top whitespace-nowrap sm:table-cell" : "px-3 py-1.5"
                          }
                        >
                          {dateLabel}
                          {!breakdown && (
                            <div className="text-xs wrap-anywhere text-muted-foreground sm:hidden">{method}</div>
                          )}
                        </td>
                        {breakdown && (
                          <td className="border-border px-3 py-2.5 align-top font-medium sm:border-l">
                            {entry ? t(payment ? "common.total" : "claim.short") : t("claim.invoice")}
                          </td>
                        )}
                        <td
                          className={cn(
                            "border-l border-border px-3 text-right amount",
                            breakdown ? "py-2.5 align-top font-medium" : "py-1.5",
                          )}
                        >
                          {formatEUR(amount)}
                        </td>
                        <td
                          rowSpan={lines.length + 1}
                          className="hidden border-l border-border px-3 py-2.5 align-top wrap-anywhere sm:table-cell"
                        >
                          {method}
                        </td>
                        <td rowSpan={lines.length + 1} className="px-1.5 py-1 text-right align-top">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("sales.paymentsDialog.remove", { noun: words.noun, date: dateLabel })}
                            onClick={() =>
                              entry ? removeCollection?.(entry) : save(payments.filter((x) => x.id !== p.id))
                            }
                            className="hover:text-destructive"
                          >
                            <Trash2 strokeWidth={1.8} aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                      {lines.map(({ label, value }) => (
                        <tr key={label} className="text-xs text-muted-foreground">
                          <td className="border-border pr-3 pb-2 pl-6 whitespace-nowrap sm:border-l">{label}</td>
                          <td className="border-l border-border px-3 pb-2 text-right amount">{formatEUR(value)}</td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {children}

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
