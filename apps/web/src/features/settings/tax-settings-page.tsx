import { useTranslation, Trans } from "react-i18next";
import { useState, type CSSProperties } from "react";
import { buttonVariants } from "@cuentalibre/ui/components/button";
import { Link } from "react-router";
import { ArrowDown, ArrowUp, Info, Plus, Star, Trash2, TriangleAlert, UserPlus } from "lucide-react";
import { cents, newId } from "@cuentalibre/core";
import type { EconomicActivity, FiscalRegion, IncomeTaxMethod, TaxSetup, VatRegime } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { Input } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { ROLES } from "@/features/contacts/contacts-model";
import { contactsStore, useContacts } from "@/features/contacts/contacts-store";
import { Field, GroupedSelect, Section } from "@/features/sales/form-fields";
import { IconAction } from "@/features/sales/list-parts";
import { VAT_RATE_OPTIONS, WITHHOLDING_GROUPS } from "@/features/sales/sales-model";
import { formatEurosInput, parseEuros } from "@/lib/format";
import { ActivityPicker } from "./activity-picker";
import { ConfirmDialog, SaveButton, SettingsHeader, useDraft } from "./settings-parts";
import {
  ACTIVITY_TYPES,
  BUSINESS_PATH,
  INCOME_TAX_METHODS,
  REGIONS,
  unsupportedSetup,
  VAT_REGIMES,
} from "./settings-model";
import { InstallmentsSection } from "./installments-section";
import { settingsStore, useSettings } from "./settings-store";
import { Page } from "@/components/page";

