import { t } from "@/i18n";
import { useTranslation, Trans } from "react-i18next";
import { Link } from "react-router";
import type { DocumentKind } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Textarea } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { Page } from "@/components/page";
import { SaveButton, SettingsHeader, UnsavedChangesGuard, useDraft } from "@/features/settings/settings-parts";
import { INVOICE_SETTINGS_PATH } from "@/features/settings/settings-model";
import { DefaultMark, LookFields } from "./document-look";
import { CheckField, Field, Section } from "./form-fields";
import { documentSettingsStore, useDocumentSettings } from "./invoice-settings";
import { KINDS } from "./sales-model";

/** Wording that changes between drafts, quotes and delivery notes. */
const COPY: Record<
  DocumentKind,
  { title: string; plural: string; one: string; all: string; template: string; footer: string }
> = {
  draft: {
    get title() {
      return t("sales.documentSettings.copy.draftTitle");
    },
    get plural() {
      return t("sales.documentSettings.copy.draftPlural");
    },
    get one() {
      return t("sales.documentSettings.copy.draftOne");
    },
    get all() {
      return t("sales.documentSettings.copy.draftAll");
    },
    get template() {
      return t("sales.documentSettings.copy.draftTemplate");
    },
    get footer() {
      return t("sales.documentSettings.copy.draftFooter");
    },
  },
  quote: {
    get title() {
      return t("sales.documentSettings.copy.quoteTitle");
    },
    get plural() {
      return t("sales.documentSettings.copy.quotePlural");
    },
    get one() {
      return t("sales.documentSettings.copy.quoteOne");
    },
    get all() {
      return t("sales.documentSettings.copy.quoteAll");
    },
    get template() {
      return t("sales.documentSettings.copy.quoteTemplate");
    },
    get footer() {
      return t("sales.documentSettings.copy.quoteFooter");
    },
  },
  deliveryNote: {
    get title() {
      return t("sales.documentSettings.copy.deliveryNoteTitle");
    },
    get plural() {
      return t("sales.documentSettings.copy.deliveryNotePlural");
    },
    get one() {
      return t("sales.documentSettings.copy.deliveryNoteOne");
    },
    get all() {
      return t("sales.documentSettings.copy.deliveryNoteAll");
    },
    get template() {
      return t("sales.documentSettings.copy.deliveryNoteTemplate");
    },
    get footer() {
      return t("sales.documentSettings.copy.deliveryNoteFooter");
    },
  },
};

