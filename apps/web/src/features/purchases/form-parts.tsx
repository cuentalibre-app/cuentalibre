import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useRef, useState, type CSSProperties, type DragEvent } from "react";
import { ArrowUpRight, FileText, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { AiIcon } from "./ai-icon";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { Input } from "@cuentalibre/ui/components/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { parseDecimal } from "@/lib/format";
import { isValidImputation } from "@cuentalibre/core";
import type { Attachment } from "@cuentalibre/contracts";
import { attachFile, attachmentUrl, discardAttachments, filesAreStored } from "@/data/files";
import { isReadable } from "./reading-model";

/* Form building blocks shared by received invoices and expenses. Tooltips need a TooltipProvider above. */

/** A whole percentage between 0 and 100, or null. */
export function parseImputation(text: string): number | null {
  const value = parseDecimal(text);
  return value !== null && isValidImputation(value) ? value : null;
}

export function PercentInput({
  value,
  onChange,
  placeholder,
  ...props
}: {
  id: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  return (
    <span className="relative flex w-32 items-center">
      <Input
        {...props}
        inputMode="numeric"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="pr-8 text-right amount"
      />
      <span className="pointer-events-none absolute right-3 text-sm text-muted-foreground" aria-hidden="true">
        %
      </span>
    </span>
  );
}

/**
 * The supplier's PDF or a photo of the receipt. With an API, picked files are uploaded when the record
 * that names them is saved; otherwise they stay in this browser tab. With `onRead`, each PDF or photo
 * can be read with AI to fill in the form; `readingId` is the one being read.
 */
export function ReceiptDrop({
  attachments,
  onChange,
  prompt = t("purchases.formParts.receiptDrop.invoiceSupplier"),
  label = t("purchases.formParts.receiptDrop.receipt"),
  pickLabel = t("purchases.formParts.receiptDrop.attachInvoiceSupplier"),
  moreLabel = t("purchases.formParts.receiptDrop.attachDocument"),
  morePrompt = t("purchases.formParts.receiptDrop.document"),
  readLabel,
  note,
  accept = "application/pdf,image/*",
  onRead,
  readingId,
}: {
  attachments: Attachment[];
  onChange: (a: Attachment[]) => void;
  prompt?: string;
  label?: string;
  /** Touch and narrow screens have nothing to drag from: they get a button with this text instead of the drop area. */
  pickLabel?: string;
  /** Replaces `pickLabel` once a file is attached, so the button doesn't ask for one already there. */
  moreLabel?: string;
  /** Replaces `prompt` once a file is attached, as `moreLabel` does on phones. */
  morePrompt?: string;
  /** Replaces both when the picked file will be read with AI. */
  readLabel?: string;
  note?: string;
  accept?: string;
  onRead?: (attachment: Attachment) => void;
  readingId?: string;
}) {
  const { t } = useTranslation();
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const add = (files: FileList | null) => {
    if (!files?.length) return;
    onChange([...attachments, ...Array.from(files).map(attachFile)]);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    add(e.dataTransfer.files);
  };
  return (
    <section aria-label={label} className="flex animate-rise-in flex-col gap-3" style={{ "--i": 0 } as CSSProperties}>
      {attachments.length > 0 && (
        <AttachmentList
          attachments={attachments}
          onRead={onRead}
          readingId={readingId}
          onRemove={(a) => {
            onChange(attachments.filter((x) => x.id !== a.id));
            discardAttachments([a]);
          }}
        />
      )}
      <Button
        variant="secondary"
        className="self-start sm:pointer-fine:hidden"
        onClick={() => inputRef.current?.click()}
      >
        {readLabel ? <AiIcon /> : <Paperclip strokeWidth={1.8} aria-hidden="true" />}
        {readLabel ?? (attachments.length > 0 ? moreLabel : pickLabel)}
      </Button>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-5 py-6 text-center transition-colors duration-150 not-pointer-fine:hidden max-sm:hidden",
          over && "border-primary bg-primary-soft",
        )}
      >
        <Upload className="size-5 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
        <p className="m-0 font-medium">
          {t("purchases.formParts.receiptDrop.description", {
            value: !readLabel && attachments.length > 0 ? morePrompt : prompt,
          })}
          <Button variant="link" onClick={() => inputRef.current?.click()}>
            {t("purchases.formParts.receiptDrop.file")}
          </Button>
        </p>
        <p className="m-0 flex items-center gap-1.5 text-xs text-muted-foreground">
          {readLabel && <AiIcon className="size-3.5" />}
          {note ??
            (readLabel
              ? t("purchases.formParts.receiptDrop.description2")
              : filesAreStored()
                ? t("purchases.formParts.receiptDrop.description3")
                : t("purchases.formParts.receiptDrop.description4"))}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </section>
  );
}

