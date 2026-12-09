import { useRef, useState, type DragEvent } from "react";
import { Download, FileSpreadsheet, Sparkles, Upload, X } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { WithHelpTip } from "@/components/page";

/* Building blocks shared by the export and import pages. */

const ACCEPT = ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button className="self-start" onClick={onClick} disabled={disabled}>
      <Download strokeWidth={1.8} aria-hidden="true" />
      Exportar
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

/** Where a file is dropped or picked; with `ai`, it asks for the file another app exported, as it is. */
export function DropZone({
  file,
  onPick,
  ai,
}: {
  file: File | null;
  onPick: (file: File | null) => void;
  ai?: boolean;
}) {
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
        "flex min-h-28 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors duration-150",
        over ? "border-primary bg-primary-soft" : "border-border",
      )}
    >
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          onPick(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      {file ? (
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="size-5 text-primary" strokeWidth={1.8} aria-hidden="true" />
          <span className="font-medium">{file.name}</span>
          <span className="text-sm text-muted-foreground">{Math.max(1, Math.round(file.size / 1024))} KB</span>
          <Button variant="ghost" size="icon-sm" aria-label="Quitar archivo" onClick={() => onPick(null)}>
            <X strokeWidth={1.8} aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <>
          {ai ? (
            <Sparkles className="size-6 text-primary" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Upload className="size-6 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
          )}
          {/* Phones have nothing to drag from: just the button to pick the file */}
          <p className="m-0">
            <span className="max-lg:hidden">
              {ai
                ? "Arrastra aquí el archivo exportado de tu programa anterior o "
                : "Arrastra aquí el archivo a importar o "}
            </span>
            <Button variant="link" onClick={() => input.current?.click()}>
              <span className="max-lg:hidden">haz clic para buscarlo</span>
              <span className="lg:hidden">{ai ? "Elige el archivo exportado" : "Elige el archivo a importar"}</span>
            </Button>
            <span className="max-lg:hidden">.</span>
          </p>
          <p className="m-0 text-xs text-muted-foreground">
            {ai
              ? "Excel (.xlsx) o CSV, tal como lo exporta tu programa."
              : "Excel (.xlsx) o CSV. Los .xls antiguos hay que guardarlos antes como .xlsx."}
          </p>
        </>
      )}
    </div>
  );
}
