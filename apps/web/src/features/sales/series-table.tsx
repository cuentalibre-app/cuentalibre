import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { MoreHorizontal, Pencil, Plus, Power, Star, Trash2 } from "lucide-react";
import { isBuiltInSeries, type InvoiceSeriesDefinition } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import { DropdownMenuTrigger } from "@cuentalibre/ui/components/dropdown-menu";
import { cn } from "@cuentalibre/ui/lib/cn";
import { ConfirmDialog } from "@/features/settings/settings-parts";
import { DefaultMark } from "./document-look";
import { invoiceSettingsStore, useInvoiceSettings } from "./invoice-settings";
import { ActionsMenu, IconAction, type Action } from "./list-parts";
import { invoiceSeriesList, seriesUsage } from "./sales-model";
import { useSalesDocuments } from "./sales-store";
import { SERIES_TYPES, SeriesDialog } from "./series-dialog";

// One "Por defecto" column: the type beside it says which kind of invoice the series is the default for
const seriesHeaders = () => [
  t("common.status"),
  t("sales.seriesTable.headers.type"),
  t("common.name"),
  t("sales.seriesTable.headers.default"),
  t("sales.seriesTable.headers.message"),
];

/**
 * The invoice series with their actions. Changes are saved at once. A series
 * that numbers invoices or drafts can't be removed, only deactivated; the
 * default series of each type stays active, and the built-in ones can't be
 * removed.
 */