/**
 * Attached files, each one opened in a new tab; `onRemove` adds a button to take it off,
 * and `onRead` one to read a PDF or photo with AI.
 */
export function AttachmentList({
  attachments,
  onRemove,
  onRead,
  readingId,
}: {
  attachments: Attachment[];
  onRemove?: (attachment: Attachment) => void;
  onRead?: (attachment: Attachment) => void;
  readingId?: string;
}) {
  const { t } = useTranslation();
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
      {attachments.map((a) => {
        const url = attachmentUrl(a);
        return (
          <li key={a.id} className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
            {url ? (
              // The file's icon and name open it
              <a
                href={url}
                target="_blank"
                rel="noopener"
                aria-label={t("purchases.formParts.attachmentList.ariaLabel", { name: a.name })}
                className="-my-1 -ml-1.5 flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-muted"
              >
                <FileText className="size-4 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">{a.name}</span>
                <ArrowUpRight
                  className="size-3.5 shrink-0 text-muted-foreground"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </a>
            ) : (
              <>
                <FileText className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0} className="text-xs text-muted-foreground">
                      {t("purchases.formParts.attachmentList.message")}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{t("purchases.formParts.attachmentList.fileAttachmentSession")}</TooltipContent>
                </Tooltip>
              </>
            )}
            {onRead && isReadable(a.name) && (
              <Button
                variant="ghost"
                size="sm"
                disabled={readingId !== undefined}
                onClick={() => onRead(a)}
                aria-label={t("purchases.formParts.attachmentList.read", { name: a.name })}
              >
                {readingId === a.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : <AiIcon />}
                {t("purchases.formParts.attachmentList.read2")}
              </Button>
            )}
            {onRemove && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("purchases.formParts.attachmentList.remove", { name: a.name })}
                onClick={() => onRemove(a)}
                className="hover:text-destructive"
              >
                <Trash2 strokeWidth={1.8} aria-hidden="true" />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The files kept with a record: drop or pick them, then open or
 * remove the ones already attached. Each change is saved at once through `onChange`.
 */
export function AttachmentsDialog({
  title,
  attachments,
  examples,
  onChange,
  onOpenChange,
}: {
  /** "Documentos de la factura 2026-0046". */
  title: string;
  attachments: Attachment[];
  /** What usually goes here: "Contratos, albaranes firmados…". */
  examples: string;
  onChange: (attachments: Attachment[] | undefined) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{t("purchases.formParts.attachmentsDialog.files")}</DialogDescription>
        <ReceiptDrop
          attachments={attachments}
          onChange={(next) => onChange(next.length ? next : undefined)}
          label={t("purchases.formParts.attachmentsDialog.documentsAttachments")}
          pickLabel={t("contacts.attachments.attach")}
          prompt={t("purchases.formParts.dropFiles")}
          morePrompt={t("purchases.formParts.dropMoreFiles")}
          accept=""
          note={filesAreStored() ? examples : t("purchases.formParts.examplesSessionOnly", { examples })}
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.close")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
