import { useTranslation } from "react-i18next";
import { Check, Eye } from "lucide-react";
import type {
  DocumentLook,
  DocumentSettings,
  InvoiceSettings,
  InvoiceTemplate,
  SalesKind,
} from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { Field, GroupedSelect, LocaleFields } from "./form-fields";
import { defaultNumberFormat } from "./invoice-locale";
import { DEFAULT_SETTINGS, FONTS, printOptions, TEMPLATES } from "./invoice-settings";

/** The real PDF of a sample invoice in each template (scripts/template-thumbnails.ts). */
const THUMBNAILS = import.meta.glob<string>("./template-thumbnails/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});

/* PDF look controls shared by the invoice settings and those of drafts, quotes and delivery notes. */

/** Template picker, font, colors and PDF locale; the preview prints a sample with the settings being edited. */
export function LookFields({
  kind,
  look,
  onChange,
}: {
  kind: SalesKind;
  look: InvoiceSettings | DocumentSettings;
  onChange: (changes: Partial<DocumentLook>) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div
        role="radiogroup"
        aria-label={t("sales.documentLook.lookFields.template")}
        className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 lg:mx-0 lg:px-0"
      >
        {TEMPLATES.map((t) => (
          <TemplateCard
            key={t.value}
            template={t.value}
            label={t.label}
            selected={look.template === t.value}
            onSelect={() => onChange({ template: t.value })}
          />
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 @5xl:grid-cols-4">
        <Field label={t("sales.documentLook.lookFields.label")}>
          {(p) => (
            <GroupedSelect
              {...p}
              value={look.font}
              onChange={(v) => onChange({ font: v as DocumentLook["font"] })}
              groups={[{ options: FONTS.map((f) => ({ value: f, label: f })) }]}
            />
          )}
        </Field>
        <ColorField
          label={t("sales.documentLook.lookFields.label2")}
          value={look.textColor}
          onChange={(v) => onChange({ textColor: v })}
        />
        <ColorField
          label={t("sales.documentLook.lookFields.lines")}
          value={look.lineColor}
          onChange={(v) => onChange({ lineColor: v })}
        />
        <ColorField
          label={t("sales.documentLook.lookFields.label3")}
          value={look.backgroundColor}
          onChange={(v) => onChange({ backgroundColor: v })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            // Opened now, while the click still counts, and filled once the PDF code loads
            const tab = window.open("", "_blank");
            if (tab) void import("./sales-pdf").then((m) => m.showSamplePdf(kind, printOptions(kind, look), tab));
          }}
        >
          <Eye />
          {t("sales.documentLook.lookFields.preview")}
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            onChange({
              template: DEFAULT_SETTINGS.template,
              font: DEFAULT_SETTINGS.font,
              textColor: DEFAULT_SETTINGS.textColor,
              lineColor: DEFAULT_SETTINGS.lineColor,
              backgroundColor: DEFAULT_SETTINGS.backgroundColor,
            })
          }
        >
          {t("sales.documentLook.lookFields.action")}
        </Button>
      </div>

      <LocaleFields
        language={look.language}
        numberFormat={look.numberFormat}
        allowClientDefault={false}
        onLanguageChange={(language) => onChange({ language, numberFormat: defaultNumberFormat(language) })}
        onNumberFormatChange={(numberFormat) => onChange({ numberFormat })}
      />
    </>
  );
}

export function DefaultMark() {
  const { t } = useTranslation();
  return (
    <span className="flex size-5 items-center justify-center rounded-full bg-primary-fill text-primary-foreground">
      <Check className="size-3.5" strokeWidth={2.5} aria-label={t("common.yes")} />
    </span>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label}>
      {(p) => (
        <span className="flex h-10 items-center gap-3 rounded-lg border border-input bg-background px-2">
          <input
            {...p}
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="size-7 cursor-pointer rounded-sm border-0 bg-transparent p-0"
          />
          <span className="text-sm uppercase tabular-nums">{value}</span>
        </span>
      )}
    </Field>
  );
}

/** A template, shown by the first page of its real PDF. */
function TemplateCard({
  template,
  label,
  selected,
  onSelect,
}: {
  template: InvoiceTemplate;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex w-34 shrink-0 cursor-pointer snap-start flex-col items-center gap-2 rounded-lg border-2 bg-transparent p-2 transition-colors duration-150",
        selected ? "border-primary" : "border-transparent hover:border-border",
      )}
    >
      <img
        src={THUMBNAILS[`./template-thumbnails/${template}.webp`]}
        alt=""
        width={136}
        height={192}
        loading="lazy"
        className="block aspect-[210/297] w-full rounded-sm border border-border bg-white shadow-sm"
      />
      <span className="text-sm font-medium text-foreground">{label}</span>
    </button>
  );
}
