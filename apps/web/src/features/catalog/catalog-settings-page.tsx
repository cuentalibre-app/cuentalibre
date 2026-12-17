import { useTranslation } from "react-i18next";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "react-router";
import { Trash2 } from "lucide-react";
import type { CatalogSettings } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Checkbox, Input } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { CheckField, Field, GroupedSelect } from "@/features/sales/form-fields";
import { Page, WithHelpTip } from "@/components/page";
import { ConfirmDialog, SaveButton, SettingsHeader, useDraft } from "@/features/settings/settings-parts";
import { RadioOption } from "@/features/transfer/transfer-parts";
import { formatDecimalInput, parseDecimal } from "@/lib/format";
import { RULE_OPTIONS } from "./catalog-model";
import { catalogStore, useCatalog } from "./catalog-store";

function Card({
  id,
  title,
  description,
  index,
  children,
}: {
  id?: string;
  title: string;
  /** Explanation behind a help icon beside the title. */
  description?: ReactNode;
  index: number;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="flex animate-rise-in scroll-mt-6 flex-col gap-4 surface p-5 text-card-foreground"
      style={{ "--i": index } as CSSProperties}
    >
      <h2 className="m-0 text-lg font-semibold tracking-tight">
        {description ? <WithHelpTip text={title} help={description} /> : title}
      </h2>
      {children}
    </section>
  );
}