function ActivityDialog({
  open,
  onOpenChange,
  existing,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing: EconomicActivity[];
  onAdd: (activity: EconomicActivity) => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>{t("settings.taxSettings.activityDialog.addActivity")}</DialogTitle>
        <DialogDescription>{t("settings.taxSettings.activityDialog.type")}</DialogDescription>
        {open && (
          <ActivityPicker
            existing={existing}
            onPick={(activity) => {
              onAdd(activity);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ActivitiesTable({
  activities,
  onChange,
}: {
  activities: EconomicActivity[];
  onChange: (activities: EconomicActivity[]) => void;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<EconomicActivity | null>(null);
  const move = (index: number, by: -1 | 1) => {
    const next = [...activities];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item!);
    onChange(next);
  };
  const typeLabel = (code: string) =>
    ACTIVITY_TYPES.flatMap((g) => g.options)
      .find((o) => o.value === code)
      ?.label.replace(/^\S+ - /, "") ?? code;

  const rowActions = (a: EconomicActivity, i: number) => (
    <span className="flex shrink-0 justify-end gap-0.5">
      <IconAction
        action={{
          label: t("settings.taxSettings.activitiesTable.moveUp"),
          icon: ArrowUp,
          run: i > 0 ? () => move(i, -1) : undefined,
        }}
      />
      <IconAction
        action={{
          label: t("settings.taxSettings.activitiesTable.moveDown"),
          icon: ArrowDown,
          run: i < activities.length - 1 ? () => move(i, 1) : undefined,
        }}
      />
      <IconAction action={{ label: t("common.delete"), icon: Trash2, run: () => setRemoving(a) }} />
    </span>
  );
  const principal = (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
      <Star className="size-3.5 fill-current" aria-hidden="true" />
      {t("settings.taxSettings.principal.message")}
    </span>
  );

  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-muted-foreground">
        <li>{t("settings.taxSettings.activitiesTable.message")}</li>
        <li>{t("settings.taxSettings.activitiesTable.activities")}</li>
        <li>{t("settings.taxSettings.activitiesTable.incomeExpenses")}</li>
      </ul>

      {activities.length === 0 ? (
        <p className="m-0 flex gap-2 rounded-xl bg-warning-soft px-3.5 py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          {t("settings.taxSettings.activitiesTable.activity")}
        </p>
      ) : (
        <>
          <ol className="m-0 flex list-none flex-col rounded-lg border border-border px-3 py-0 md:hidden">
            {activities.map((a, i) => (
              <li key={a.id} className="flex flex-col border-t border-divider py-1.5 first:border-t-0">
                <div className="flex items-center gap-2">
                  <span className="w-5 shrink-0 amount text-sm text-muted-foreground">{i + 1}</span>
                  {i === 0 && principal}
                  <span className="ml-auto">{rowActions(a, i)}</span>
                </div>
                <div className="flex flex-col gap-0.5 pb-1 pl-7 text-sm">
                  {(a.code || a.name) && (
                    <span>
                      {a.code && <span className="text-muted-foreground tabular-nums">{a.code}</span>} {a.name}
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    <span className="tabular-nums">{a.type}</span> {typeLabel(a.type)}
                  </span>
                </div>
              </li>
            ))}
          </ol>
          <div className="relative overflow-x-auto rounded-lg border border-border max-md:hidden">
            <table className="w-full min-w-[40rem] border-collapse text-sm">
              <thead>
                <tr className={table.headRow}>
                  <th scope="col" className={table.th}>
                    {t("settings.taxSettings.activitiesTable.message2")}
                  </th>
                  <th scope="col" className={table.th}>
                    {t("settings.taxSettings.activitiesTable.type")}
                  </th>
                  <th scope="col" className={table.th}>
                    {t("settings.taxSettings.activitiesTable.message3")}
                  </th>
                  <th scope="col" className={cn(table.th, "w-0 text-right")}>
                    <span className="sr-only">{t("settings.taxSettings.activitiesTable.operations")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {activities.map((a, i) => (
                  <tr key={a.id} className={cn(table.row, "animate-row-in")} style={{ "--i": i } as CSSProperties}>
                    <td className={cn(table.td, "whitespace-nowrap")}>
                      <span className="inline-flex items-center gap-2">
                        <span className="amount">{i + 1}</span>
                        {i === 0 && principal}
                      </span>
                    </td>
                    <td className={table.td}>
                      <span className="text-muted-foreground tabular-nums">{a.type}</span> {typeLabel(a.type)}
                    </td>
                    <td className={table.td}>
                      {a.code && <span className="text-muted-foreground tabular-nums">{a.code}</span>} {a.name}
                    </td>
                    <td className={cn(table.td, "whitespace-nowrap")}>{rowActions(a, i)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <Button variant="secondary" className="self-start" onClick={() => setAdding(true)}>
        <Plus aria-hidden="true" />
        {t("settings.taxSettings.activitiesTable.addActivity")}
      </Button>

      <ActivityDialog
        open={adding}
        onOpenChange={setAdding}
        existing={activities}
        onAdd={(a) => onChange([...activities, a])}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("settings.taxSettings.activitiesTable.deleteActivity")}
        confirmLabel={t("common.delete")}
        danger
        onConfirm={() => onChange(activities.filter((a) => a.id !== removing?.id))}
      >
        <p className="m-0">
          {removing?.code
            ? t("settings.taxSettings.activitiesTable.removeActivityCode", { code: removing.code, name: removing.name })
            : t("settings.taxSettings.activitiesTable.removeActivity", { name: removing?.name })}
        </p>
      </ConfirmDialog>
    </>
  );
}

/** "Clientes varios": one client for every sale to an unidentified customer. */
function VariousClients({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { t } = useTranslation();
  const clients = useContacts("client");
  const existing = clients.find((c) => c.variousClients);
  const NONE = "none";

  return (
    <>
      <p className="m-0 flex max-w-3xl gap-2 rounded-xl bg-primary-soft px-3.5 py-3 text-sm text-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        {t("settings.taxSettings.variousClients.salesClientsWithout")}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("settings.taxSettings.variousClients.clientClients")} className="w-full max-w-sm">
          {(p) => (
            <GroupedSelect
              {...p}
              value={value ?? NONE}
              onChange={(v) => onChange(v === NONE ? null : v)}
              groups={[
                { options: [{ value: NONE, label: t("settings.taxSettings.taxSettingsPage.unselected") }] },
                {
                  label: t("navigation.labels.clients"),
                  options: clients.map((c) => ({ value: c.id, label: c.name })),
                },
              ]}
            />
          )}
        </Field>
        {!existing && (
          <Button
            variant="secondary"
            onClick={() => {
              const id = newId();
              contactsStore.add("client", {
                id,
                name: t("settings.taxSettings.taxSettingsPage.variousClients"),
                taxId: "",
                variousClients: true,
              });
              onChange(id);
            }}
          >
            <UserPlus aria-hidden="true" />
            {t("settings.taxSettings.variousClients.createClientClients")}
          </Button>
        )}
      </div>
      {value && (
        <Link
          to={`${ROLES.client.path}/${value}`}
          className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "self-start no-underline")}
        >
          {t("settings.taxSettings.variousClients.viewClient")}
        </Link>
      )}
    </>
  );
}

export function TaxSettingsPage() {
  const { t } = useTranslation();
  const { tax: saved, profile } = useSettings();
  const { draft, set, dirty, justSaved, markSaved } = useDraft<TaxSetup>(saved);
  const [fee, setFee] = useState(formatEurosInput(saved.socialSecurityFee));
  const parsedFee = parseEuros(fee);
  const feeError = parsedFee === null || parsedFee < 0 ? t("settings.taxSettings.feeError.enterAmount") : undefined;
  const notes = unsupportedSetup(draft);

  const save = () => {
    if (feeError) return;
    settingsStore.updateTax(draft);
    markSaved();
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("navigation.labels.taxes")}
          description={t("settings.taxSettings.taxSettingsPage.regimeForms")}
        >
          <SaveButton dirty={dirty && !feeError} justSaved={justSaved} onSave={save} />
        </SettingsHeader>

        <Section title={t("settings.taxSettings.taxSettingsPage.regime")} index={0}>
          <p className="m-0 text-sm text-muted-foreground">
            <Trans
              t={t}
              i18nKey="settings.taxSettings.taxSettingsPage.changeType"
              values={{
                value: t(
                  `settings.taxSettings.taxSettingsPage.${profile.kind === "company" ? "company" : "selfEmployed"}`,
                ),
              }}
              components={{
                span: <span className="font-medium text-foreground" />,
                action: (
                  <Link to={BUSINESS_PATH} className="font-medium text-primary no-underline hover:text-primary-hover" />
                ),
              }}
            />
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label={t("settings.taxSettings.taxSettingsPage.region")}>
              {(p) => (
                <GroupedSelect
                  {...p}
                  value={draft.region}
                  onChange={(v) => set("region", v as FiscalRegion)}
                  groups={[{ options: REGIONS }]}
                />
              )}
            </Field>
            <Field
              label={t("settings.taxSettings.taxSettingsPage.method")}
              help={t("settings.taxSettings.taxSettingsPage.incomeHelp")}
            >
              {(p) => (
                <GroupedSelect
                  {...p}
                  value={draft.incomeTaxMethod}
                  onChange={(v) => set("incomeTaxMethod", v as IncomeTaxMethod)}
                  groups={[{ options: INCOME_TAX_METHODS }]}
                />
              )}
            </Field>
            <Field label={t("settings.taxSettings.taxSettingsPage.regimeVat")}>
              {(p) => (
                <GroupedSelect
                  {...p}
                  value={draft.vatRegime}
                  onChange={(v) => set("vatRegime", v as VatRegime)}
                  groups={[{ options: VAT_REGIMES }]}
                />
              )}
            </Field>
          </div>
          {notes.length > 0 && (
            <div role="note" className="flex gap-2 rounded-xl bg-warning-soft px-3.5 py-3 text-sm">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <span className="font-medium">{t("settings.taxSettings.taxSettingsPage.forms")}</span>
                {notes.map((n) => (
                  <span key={n} className="text-muted-foreground">
                    {n}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Section>

        {profile.kind === "selfEmployed" && draft.incomeTaxMethod !== "modules" && (
          <InstallmentsSection value={draft.installments} onChange={(v) => set("installments", v)} />
        )}

        <Section title={t("settings.taxSettings.taxSettingsPage.activities")} index={1}>
          <ActivitiesTable activities={draft.activities} onChange={(a) => set("activities", a)} />
        </Section>

        <Section title={t("settings.taxSettings.taxSettingsPage.defaultInvoices")} index={2}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={t("settings.taxSettings.taxSettingsPage.vatLines")}>
              {(p) => (
                <GroupedSelect
                  {...p}
                  value={String(draft.defaultVatRate)}
                  onChange={(v) => set("defaultVatRate", Number(v))}
                  groups={[{ options: VAT_RATE_OPTIONS }]}
                />
              )}
            </Field>
            <Field
              label={t("settings.taxSettings.taxSettingsPage.withholding")}
              help={t("settings.taxSettings.taxSettingsPage.clientWithholdingHelp")}
            >
              {(p) => (
                <GroupedSelect
                  {...p}
                  value={draft.defaultWithholding}
                  onChange={(v) => set("defaultWithholding", v as TaxSetup["defaultWithholding"])}
                  groups={WITHHOLDING_GROUPS}
                />
              )}
            </Field>
          </div>
        </Section>

        <Section title={t("settings.taxSettings.taxSettingsPage.contribution")} index={3}>
          <Field
            label={t("settings.taxSettings.taxSettingsPage.contribution2")}
            error={feeError}
            help={t("settings.taxSettings.taxSettingsPage.recordContributionHelp", {
              eUR: formatEUR(cents((parsedFee ?? 0) * 12)),
            })}
            className="max-w-sm"
          >
            {(p) => (
              <div className="relative">
                <Input
                  {...p}
                  inputMode="decimal"
                  value={fee}
                  onChange={(e) => {
                    setFee(e.target.value);
                    const value = parseEuros(e.target.value);
                    if (value !== null && value >= 0) set("socialSecurityFee", value);
                  }}
                  onBlur={() => parsedFee !== null && setFee(formatEurosInput(parsedFee))}
                  className="pr-8 text-right amount"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">
                  €
                </span>
              </div>
            )}
          </Field>
        </Section>

        <Section title={t("settings.taxSettings.taxSettingsPage.invoicesClientsWithout")} index={4}>
          <VariousClients value={draft.variousClientsId} onChange={(id) => set("variousClientsId", id)} />
        </Section>
        <SaveButton dirty={dirty && !feeError} justSaved={justSaved} onSave={save} bottom />
      </Page>
    </TooltipProvider>
  );
}
