import { useTranslation } from "react-i18next";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Pencil } from "lucide-react";
import { quarterOfDate } from "@cuentalibre/core";
import type { Contact, Expense } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { contactsStore } from "@/features/contacts/contacts-store";
import {
  AttachmentsSection,
  ContactDetails,
  DetailFooter,
  DetailLink,
  DetailList,
  DetailSection,
  focusPanel,
} from "@/features/sales/detail-parts";
import { paymentMethodName } from "@/features/settings/settings-model";
import { formatDate, periodCode } from "@/lib/format";
import { EXPENSE_STATUS, deductibleOf, expensePath, expenseStatus, payeeOf } from "./expenses-model";
import { useExpenses } from "./expenses-store";
import { expenseTypeLabel } from "./purchases-model";

/** The concept of an expense in a list, opening its detail on click. */
export function ExpenseLink({
  doc,
  className,
  title,
  children,
}: {
  doc: Expense;
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DetailLink to={expensePath(doc)} onOpen={() => setOpen(true)} className={className} title={title}>
        {children}
      </DetailLink>
      {open && <ExpenseDialog doc={doc} onOpenChange={setOpen} />}
    </>
  );
}

/** Basic information of an expense, laid out like a received invoice's. */
export function ExpenseDialog({ doc, onOpenChange }: { doc: Expense; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  // Follows the store, so marking it as paid from the list shows up while it is open
  const current = useExpenses().find((e) => e.id === doc.id) ?? doc;
  const locked = useLockedQuarter()(current.date) !== null;
  const status = EXPENSE_STATUS[expenseStatus(current)];
  const payee = payeeOf(current);
  // A saved supplier shows its address; a one-off payee only has a name and NIF
  const supplier: Contact | undefined = current.supplierId
    ? contactsStore.get("supplier", current.supplierId)
    : undefined;
  const { payment } = current;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl gap-5" onOpenAutoFocus={focusPanel}>
        <div className="flex flex-col gap-1">
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {current.concept}
            <Badge tone={status.tone}>{status.label}</Badge>
          </DialogTitle>
          <DialogDescription>{[payee?.name, formatDate(current.date)].filter(Boolean).join(" · ")}</DialogDescription>
        </div>

        <DetailSection title={t("purchases.expenseDetail.expenseDialog.informationExpense")}>
          <DetailList
            items={[
              [t("closing.quarterClose.closedList.period"), periodCode(quarterOfDate(current.date))],
              [
                t("purchases.expenseDetail.receiptNumber"),
                current.number && <span className="tabular-nums">{current.number}</span>,
              ],
              [t("common.date"), formatDate(current.date)],
              [t("common.concept"), current.concept],
              [t("purchases.expenseType"), expenseTypeLabel(current.expenseType)],
              [t("common.amount"), <span className="amount font-semibold">{formatEUR(current.amount)}</span>],
              [
                t("purchases.expenseForm.label"),
                <>
                  {current.imputation} % (<span className="amount">{formatEUR(deductibleOf(current))}</span>)
                </>,
              ],
              [
                t("purchases.expenseForm.payment"),
                payment
                  ? `${formatDate(payment.date)} · ${paymentMethodName(payment.paymentMethodId) ?? t("purchases.deletedMethod")}`
                  : t("purchases.expensesList.stats.pendingPayment"),
              ],
              ...(current.rental
                ? [
                    [t("purchases.expenseDetail.rental"), current.cadastralRef || t("common.yes")] as [
                      string,
                      ReactNode,
                    ],
                  ]
                : []),
              [t("purchases.expenseForm.notes2"), current.privateNotes.trim()],
            ]}
          />
        </DetailSection>

        {payee && (
          <DetailSection title={t("navigation.labels.supplier")}>
            {supplier ? (
              <ContactDetails contact={supplier} />
            ) : (
              <DetailList
                items={[
                  [t("contacts.contactFields.identityFields.nameLegal"), payee.name],
                  [t("common.taxId"), payee.taxId && <span className="tabular-nums">{payee.taxId}</span>],
                ]}
              />
            )}
          </DetailSection>
        )}

        <AttachmentsSection attachments={current.attachments} />

        <DetailFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.close")}</Button>
          </DialogClose>
          <Link to={expensePath(current)} className={buttonVariants()}>
            <Pencil strokeWidth={1.8} aria-hidden="true" />
            {locked
              ? t("purchases.expenseDetail.expenseDialog.viewExpense")
              : t("purchases.expenseDetail.expenseDialog.editExpense")}
          </Link>
        </DetailFooter>
      </DialogContent>
    </Dialog>
  );
}
