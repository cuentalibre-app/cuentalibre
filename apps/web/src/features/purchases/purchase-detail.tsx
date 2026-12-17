import { useTranslation, Trans } from "react-i18next";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Pencil } from "lucide-react";
import { quarterOfDate } from "@cuentalibre/core";
import type { PurchaseInvoice } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { useLockedQuarter } from "@/features/closing/closing-store";
import {
  AttachmentsSection,
  ContactDetails,
  DetailFooter,
  DetailLink,
  DetailList,
  DetailSection,
  focusPanel,
  LinesTable,
  PaymentsTable,
  TotalsList,
  yesNo,
} from "@/features/sales/detail-parts";
import { WITHHOLDING_GROUPS } from "@/features/sales/sales-model";
import { formatDate, periodCode } from "@/lib/format";
import {
  assetCategoryLabel,
  PURCHASE_OPERATION_TYPES,
  PURCHASE_STATUS,
  deductible,
  expenseTypeLabel,
  purchasePath,
  purchaseStatus,
  purchaseTotals,
  supplierOf,
} from "./purchases-model";
import { usePurchaseInvoices } from "./purchases-store";

/** The number of a received invoice in a list, opening its detail on click. */
export function PurchaseLink({
  doc,
  className,
  children,
}: {
  doc: PurchaseInvoice;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DetailLink to={purchasePath(doc)} onOpen={() => setOpen(true)} className={className}>
        {children}
      </DetailLink>
      {open && <PurchaseDialog doc={doc} onOpenChange={setOpen} />}
    </>
  );
}

/** Basic information of a received invoice or investment good. */
export function PurchaseDialog({ doc, onOpenChange }: { doc: PurchaseInvoice; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  // Follows the store, so a payment registered from the list shows up while it is open
  const invoices = usePurchaseInvoices();
  const current = invoices.find((d) => d.id === doc.id) ?? doc;
  const locked = useLockedQuarter()(current.bookedOn) !== null;
  const supplier = supplierOf(current);
  const status = PURCHASE_STATUS[purchaseStatus(current, new Date())];
  const amounts = deductible(current);
  const rectified = current.rectifiesId ? invoices.find((d) => d.id === current.rectifiesId) : undefined;
  const partial = current.imputation !== 100 || (current.vatImputation ?? 100) !== 100;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-5" onOpenAutoFocus={focusPanel}>
        <div className="flex flex-col gap-1">
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {current.asset ? t("navigation.labels.asset") : t("navigation.labels.receivedInvoice")} {current.number}
            <Badge tone={status.tone}>{status.label}</Badge>
          </DialogTitle>
          <DialogDescription>
            {supplier.name} · {formatDate(current.issuedOn)}
          </DialogDescription>
        </div>

        <DetailSection title={t("purchases.purchaseDetail.purchaseDialog.informationInvoice")}>
          <DetailList
            items={[
              [t("closing.quarterClose.closedList.period"), periodCode(quarterOfDate(current.bookedOn))],
              [t("common.numberFull"), <span className="tabular-nums">{current.number}</span>],
              [t("purchases.purchaseDetail.invoiceDate"), formatDate(current.issuedOn)],
              ...(current.bookedOn !== current.issuedOn
                ? [[t("purchases.purchaseForm.date"), formatDate(current.bookedOn)] as [string, ReactNode]]
                : []),
              [t("purchases.purchaseForm.dueDate"), current.dueOn && formatDate(current.dueOn)],
              ...(rectified
                ? [[t("purchases.purchaseDetail.creditFor"), rectified.number] as [string, ReactNode]]
                : []),
              ...(current.asset
                ? [
                    [t("purchases.assetFields.assetSection.type"), assetCategoryLabel(current.asset.category)] as [
                      string,
                      ReactNode,
                    ],
                  ]
                : []),
              [t("purchases.expenseType"), expenseTypeLabel(current.expenseType)],
              [
                t("common.withholding"),
                WITHHOLDING_GROUPS.flatMap((g) => g.options).find((o) => o.value === current.withholding)?.label,
              ],
              [t("purchases.purchaseForm.label"), `${current.imputation} %`],
              [t("purchases.purchaseForm.vat"), `${current.vatImputation ?? current.imputation} %`],
              [
                t("purchases.operationType"),
                PURCHASE_OPERATION_TYPES.find((o) => o.value === current.operationType)?.label,
              ],
              [t("purchases.purchaseForm.dateOperation"), current.operationOn && formatDate(current.operationOn)],
              [t("taxes.taxes.layout303.cash"), yesNo(current.cashBasis)],
              [t("purchases.purchaseForm.notes2"), current.privateNotes.trim()],
            ]}
          />
        </DetailSection>

        <DetailSection title={t("navigation.labels.supplier")}>
          <ContactDetails contact={supplier} />
        </DetailSection>

        <DetailSection title={t("purchases.purchaseDetail.purchaseDialog.concepts")}>
          <LinesTable lines={current.lines} />
          <TotalsList totals={purchaseTotals(current)} />
          {partial && (
            <p className="m-0 text-right text-sm text-muted-foreground">
              <Trans
                t={t}
                i18nKey="purchases.purchaseDetail.purchaseDialog.deductibleBaseVat"
                values={{ eUR: formatEUR(amounts.base), eUR2: formatEUR(amounts.vat) }}
                components={{ span: <span className="amount" />, span2: <span className="amount" /> }}
              />
            </p>
          )}
        </DetailSection>

        <DetailSection title={t("purchases.purchaseDetail.purchaseDialog.payments")}>
          <PaymentsTable payments={current.payments} empty={t("purchases.purchaseDetail.purchaseDialog.payment")} />
        </DetailSection>

        <AttachmentsSection attachments={current.attachments} />

        <DetailFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.close")}</Button>
          </DialogClose>
          <Link to={purchasePath(current)} className={buttonVariants()}>
            <Pencil strokeWidth={1.8} aria-hidden="true" />
            {locked
              ? t("purchases.purchaseDetail.purchaseDialog.viewInvoice")
              : t("purchases.purchaseDetail.purchaseDialog.editInvoice")}
          </Link>
        </DetailFooter>
      </DialogContent>
    </Dialog>
  );
}
