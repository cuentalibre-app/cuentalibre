import { DeclarationSection } from "./declaration-section";
import { ActivationSection } from "./activation-section";
import { useTranslation, Trans } from "react-i18next";
import { useState } from "react";
import { Link } from "react-router";
import { normalizeTaxId } from "@cuentalibre/core";
import type { BusinessProfile } from "@cuentalibre/contracts";
import { Input } from "@cuentalibre/ui/components/input";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { AddressFields } from "@/features/contacts/contact-fields";
import { Field, Section } from "@/features/sales/form-fields";
import { SaveButton, SettingsHeader, useDraft } from "./settings-parts";
import {
  addressLine,
  BUSINESS_KINDS,
  businessName,
  fullName,
  INVOICE_SETTINGS_PATH,
  profileErrors,
} from "./settings-model";
import { settingsStore, useSettings } from "./settings-store";
import { CertificateSection } from "./certificate-section";
import { Page } from "@/components/page";

/** How the issuer block of an invoice will look with the current draft. */
function InvoicePreview({ profile }: { profile: BusinessProfile }) {
  const { t } = useTranslation();
  const lines = [
    profile.taxId.trim() && t("settings.business.lines.taxId", { normalizeTaxId: normalizeTaxId(profile.taxId) }),
    addressLine(profile),
    profile.province.trim() && profile.province !== profile.city ? profile.province : "",
    [profile.email, profile.phone]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(" · "),
    profile.website.trim(),
  ].filter(Boolean);
  return (
    <aside
      aria-label={t("settings.business.invoicePreview.viewInvoice")}
      className="flex animate-rise-in flex-col gap-3 surface p-5 lg:sticky lg:top-6"
    >
      <span className="text-sm font-semibold">{t("settings.business.invoicePreview.invoices")}</span>
      <div className="flex flex-col gap-1 rounded-lg bg-muted px-4 py-3.5">
        <span className="text-2xs text-muted-foreground">{t("settings.business.invoicePreview.message")}</span>
        <span className="font-semibold">
          {businessName(profile) || t("settings.business.invoicePreview.withoutName")}
        </span>
        {lines.map((line) => (
          <span key={line} className="text-sm text-muted-foreground">
            {line}
          </span>
        ))}
      </div>
      <p className="m-0 text-sm text-muted-foreground">
        <Trans
          t={t}
          i18nKey="settings.business.invoicePreview.template"
          components={{
            action: (
              <Link
                to={INVOICE_SETTINGS_PATH}
                className="font-medium text-primary no-underline hover:text-primary-hover"
              />
            ),
          }}
        />
      </p>
    </aside>
  );
}

export function BusinessPage() {
  const { t } = useTranslation();
  const [revision, refresh] = useState(0);
  const saved = useSettings().profile;
  const { draft, set, dirty, justSaved, markSaved } = useDraft(saved);
  const [showErrors, setShowErrors] = useState(false);
  const errors = profileErrors(draft);
  const visible = showErrors ? errors : {};

  const save = () => {
    if (Object.keys(errors).length > 0) {
      setShowErrors(true);
      return;
    }
    settingsStore.updateProfile({ ...draft, taxId: normalizeTaxId(draft.taxId) });
    setShowErrors(false);
    markSaved();
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("settings.business.businessPage.detailsBusiness")}
          description={t("settings.business.businessPage.details")}
        >
          <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} />
        </SettingsHeader>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
          <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
            <Section title={t("settings.business.businessPage.details2")} index={0}>
              <SegmentedControl
                label={t("settings.business.businessPage.typeBusiness")}
                value={draft.kind}
                onChange={(kind) => set("kind", kind)}
                options={BUSINESS_KINDS}
                className="self-start"
              />
              <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                <Field
                  label={draft.kind === "company" ? t("settings.business.businessPage.label") : t("common.taxId")}
                  required
                  error={visible.taxId}
                  help={t("settings.business.businessPage.help")}
                >
                  {(p) => (
                    <Input
                      {...p}
                      value={draft.taxId}
                      autoComplete="off"
                      spellCheck={false}
                      onChange={(e) => set("taxId", e.target.value)}
                      className="uppercase tabular-nums"
                    />
                  )}
                </Field>
                {draft.kind === "company" && (
                  <Field label={t("settings.business.businessPage.legal")} required error={visible.legalName}>
                    {(p) => (
                      <Input
                        {...p}
                        value={draft.legalName}
                        autoComplete="organization"
                        onChange={(e) => set("legalName", e.target.value)}
                      />
                    )}
                  </Field>
                )}
              </div>
              {draft.kind === "selfEmployed" && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label={t("common.name")} required error={visible.firstName}>
                    {(p) => (
                      <Input
                        {...p}
                        value={draft.firstName}
                        autoComplete="given-name"
                        onChange={(e) => set("firstName", e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label={t("settings.business.businessPage.label2")} required error={visible.lastName}>
                    {(p) => (
                      <Input
                        {...p}
                        value={draft.lastName}
                        autoComplete="family-name"
                        onChange={(e) => set("lastName", e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label={t("settings.business.businessPage.label3")}>
                    {(p) => (
                      <Input
                        {...p}
                        value={draft.secondLastName}
                        onChange={(e) => set("secondLastName", e.target.value)}
                      />
                    )}
                  </Field>
                </div>
              )}
              <Field
                label={t("settings.business.businessPage.nameInvoices")}
                hint={t("settings.business.businessPage.nameHint")}
              >
                {(p) => (
                  <Input
                    {...p}
                    value={draft.tradeName}
                    placeholder={fullName(draft)}
                    onChange={(e) => set("tradeName", e.target.value)}
                  />
                )}
              </Field>
            </Section>

            <Section title={t("settings.business.businessPage.address")} index={1}>
              <AddressFields draft={draft} set={(key, value) => set(key, value)} />
            </Section>

            <Section title={t("settings.business.businessPage.contact")} index={2}>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t("common.email")} error={visible.email}>
                  {(p) => (
                    <Input
                      {...p}
                      type="email"
                      value={draft.email}
                      autoComplete="email"
                      onChange={(e) => set("email", e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t("common.phone")}>
                  {(p) => (
                    <Input
                      {...p}
                      type="tel"
                      value={draft.phone}
                      autoComplete="tel"
                      onChange={(e) => set("phone", e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t("settings.business.businessPage.label4")}>
                  {(p) => (
                    <Input
                      {...p}
                      value={draft.website}
                      autoComplete="url"
                      inputMode="url"
                      onChange={(e) => set("website", e.target.value)}
                    />
                  )}
                </Field>
              </div>
            </Section>
            <CertificateSection dirty={dirty} />
            <ActivationSection key={revision} dirty={dirty} />
            <DeclarationSection onSigned={() => refresh((r) => r + 1)} />
          </div>

          <InvoicePreview profile={draft} />
        </div>
        <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} bottom />
      </Page>
    </TooltipProvider>
  );
}
