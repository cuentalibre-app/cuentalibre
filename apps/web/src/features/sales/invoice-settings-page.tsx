import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { LOGO_MAX_SIZE, type InvoiceSettings } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Textarea } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { Page } from "@/components/page";
import { SaveButton, SettingsHeader, UnsavedChangesGuard } from "@/features/settings/settings-parts";
import { sameValue } from "@/lib/same-value";
import { LookFields } from "./document-look";
import { CheckField, Field, Section } from "./form-fields";
import { invoiceSettingsStore, useInvoiceSettings } from "./invoice-settings";
import { fitWithin } from "./pdf-look";
import { SeriesTable } from "./series-table";

const MAX_LOGO_BYTES = 1.5 * 1024 * 1024;

/** Invoice settings: numbering series, PDF look, defaults and integrations. Changes apply on save. */
export function InvoiceSettingsPage() {
  const { t } = useTranslation();
  const saved = useInvoiceSettings();
  const [draft, setDraft] = useState<InvoiceSettings>(saved);
  const [justSaved, setJustSaved] = useState(false);
  // Series are saved as soon as they change, apart from the draft
  const { series: _, defaultSeries: _default, ...draftWithoutSeries } = draft;
  const { series: _saved, defaultSeries: _savedDefault, ...savedWithoutSeries } = saved;
  const dirty = !sameValue(draftWithoutSeries, savedWithoutSeries);
  const set = <K extends keyof InvoiceSettings>(key: K, value: InvoiceSettings[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setJustSaved(false);
  };

  // Links like "Configurar series" land on their section
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, []);

  const save = () => {
    invoiceSettingsStore.update(draftWithoutSeries);
    setJustSaved(true);
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader title={t("sales.invoiceSettings.invoiceSettingsPage.settingsInvoices")}>
          <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} />
        </SettingsHeader>
        <UnsavedChangesGuard dirty={dirty} />

        <div id="series" className="scroll-mt-6">
          <Section title={t("sales.invoiceSettings.invoiceSettingsPage.systemNumbering")} index={1}>
            <SeriesTable />
          </Section>
        </div>

        <Section title={t("sales.invoiceSettings.invoiceSettingsPage.templateInvoice")} index={2}>
          <LookFields kind={"invoice"} look={draft} onChange={(changes) => setDraft((d) => ({ ...d, ...changes }))} />

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <CheckField
                label={t("sales.invoiceSettings.invoiceSettingsPage.unitsProduct")}
                help={t("sales.invoiceSettings.invoiceSettingsPage.unitHelp")}
                checked={draft.showProductUnits}
                onChange={(v) => set("showProductUnits", v)}
              />
              <CheckField
                label={t("sales.invoiceSettings.invoiceSettingsPage.taxesAmount")}
                help={t("sales.invoiceSettings.invoiceSettingsPage.linesVatSurchargeHelp")}
                checked={draft.hideZeroTaxes}
                onChange={(v) => set("hideZeroTaxes", v)}
              />
              <CheckField
                label={t("sales.invoiceSettings.invoiceSettingsPage.noteTitles")}
                checked={draft.hideNoteTitles}
                onChange={(v) => set("hideNoteTitles", v)}
              />
            </div>
            <div className="flex flex-col gap-4">
              <CheckField
                label={t("sales.invoiceSettings.invoiceSettingsPage.datesService")}
                checked={draft.showServicePeriod}
                onChange={(v) => set("showServicePeriod", v)}
              />
              <CheckField
                label={t("sales.invoiceSettings.invoiceSettingsPage.dateOperation")}
                checked={draft.showOperationDate}
                onChange={(v) => set("showOperationDate", v)}
              />
              <CheckField
                label={t("sales.invoiceSettings.invoiceSettingsPage.methodPayment")}
                checked={draft.showPaymentMethod}
                onChange={(v) => set("showPaymentMethod", v)}
              />
            </div>
          </div>
        </Section>

        <div id="logotipo" className="scroll-mt-6">
          <Section title={t("sales.invoiceSettings.invoiceSettingsPage.invoicesDraftsQuotes")} index={3}>
            <LogoField logo={draft.logo} onChange={(logo) => set("logo", logo)} />
          </Section>
        </div>

        <Section title={t("sales.invoiceSettings.invoiceSettingsPage.invoice")} index={4}>
          <Field
            label={t("sales.invoiceSettings.invoiceSettingsPage.invoices")}
            hint={t("sales.invoiceSettings.invoiceSettingsPage.invoiceRecordHint")}
          >
            {(p) => <Textarea {...p} rows={3} value={draft.footer} onChange={(e) => set("footer", e.target.value)} />}
          </Field>
        </Section>

        <Section title={t("vies.setting.section")} index={5}>
          <CheckField
            label={t("vies.setting.label")}
            help={t("vies.setting.help")}
            checked={draft.validateVies}
            onChange={(v) => set("validateVies", v)}
          />
        </Section>
        <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} bottom />
      </Page>
    </TooltipProvider>
  );
}

/** Logo upload with preview, scaled down to LOGO_MAX_SIZE; saved with the rest of the settings. */
function LogoField({ logo, onChange }: { logo: string | undefined; onChange: (logo: string | undefined) => void }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const accept = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError(t("sales.invoiceSettings.accept.message"));
    if (file.size > MAX_LOGO_BYTES) return setError(t("sales.invoiceSettings.accept.message2"));
    try {
      onChange(await scaledLogo(file));
      setError("");
    } catch {
      setError(t("sales.invoiceSettings.accept.read"));
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void accept(e.dataTransfer.files[0]);
  };

  const notes: ReactNode[] = [t("sales.invoiceSettings.notes.message")];

  return (
    <div className="flex flex-col gap-4">
      <ul className="m-0 flex flex-col gap-1 pl-5 text-sm text-muted-foreground">
        {notes.map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ul>
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-transparent p-6 text-muted-foreground transition-colors duration-150 hover:bg-muted",
            dragging ? "border-primary bg-primary-soft text-primary" : "border-border",
          )}
        >
          <ImageUp className="size-6" strokeWidth={1.6} aria-hidden="true" />
          <span className="font-medium text-foreground max-lg:hidden">
            {t("sales.invoiceSettings.logoField.message")}
          </span>
          <span className="font-medium text-foreground lg:hidden">{t("sales.invoiceSettings.logoField.message2")}</span>
          <span className="text-xs">{t("sales.invoiceSettings.logoField.message3")}</span>
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            void accept(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="flex flex-col gap-3 rounded-xl bg-muted p-4">
          <span className="field-label">{t("sales.invoiceSettings.logoField.message4")}</span>
          {logo ? (
            <>
              <img
                src={logo}
                alt={t("sales.invoiceSettings.logoField.alt")}
                className="max-h-24 max-w-full self-start object-contain"
              />
              <Button variant="secondary" size="sm" className="self-start" onClick={() => onChange(undefined)}>
                <Trash2 aria-hidden="true" />
                {t("sales.invoiceSettings.logoField.action")}
              </Button>
            </>
          ) : (
            <span className="text-sm">{t("sales.invoiceSettings.logoField.message5")}</span>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="m-0 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** The image as a PNG data URL, scaled down to fit LOGO_MAX_SIZE. */
async function scaledLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { width, height } = fitWithin({ width: image.naturalWidth, height: image.naturalHeight }, LOGO_MAX_SIZE);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const context = canvas.getContext("2d");
    if (!context || !width || !height) throw new Error(t("sales.invoiceSettings.scaledLogo.message"));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
