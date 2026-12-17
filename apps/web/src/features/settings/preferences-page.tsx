import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useId } from "react";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { Section } from "@/features/sales/form-fields";
import type { ListFilterDefaults, ListPreferences } from "@cuentalibre/contracts";
import { RadioOption } from "@/features/transfer/transfer-parts";
import { SaveButton, SettingsHeader, useDraft } from "./settings-parts";
import { userStore, useUserSettings } from "./user-store";
import { Page } from "@/components/page";

const LISTS: { kind: keyof ListPreferences; title: string; plural: string }[] = [
  {
    kind: "deliveryNote",
    get title() {
      return t("settings.preferences.lists.filterDefault");
    },
    get plural() {
      return t("settings.preferences.lists.plural");
    },
  },
  {
    kind: "quote",
    get title() {
      return t("settings.preferences.lists.filterDefault2");
    },
    get plural() {
      return t("settings.preferences.lists.quotes");
    },
  },
];

/** Default filters of the quote and delivery note lists, saved with the user's own settings. */
export function PreferencesPage() {
  const { t } = useTranslation();
  const saved = useUserSettings().lists;
  const { draft, set, dirty, justSaved, markSaved } = useDraft(saved);
  const save = () => {
    userStore.updateListPreferences(draft);
    markSaved();
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("settings.preferences.preferencesPage.filters")}
          description={t("settings.preferences.preferencesPage.filtersQuotes")}
        >
          <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} />
        </SettingsHeader>

        {LISTS.map((list, index) => (
          <Section key={list.kind} title={list.title} index={index}>
            <FilterChoices
              plural={list.plural}
              value={draft[list.kind]}
              onChange={(changes) => set(list.kind, { ...draft[list.kind], ...changes })}
            />
          </Section>
        ))}
        <SaveButton dirty={dirty} justSaved={justSaved} onSave={save} bottom />
      </Page>
    </TooltipProvider>
  );
}

function FilterChoices({
  plural,
  value,
  onChange,
}: {
  plural: string;
  value: ListFilterDefaults;
  onChange: (changes: Partial<ListFilterDefaults>) => void;
}) {
  const { t } = useTranslation();
  const name = useId();
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-3 p-0 field-label">{t("settings.preferences.filterChoices.status")}</legend>
        <RadioOption
          name={`${name}-status`}
          checked={value.status === "all"}
          label={t("settings.preferences.filterChoices.label")}
          help={t("settings.preferences.filterChoices.filterStatusHelp")}
          onChange={() => onChange({ status: "all" })}
        />
        <RadioOption
          name={`${name}-status`}
          checked={value.status === "open"}
          label={t("settings.preferences.filterChoices.pending", { plural })}
          help={t("settings.preferences.filterChoices.help", { plural })}
          onChange={() => onChange({ status: "open" })}
        />
      </fieldset>
      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-3 p-0 field-label">{t("settings.preferences.filterChoices.date")}</legend>
        <RadioOption
          name={`${name}-date`}
          checked={value.date === "all"}
          label={t("settings.preferences.filterChoices.label")}
          help={t("settings.preferences.filterChoices.periodHelp")}
          onChange={() => onChange({ date: "all" })}
        />
        <RadioOption
          name={`${name}-date`}
          checked={value.date === "month"}
          label={t("settings.preferences.filterChoices.month", { plural })}
          help={t("settings.preferences.filterChoices.removeFilterListHelp")}
          onChange={() => onChange({ date: "month" })}
        />
      </fieldset>
    </div>
  );
}
