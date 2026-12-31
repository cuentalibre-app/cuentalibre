import { useTranslation } from "react-i18next";
import { useRef, useState, type DragEvent } from "react";
import { Download, FileSpreadsheet, Upload, X, type LucideIcon } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { WithHelpTip } from "@/components/page";

/* Building blocks shared by the export and import pages. The certificate panel also uses DropZone. */

const ACCEPT = ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <Button className="self-start" onClick={onClick} disabled={disabled}>
      <Download strokeWidth={1.8} aria-hidden="true" />
      {t("transfer.transferParts.exportButton.export")}
    </Button>
  );
}

/** Radio option with a label and an optional help icon after it. */
export function RadioOption({
  name,
  checked,
  label,
  help,
  onChange,
}: {
  name: string;
  checked: boolean;
  label: string;
  /** Explanation behind a help icon after the label. Needs a TooltipProvider around the page. */
  help?: string;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        // Named by the label alone, without the help text
        aria-label={label}
        className="mt-0.5 size-[18px] shrink-0 cursor-pointer accent-primary"
      />
      <span className="font-medium">{help ? <WithHelpTip text={label} help={help} label={help} /> : label}</span>
    </label>
  );
}

/** Picks one file, dropped or browsed for. The texts default to those of a spreadsheet to import. */
export function DropZone({
  file,
  onPick,
  accept = ACCEPT,
  icon: Icon = FileSpreadsheet,
  prompt,
  pickLabel,
  formats,
}: {
  file: File | null;
  onPick: (file: File | null) => void;
  accept?: string;
  icon?: LucideIcon;
  /** Before the link to browse, on desktop. */
  prompt?: string;
  /** The button on phones, which have nothing to drag from. */
  pickLabel?: string;
  formats?: string;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const picked = e.dataTransfer.files[0];
    if (picked) onPick(picked);
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn(
        "flex min-h-28 min-w-0 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors duration-150",
        over ? "border-primary bg-primary-soft" : "border-border",
      )}
    >
      <input
        ref={input}
        type="file"
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          onPick(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      {file ? (
        <div className="flex max-w-full items-center gap-2.5">
          <Icon className="size-5 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
          <span className="min-w-0 truncate font-medium">{file.name}</span>
          <span className="shrink-0 text-sm text-muted-foreground">
            {t("transfer.transferParts.dropZone.message", { max: Math.max(1, Math.round(file.size / 1024)) })}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("transfer.transferParts.dropZone.removeFile")}
            onClick={() => onPick(null)}
          >
            <X strokeWidth={1.8} aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <>
          <Upload className="size-6 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
          {/* Phones have nothing to drag from: just the button to pick the file */}
          <p className="m-0">
            <span className="max-lg:hidden">{prompt ?? t("transfer.transferParts.dropZone.fileImport")} </span>
            <Button variant="link" onClick={() => input.current?.click()}>
              <span className="max-lg:hidden">{t("transfer.transferParts.dropZone.message2")}</span>
              <span className="lg:hidden">{pickLabel ?? t("transfer.transferParts.dropZone.fileImport2")}</span>
            </Button>
            <span className="max-lg:hidden">.</span>
          </p>
          <p className="m-0 text-xs text-muted-foreground">
            {formats ?? t("transfer.transferParts.dropZone.description")}
          </p>
        </>
      )}
    </div>
  );
}
