import { useTranslation } from "react-i18next";
import type { ContactSettings } from "@cuentalibre/contracts";
import { Input } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import {
  DEFAULT_CUSTOM_FIELD_NAMES,
  contactSettingsStore,
  useContactSettings,
} from "@/features/contacts/contact-settings-store";
import { Field, Section } from "@/features/sales/form-fields";
import { SaveButton, SettingsHeader, useDraft } from "./settings-parts";
import { Page } from "@/components/page";

/** Options for clients and suppliers: the names of the two free fields. */
export function ContactSettingsPage() {
  const { t } = useTranslation();
  const saved = useContactSettings();
  const { draft, set, dirty, justSaved, markSaved } = useDraft<ContactSettings>(saved);
  const setName = (index: 0 | 1, value: string) =>
    set(
      "customFieldNames",
      (index === 0 ? [value, draft.customFieldNames[1]] : [draft.customFieldNames[0], value]) as [string, string],
    );

  const save = () => {
    contactSettingsStore.update({
      ...draft,
      customFieldNames: [draft.customFieldNames[0].trim(), draft.customFieldNames[1].trim()],
    });
    markSaved();
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("settings.contactSettings.contactSettingsPage.clientsSuppliers")}
          description={t("settings.contactSettings.contactSettingsPage.clients")}
        >
          <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} />
        </SettingsHeader>

        <Section title={t("settings.contactSettings.contactSettingsPage.fields")} index={0}>
          <div className="flex max-w-3xl flex-col gap-2 text-muted-foreground">
            <p className="m-0">{t("settings.contactSettings.contactSettingsPage.fieldsClient")}</p>
            <p className="m-0">{t("settings.contactSettings.contactSettingsPage.sample")}</p>
          </div>
          <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
            {([0, 1] as const).map((i) => (
              <Field key={i} label={t("settings.contactSettings.contactSettingsPage.nameField", { value: i + 1 })}>
                {(p) => (
                  <Input
                    {...p}
                    value={draft.customFieldNames[i]}
                    placeholder={DEFAULT_CUSTOM_FIELD_NAMES[i]}
                    maxLength={40}
                    onChange={(e) => setName(i, e.target.value)}
                  />
                )}
              </Field>
            ))}
          </div>
        </Section>
        <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} bottom />
      </Page>
    </TooltipProvider>
  );
}