export function CatalogSettingsPage() {
  const { t } = useTranslation();
  const { settings, products, families } = useCatalog();
  const { hash } = useLocation();
  const { draft, setDraft, set, dirty, justSaved, markSaved } = useDraft<CatalogSettings>(settings);
  const [minUnits, setMinUnits] = useState(() => formatDecimalInput(settings.defaults.alarm?.minUnits ?? 0));
  const [withFamilies, setWithFamilies] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  const setRule = <K extends keyof CatalogSettings["rules"]>(key: K, value: CatalogSettings["rules"][K]) =>
    set("rules", { ...draft.rules, [key]: value });
  const setDefaults = (changes: Partial<CatalogSettings["defaults"]>) =>
    set("defaults", { ...draft.defaults, ...changes });

  const minDirty = (parseDecimal(minUnits) ?? 0) !== (settings.defaults.alarm?.minUnits ?? 0);

  const save = () => {
    const next: CatalogSettings = {
      ...draft,
      customFieldNames: draft.customFieldNames.map(
        (n, i) => n.trim() || t("catalog.catalogSettings.customField", { number: i + 1 }),
      ) as CatalogSettings["customFieldNames"],
      defaults: {
        ...draft.defaults,
        alarm: { minUnits: parseDecimal(minUnits) ?? 0 },
      },
    };
    catalogStore.updateSettings(next);
    setDraft(next);
    markSaved();
  };

  const saveProps = { dirty: dirty || minDirty, justSaved, onSave: save };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("catalog.catalogSettings.catalogSettingsPage.settings")}
          description={t("catalog.catalogSettings.catalogSettingsPage.fieldsProducts")}
        >
          <SaveButton {...saveProps} />
        </SettingsHeader>

        <Card
          index={1}
          title={t("catalog.catalogSettings.catalogSettingsPage.fields")}
          description={t("catalog.catalogSettings.catalogSettingsPage.fields2")}
        >
          <div className="grid gap-4 sm:grid-cols-2 @5xl:grid-cols-4">
            {draft.customFieldNames.map((name, i) => (
              <Field key={i} label={t("catalog.catalogSettings.catalogSettingsPage.nameField", { value: i + 1 })}>
                {(p) => (
                  <Input
                    {...p}
                    value={name}
                    onChange={(e) => {
                      const names = [...draft.customFieldNames] as CatalogSettings["customFieldNames"];
                      names[i] = e.target.value;
                      set("customFieldNames", names);
                    }}
                  />
                )}
              </Field>
            ))}
          </div>
        </Card>

        <Card
          index={2}
          title={t("catalog.catalogSettings.catalogSettingsPage.productsInvoicesQuotes")}
          description={t("catalog.catalogSettings.catalogSettingsPage.product")}
        >
          <div className="flex flex-col gap-3">
            <RadioOption
              name="concept-text"
              checked={draft.conceptText === "name"}
              label={t("catalog.catalogSettings.catalogSettingsPage.copyNameProduct")}
              onChange={() => set("conceptText", "name")}
            />
            <RadioOption
              name="concept-text"
              checked={draft.conceptText === "codeAndName"}
              label={t("catalog.catalogSettings.catalogSettingsPage.copyCodeName")}
              help={t("catalog.catalogSettings.catalogSettingsPage.sampleHelp")}
              onChange={() => set("conceptText", "codeAndName")}
            />
          </div>
          <div className="border-t border-divider pt-4">
            <CheckField
              label={t("catalog.catalogSettings.catalogSettingsPage.copyDescriptionProduct")}
              checked={draft.copyDescription}
              onChange={(v) => set("copyDescription", v)}
            />
          </div>
        </Card>

        <Card
          index={3}
          title={t("catalog.catalogSettings.catalogSettingsPage.stock")}
          description={t("catalog.catalogSettings.catalogSettingsPage.stock2")}
        >
          <div className="grid max-w-3xl gap-4 md:grid-cols-2">
            <Field label={t("catalog.catalogSettings.catalogSettingsPage.stockInvoices")}>
              {(p) => (
                <GroupedSelect
                  {...p}
                  value={draft.rules.invoices}
                  onChange={(v) => setRule("invoices", v as CatalogSettings["rules"]["invoices"])}
                  groups={[{ options: RULE_OPTIONS.invoices }]}
                />
              )}
            </Field>
            <Field label={t("catalog.catalogSettings.catalogSettingsPage.stock3")}>
              {(p) => (
                <GroupedSelect
                  {...p}
                  value={draft.rules.deliveryNotes}
                  onChange={(v) => setRule("deliveryNotes", v as CatalogSettings["rules"]["deliveryNotes"])}
                  groups={[{ options: RULE_OPTIONS.deliveryNotes }]}
                />
              )}
            </Field>
          </div>

          <div className="flex flex-col gap-3 border-t border-divider pt-4">
            <h3 className="m-0 text-sm font-semibold">
              <WithHelpTip
                text={t("catalog.catalogSettings.catalogSettingsPage.default")}
                help={t("catalog.catalogSettings.catalogSettingsPage.productsImportsWithoutHelp")}
              />
            </h3>
            <CheckField
              label={t("catalog.catalogSettings.catalogSettingsPage.stock4")}
              checked={draft.defaults.enabled}
              onChange={(v) => setDefaults({ enabled: v })}
            />
            {draft.defaults.enabled && (
              <div className="flex animate-fade-in flex-col gap-3 pl-7">
                <CheckField
                  label={t("catalog.catalogSettings.catalogSettingsPage.withoutStock")}
                  checked={draft.defaults.allowWithoutStock}
                  onChange={(v) => setDefaults({ allowWithoutStock: v })}
                />
                <CheckField
                  label={t("catalog.catalogSettings.catalogSettingsPage.stock5")}
                  checked={draft.defaults.alarmOn}
                  onChange={(v) => setDefaults({ alarmOn: v })}
                />
                {draft.defaults.alarmOn && (
                  <div className="flex animate-fade-in flex-col gap-3 pl-7">
                    <Field label={t("catalog.catalogSettings.catalogSettingsPage.label")} className="max-w-xs">
                      {(p) => (
                        <div className="flex items-center gap-2">
                          <Input
                            {...p}
                            inputMode="decimal"
                            value={minUnits}
                            onChange={(e) => setMinUnits(e.target.value)}
                            className="text-right amount"
                          />
                          <span className="text-sm text-muted-foreground">
                            {t("catalog.catalogSettings.catalogSettingsPage.units")}
                          </span>
                        </div>
                      )}
                    </Field>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>

        <SaveButton {...saveProps} bottom />

        <Card
          id="borrar-catalogo"
          index={4}
          title={t("catalog.catalogSettings.catalogSettingsPage.title")}
          description={t("catalog.catalogSettings.catalogSettingsPage.sample")}
        >
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
            <Checkbox checked={withFamilies} onChange={(e) => setWithFamilies(e.target.checked)} />
            {t("catalog.catalogSettings.catalogSettingsPage.families")}
          </label>
          <Button
            variant="destructive"
            className="self-start"
            disabled={products.length === 0 && (!withFamilies || families.length === 0)}
            onClick={() => setConfirming(true)}
          >
            <Trash2 strokeWidth={1.8} aria-hidden="true" />
            {t("catalog.catalogSettings.catalogSettingsPage.action")}
          </Button>
        </Card>
      </Page>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("catalog.catalogSettings.catalogSettingsPage.title2")}
        confirmLabel={t("catalog.catalogSettings.catalogSettingsPage.action")}
        danger
        onConfirm={() => catalogStore.clear(withFamilies)}
      >
        <p className="m-0">
          {t("catalog.catalogSettings.catalogSettingsPage.removeProducts", { count: products.length })}
          {withFamilies &&
            families.length > 0 &&
            t("catalog.catalogSettings.catalogSettingsPage.removeFamilies", { count: families.length })}
          {t("common.irreversible")}
        </p>
      </ConfirmDialog>
    </TooltipProvider>
  );
}