/** Settings of drafts, quotes or delivery notes: series, PDF look, footer and invoicing. Changes apply on save. */
export function DocumentSettingsPage({ kind }: { kind: DocumentKind }) {
  const { t } = useTranslation();
  const saved = useDocumentSettings(kind);
  const { draft, setDraft, set, dirty, justSaved, markSaved } = useDraft(saved);
  const copy = COPY[kind];
  const config = KINDS[kind];
  const save = () => {
    documentSettingsStore.update(kind, draft);
    markSaved();
  };
  let index = 0;

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader title={copy.title}>
          <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} />
        </SettingsHeader>
        <UnsavedChangesGuard dirty={dirty} />

        <Section title={t("sales.documentSettings.documentSettingsPage.systemNumbering")} index={index++}>
          <div className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2.5 md:hidden">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">{config.seriesLabel}</span>
              <Badge tone="primary">{t("sales.documentSettings.documentSettingsPage.default")}</Badge>
            </span>
            <span className="text-sm text-muted-foreground tabular-nums">
              {t("sales.documentSettings.documentSettingsPage.message", { numberPrefix: config.numberPrefix })}
            </span>
          </div>
          <div className="relative overflow-x-auto rounded-lg border border-border max-md:hidden">
            <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
              <thead className="text-xs text-foreground">
                <tr>
                  {[
                    t("common.status"),
                    t("common.name"),
                    t("sales.documentSettings.documentSettingsPage.default"),
                    t("sales.documentSettings.documentSettingsPage.message2"),
                  ].map((h) => (
                    <th
                      key={h}
                      scope="col"
                      className="border-l border-border px-3 py-2.5 font-semibold first:border-l-0"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-divider">
                  <td className="border-l border-border px-3 py-2.5 first:border-l-0">
                    <Badge tone="success">{t("sales.documentSettings.documentSettingsPage.badge")}</Badge>
                  </td>
                  <td className="border-l border-border px-3 py-2.5 font-medium first:border-l-0">
                    {config.seriesLabel}
                  </td>
                  <td className="border-l border-border px-3 py-2.5 first:border-l-0">
                    <DefaultMark />
                  </td>
                  <td className="border-l border-border px-3 py-2.5 tabular-nums first:border-l-0">
                    {t("sales.documentSettings.documentSettingsPage.message", { numberPrefix: config.numberPrefix })}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Section>

        <Section title={copy.template} index={index++}>
          <LookFields kind={kind} look={draft} onChange={(changes) => setDraft((d) => ({ ...d, ...changes }))} />

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <CheckField
                label={t("sales.documentSettings.documentSettingsPage.unitsProduct")}
                help={t("sales.documentSettings.documentSettingsPage.unitHelp")}
                checked={draft.showProductUnits}
                onChange={(v) => set("showProductUnits", v)}
              />
              <CheckField
                label={t("sales.documentSettings.documentSettingsPage.datesService")}
                checked={draft.showServicePeriod}
                onChange={(v) => set("showServicePeriod", v)}
              />
              <CheckField
                label={t("sales.documentSettings.documentSettingsPage.productsServices")}
                help={t("sales.documentSettings.documentSettingsPage.withoutHelp")}
                checked={draft.showPrices}
                onChange={(v) => set("showPrices", v)}
              />
              <CheckField
                label={t("sales.documentSettings.documentSettingsPage.noteTitles")}
                checked={draft.hideNoteTitles}
                onChange={(v) => set("hideNoteTitles", v)}
              />
            </div>
            {kind !== "deliveryNote" && (
              <div className="flex flex-col gap-4">
                <CheckField
                  label={t("sales.documentSettings.documentSettingsPage.taxes")}
                  help={t("sales.documentSettings.documentSettingsPage.withoutTaxesHelp")}
                  checked={draft.showTaxes}
                  onChange={(v) => set("showTaxes", v)}
                />
                <div className="pl-7.5">
                  <CheckField
                    label={t("sales.documentSettings.documentSettingsPage.taxesAmount")}
                    checked={draft.hideZeroTaxes}
                    disabled={!draft.showTaxes}
                    onChange={(v) => set("hideZeroTaxes", v)}
                  />
                </div>
              </div>
            )}
          </div>
        </Section>

        <Section
          title={t("sales.documentSettings.documentSettingsPage.title", { plural: copy.plural })}
          index={index++}
        >
          <p className="m-0 max-w-3xl text-muted-foreground">
            <Trans
              t={t}
              i18nKey={
                kind === "draft"
                  ? "sales.documentSettings.documentSettingsPage.draftLogo"
                  : kind === "deliveryNote"
                    ? "sales.documentSettings.documentSettingsPage.deliveryNoteLogo"
                    : "sales.documentSettings.documentSettingsPage.quoteLogo"
              }
              components={{
                settings: (
                  <Link to={`${INVOICE_SETTINGS_PATH}#logotipo`} className="font-medium text-primary underline" />
                ),
              }}
            />
          </p>
        </Section>

        <Section title={copy.footer} index={index++}>
          <Field
            label={t("sales.documentSettings.documentSettingsPage.label", { all: copy.all })}
            hint={t("sales.documentSettings.documentSettingsPage.hint", {
              value:
                kind === "draft"
                  ? t("sales.documentSettings.documentSettingsPage.ofDraft")
                  : t("sales.documentSettings.documentSettingsPage.ofDocument", { noun: copy.one }),
            })}
          >
            {(p) => <Textarea {...p} rows={3} value={draft.footer} onChange={(e) => set("footer", e.target.value)} />}
          </Field>
        </Section>

        {kind === "deliveryNote" && (
          <Section title={t("sales.documentSettings.documentSettingsPage.title2")} index={index++}>
            <CheckField
              label={t("sales.documentSettings.documentSettingsPage.convertInvoices")}
              checked={draft.keepLinesOnInvoice}
              onChange={(v) => set("keepLinesOnInvoice", v)}
            />
            <ul className="m-0 flex max-w-3xl flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              <li>{t("sales.documentSettings.documentSettingsPage.conceptDescription")}</li>
              <li>{t("sales.documentSettings.documentSettingsPage.lineTypeTax")}</li>
            </ul>
          </Section>
        )}
        <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} bottom />
      </Page>
    </TooltipProvider>
  );
}