export function SeriesTable() {
  const { t } = useTranslation();
  const { series: stored, defaultSeries } = useInvoiceSettings();
  const docs = useSalesDocuments();
  const all = invoiceSeriesList(stored);
  const [editing, setEditing] = useState<InvoiceSeriesDefinition | "new" | null>(null);
  const [deactivating, setDeactivating] = useState<InvoiceSeriesDefinition | null>(null);
  const [removing, setRemoving] = useState<InvoiceSeriesDefinition | null>(null);
  const [blocked, setBlocked] = useState<{ series: InvoiceSeriesDefinition; uses: number } | null>(null);

  const isDefault = (s: InvoiceSeriesDefinition) => (defaultSeries?.[s.type] ?? s.type) === s.id;
  const setActive = (s: InvoiceSeriesDefinition, active: boolean) =>
    void invoiceSettingsStore.saveSeries({ ...s, active: active ? undefined : false });

  const askRemove = (s: InvoiceSeriesDefinition) => {
    const uses = seriesUsage(s, docs);
    if (uses > 0) setBlocked({ series: s, uses });
    else setRemoving(s);
  };

  const actions = (s: InvoiceSeriesDefinition): Action[][] => {
    const active = s.active !== false;
    return [
      [
        {
          label: t("sales.seriesTable.actions.default"),
          icon: Star,
          run: isDefault(s) || !active ? undefined : () => void invoiceSettingsStore.setDefaultSeries(s),
        },
        { label: t("sales.seriesTable.actions.editSeries"), icon: Pencil, run: () => setEditing(s) },
        {
          label: active ? t("sales.seriesTable.actions.series") : t("sales.seriesTable.actions.series2"),
          icon: Power,
          // New invoices take the default series, so it stays active
          run: isDefault(s) ? undefined : active ? () => setDeactivating(s) : () => setActive(s, true),
        },
      ],
      [
        {
          label: t("sales.seriesTable.actions.deleteSeries"),
          icon: Trash2,
          danger: true,
          run: isBuiltInSeries(s.id) || isDefault(s) ? undefined : () => askRemove(s),
        },
      ],
    ];
  };

  const seriesActions = (series: InvoiceSeriesDefinition) => (
    <span className="flex shrink-0 justify-end gap-0.5">
      <IconAction
        action={{
          label: t("sales.seriesTable.editSeriesNamed", { name: series.name }),
          icon: Pencil,
          run: () => setEditing(series),
        }}
      />
      <ActionsMenu
        groups={actions(series)}
        trigger={
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("sales.seriesTable.seriesActions.series", { name: series.name })}
            >
              <MoreHorizontal strokeWidth={1.8} aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
        }
      />
    </span>
  );

  return (
    <>
      <ul className="m-0 flex list-none flex-col rounded-lg border border-border px-3 py-0 md:hidden">
        {all.map((s) => {
          const active = s.active !== false;
          return (
            <li key={s.id} className="flex items-center gap-2 border-t border-divider py-2.5 first:border-t-0">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cn("font-medium", !active && "text-muted-foreground")}>{s.name}</span>
                  {!active && <Badge>{t("sales.seriesTable.badge")}</Badge>}
                  {isDefault(s) && <Badge tone="primary">{t("sales.seriesTable.default")}</Badge>}
                </span>
                <span className="text-sm text-muted-foreground">
                  {SERIES_TYPES.find((t) => t.value === s.type)!.label} · <span className="tabular-nums">{s.mask}</span>
                </span>
              </div>
              {seriesActions(s)}
            </li>
          );
        })}
      </ul>
      <div className="relative overflow-x-auto rounded-lg border border-border max-md:hidden">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm whitespace-nowrap">
          <thead className="text-xs text-foreground">
            <tr>
              {seriesHeaders().map((h) => (
                <th key={h} scope="col" className="border-l border-border px-3 py-2.5 font-semibold first:border-l-0">
                  {h}
                </th>
              ))}
              <th scope="col" className="border-l border-border px-3 py-2.5 font-semibold first:border-l-0">
                <span className="sr-only">{t("common.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {all.map((s) => {
              const active = s.active !== false;
              return (
                <tr key={s.id} className="border-t border-divider">
                  <td className="border-l border-border px-3 py-2.5 first:border-l-0">
                    <Badge tone={active ? "success" : "neutral"}>
                      {active ? t("sales.seriesTable.badge2") : t("sales.seriesTable.badge")}
                    </Badge>
                  </td>
                  <td className="border-l border-border px-3 py-2.5 first:border-l-0">
                    {SERIES_TYPES.find((t) => t.value === s.type)!.label}
                  </td>
                  <td
                    className={cn(
                      "border-l border-border px-3 py-2.5 font-medium first:border-l-0",
                      !active && "text-muted-foreground",
                    )}
                  >
                    {s.name}
                  </td>
                  <td className="border-l border-border px-3 py-2.5 first:border-l-0">
                    {isDefault(s) && <DefaultMark />}
                  </td>
                  <td className="border-l border-border px-3 py-2.5 tabular-nums first:border-l-0">{s.mask}</td>
                  <td className="border-l border-border px-3 py-1.5 first:border-l-0">{seriesActions(s)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Button variant="secondary" className="self-start" onClick={() => setEditing("new")}>
        <Plus aria-hidden="true" />
        {t("sales.seriesTable.newSeries")}
      </Button>

      {editing && (
        <SeriesDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          series={editing === "new" ? null : editing}
        />
      )}
      <ConfirmDialog
        open={deactivating !== null}
        onOpenChange={(open) => !open && setDeactivating(null)}
        title={t("sales.seriesTable.series")}
        confirmLabel={t("sales.seriesTable.confirmLabel")}
        onConfirm={() => deactivating && setActive(deactivating, false)}
      >
        <p className="m-0">{t("sales.seriesTable.series2", { name: deactivating?.name })}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("sales.seriesTable.deleteSeries")}
        confirmLabel={t("common.delete")}
        danger
        onConfirm={() => removing && void invoiceSettingsStore.removeSeries(removing.id)}
      >
        <p className="m-0">{t("sales.seriesTable.series3", { name: removing?.name })}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={blocked !== null}
        onOpenChange={(open) => !open && setBlocked(null)}
        title={t("sales.seriesTable.series4")}
        confirmLabel={t("sales.seriesTable.confirmLabel")}
        onConfirm={() => blocked && setActive(blocked.series, false)}
      >
        <p className="m-0">
          {t("sales.seriesTable.delete", { count: blocked?.uses ?? 0, name: blocked?.series.name })}
        </p>
        <p className="m-0">{t("sales.seriesTable.invoices")}</p>
      </ConfirmDialog>
    </>
  );
}
