import { documentNotes } from "./document-notes";
import { LateInterest } from "./late-interest";
import { clientTypeLabel } from "@/features/contacts/client-type";
import { useTranslation } from "react-i18next";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { FileDown, Pencil } from "lucide-react";
import { quarterOfDate } from "@cuentalibre/core";
import { countsAsInvoice, type SalesDocument } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { formatDate, periodCode } from "@/lib/format";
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
} from "./detail-parts";
import { LANGUAGES, NUMBER_FORMATS } from "./invoice-locale";
import {
  INCOME_TYPE_GROUPS,
  KINDS,
  OPERATION_TYPES,
  RECTIFICATION_METHODS,
  RECTIFICATION_REASONS,
  STATUS,
  WITHHOLDING_GROUPS,
  clientOf,
  displayStatus,
  documentTotals,
  printedDocument,
} from "./sales-model";
import { RecordDetail } from "./verifactu";
import { useSalesDocuments } from "./sales-store";

const optionLabel = (groups: { options: { value: string; label: string }[] }[], value: string) =>
  groups.flatMap((g) => g.options).find((o) => o.value === value)?.label ?? value;

/** The number of a sales document in a list, opening its detail on click. */
export function SalesDocumentLink({
  doc,
  className,
  children,
}: {
  doc: SalesDocument;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DetailLink to={`${KINDS[doc.kind].path}/${doc.id}`} onOpen={() => setOpen(true)} className={className}>
        {children}
      </DetailLink>
      {open && <SalesDocumentDialog doc={doc} onOpenChange={setOpen} />}
    </>
  );
}

/** Basic information of an invoice, draft, quote or delivery note. */
export function SalesDocumentDialog({
  doc,
  onOpenChange,
}: {
  doc: SalesDocument;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  // Follows the store, so a collection registered from the list shows up while it is open
  const documents = useSalesDocuments();
  const current = documents.find((d) => d.id === doc.id) ?? doc;
  const config = KINDS[current.kind];
  const client = clientOf(current);
  const status = STATUS[displayStatus(current, new Date())];
  const isInvoice = current.kind === "invoice";
  const rectified = current.rectifiesId ? documents.find((d) => d.id === current.rectifiesId) : undefined;
  // A substitution shows the invoice that replaces the original, as printed
  const printed = printedDocument(current, rectified);
  const language = LANGUAGES.find((l) => l.value === current.language);
  const notes = documentNotes(current);
  const numberFormat = NUMBER_FORMATS[current.language ?? ""]?.find((f) => f.value === current.numberFormat);

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-5" onOpenAutoFocus={focusPanel}>
        <div className="flex flex-col gap-1">
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {config.singular} {current.number ?? t("sales.documentDetail.salesDocumentDialog.withoutNumber")}
            <Badge tone={status.tone}>{status.label}</Badge>
          </DialogTitle>
          <DialogDescription>
            {client.name} · {formatDate(current.issuedOn)}
          </DialogDescription>
        </div>

        <RecordDetail doc={current} />
        <DetailSection
          title={t("sales.documentDetail.salesDocumentDialog.information", {
            value: config.noun.startsWith("el ") ? `del ${config.noun.slice(3)}` : `de ${config.noun}`,
          })}
        >
          <DetailList
            items={[
              [t("closing.quarterClose.closedList.period"), periodCode(quarterOfDate(current.issuedOn))],
              [t("common.numberFull"), current.number && <span className="tabular-nums">{current.number}</span>],
              [t("common.date"), formatDate(current.issuedOn)],
              ...(config.dueLabel
                ? [[config.dueLabel, current.dueOn && formatDate(current.dueOn)] as [string, ReactNode]]
                : []),
              ...(rectified ? [[t("sales.documentDetail.rectifies"), rectified.number] as [string, ReactNode]] : []),
              ...(current.rectification
                ? ([
                    [
                      t("sales.salesForm.reason"),
                      RECTIFICATION_REASONS.find((r) => r.value === current.rectification!.reason)?.label,
                    ],
                    [
                      t("sales.documentDetail.rectificationType"),
                      RECTIFICATION_METHODS.find((m) => m.value === current.rectification!.method)?.label,
                    ],
                  ] as [string, ReactNode][])
                : []),
              ...(isInvoice
                ? [[t("contacts.clientType.label"), clientTypeLabel(current.clientType)] as [string, ReactNode]]
                : []),
              [t("sales.incomeType"), optionLabel(INCOME_TYPE_GROUPS, current.incomeType)],
              [t("common.withholding"), optionLabel(WITHHOLDING_GROUPS, current.withholding)],
              [t("sales.operationType"), OPERATION_TYPES.find((o) => o.value === current.operationType)?.label],
              [t("sales.salesForm.dateOperation"), current.operationOn && formatDate(current.operationOn)],
              [t("taxes.taxes.layout303.cash"), yesNo(current.cashBasis)],
              [
                t("sales.formFields.localeFields.language"),
                language?.label ?? t("sales.documentDetail.clientLanguage"),
              ],
              ...(numberFormat
                ? [[t("sales.formFields.localeFields.format"), numberFormat.label] as [string, ReactNode]]
                : []),
              [t("sales.salesForm.notes3"), current.privateNotes.trim()],
            ]}
          />
        </DetailSection>

        {notes.length > 0 && (
          <DetailSection title={t("sales.documentDetail.publicNotes")}>
            <div className="flex flex-col gap-3 text-sm">
              {notes.map((note, i) => (
                <div key={i} className="flex flex-col gap-0.5">
                  {note.title && <span className="font-medium">{note.title}</span>}
                  <p className="m-0 whitespace-pre-line text-muted-foreground">{note.text}</p>
                </div>
              ))}
            </div>
          </DetailSection>
        )}

        <DetailSection title={t("navigation.labels.client")}>
          <ContactDetails contact={client} />
        </DetailSection>

        <DetailSection title={t("sales.documentDetail.salesDocumentDialog.concepts")}>
          <LinesTable lines={printed.lines} />
          <TotalsList totals={documentTotals(printed)} />
        </DetailSection>

        {countsAsInvoice(current) && (
          <DetailSection title={t("sales.documentDetail.salesDocumentDialog.collections")}>
            <PaymentsTable
              payments={current.payments ?? []}
              empty={t("sales.documentDetail.salesDocumentDialog.collection")}
            />
          </DetailSection>
        )}

        {countsAsInvoice(current) && <LateInterest key={current.id} doc={current} />}

        <AttachmentsSection attachments={current.attachments} />

        <DetailFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.close")}</Button>
          </DialogClose>
          <Button
            variant="secondary"
            onClick={() => void import("./sales-pdf").then((m) => m.downloadDocumentPdf(current))}
          >
            <FileDown strokeWidth={1.8} aria-hidden="true" />
            {t("sales.documentDetail.salesDocumentDialog.download")}
          </Button>
          <Link to={`${config.path}/${current.id}`} className={buttonVariants()}>
            <Pencil strokeWidth={1.8} aria-hidden="true" />
            {isInvoice
              ? t("sales.documentDetail.salesDocumentDialog.viewDetailsInvoice")
              : t("sales.documentDetail.salesDocumentDialog.edit", { lowerCase: config.singular.toLowerCase() })}
          </Link>
        </DetailFooter>
      </DialogContent>
    </Dialog>
  );
}
