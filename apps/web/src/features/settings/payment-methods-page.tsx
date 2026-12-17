import { useTranslation } from "react-i18next";
import { useState, type CSSProperties } from "react";
import { MoreHorizontal, Pencil, Plus, Power, Star, Trash2 } from "lucide-react";
import type { PaymentMethod } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import { DropdownMenuTrigger } from "@cuentalibre/ui/components/dropdown-menu";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { ActionsMenu, EmptyState, IconAction, type Action } from "@/features/sales/list-parts";
import { MethodIcon } from "./method-icon";
import { MethodDialog } from "./method-dialog";
import { methodUsage } from "./method-usage";
import { ConfirmDialog, SettingsHeader } from "./settings-parts";
import { ACTIVE_STATUS, displayNumber, maskNumber, methodTypeLabel, usePaymentMethods } from "./settings-model";
import { settingsStore, useSettings } from "./settings-store";
import { Page } from "@/components/page";

type StatusFilter = "all" | "active" | "inactive";

function DefaultMark() {
  const { t } = useTranslation();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex items-center gap-1 text-xs font-medium text-primary">
          <Star className="size-3.5 fill-current" aria-hidden="true" />
          {t("settings.paymentMethods.defaultMark.default")}
        </span>
      </TooltipTrigger>
      <TooltipContent>{t("settings.paymentMethods.defaultMark.invoices")}</TooltipContent>
    </Tooltip>
  );
}

/** How the business collects and pays: bank accounts, cards, cash, PayPal… */
export function PaymentMethodsPage() {
  const { t } = useTranslation();
  const { defaultPaymentMethodId } = useSettings();
  const methods = usePaymentMethods();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [editing, setEditing] = useState<PaymentMethod | "new" | null>(null);
  const [removing, setRemoving] = useState<PaymentMethod | null>(null);
  const [blocked, setBlocked] = useState<{ method: PaymentMethod; uses: number } | null>(null);

  const shown = methods.filter((m) => status === "all" || m.active === (status === "active"));

  const askRemove = (m: PaymentMethod) => {
    const uses = methodUsage(m.id);
    if (uses > 0) setBlocked({ method: m, uses });
    else setRemoving(m);
  };

  const actions = (m: PaymentMethod): Action[][] => {
    const isDefault = m.id === defaultPaymentMethodId;
    return [
      [
        {
          label: t("settings.paymentMethods.actions.default"),
          icon: Star,
          run: isDefault || !m.active ? undefined : () => settingsStore.setDefaultPaymentMethod(m.id),
        },
        { label: t("common.edit"), icon: Pencil, run: () => setEditing(m) },
        {
          label: m.active ? t("settings.paymentMethods.actions.label") : t("settings.paymentMethods.actions.label2"),
          icon: Power,
          // The default method stays active: it's proposed on every new document
          run: isDefault ? undefined : () => settingsStore.updatePaymentMethod(m.id, { active: !m.active }),
        },
      ],
      [{ label: t("common.delete"), icon: Trash2, danger: true, run: isDefault ? undefined : () => askRemove(m) }],
    ];
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("settings.paymentMethods.paymentMethodsPage.methodsCollectionPayment")}
          description={t("settings.paymentMethods.paymentMethodsPage.accounts")}
        >
          <Button className="max-lg:size-10 max-lg:px-0" onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" />
            <span className="max-lg:sr-only">{t("settings.paymentMethods.paymentMethodsPage.newMethodPayment")}</span>
          </Button>
        </SettingsHeader>

        <SegmentedControl
          label={t("common.status")}
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: t("common.allFeminine") },
            { value: "active", label: t("settings.paymentMethods.active") },
            { value: "inactive", label: t("settings.paymentMethods.inactive") },
          ]}
          className="self-start"
        />

        {shown.length === 0 ? (
          <div className="surface">
            <EmptyState
              message={
                methods.length === 0
                  ? t("settings.paymentMethods.paymentMethodsPage.methodsCollection")
                  : t("settings.paymentMethods.paymentMethodsPage.methodPaymentStatus")
              }
              hint={
                methods.length === 0
                  ? t("settings.paymentMethods.paymentMethodsPage.accountHint")
                  : t("settings.paymentMethods.paymentMethodsPage.filterHint")
              }
            />
          </div>
        ) : (
          <>
            <ul className="m-0 flex list-none flex-col overflow-hidden surface p-0">
              {shown.map((m, i) => {
                const number = m.number && displayNumber(m);
                return (
                  <li
                    key={m.id}
                    className="flex animate-row-in items-center gap-3 border-t border-border px-4 py-3 first:border-t-0"
                    style={{ "--i": i } as CSSProperties}
                  >
                    <MethodIcon method={m} className="size-10" />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className={cn("truncate font-semibold", !m.active && "text-muted-foreground")}>
                          {m.name}
                        </span>
                        {m.id === defaultPaymentMethodId && <DefaultMark />}
                        {!m.active && (
                          <Badge tone={ACTIVE_STATUS.inactive.tone}>
                            {t("settings.paymentMethods.paymentMethodsPage.badge")}
                          </Badge>
                        )}
                      </span>
                      <span className="flex flex-wrap gap-x-1.5 text-sm text-muted-foreground">
                        <span>{methodTypeLabel(m.type)}</span>
                        {number && (
                          // A whole IBAN doesn't fit a phone: its last digits are enough to tell it apart
                          <span className="min-w-0 truncate tabular-nums">
                            <span className="sm:hidden">{maskNumber(m.number)}</span>
                            <span className="hidden sm:inline">· {number}</span>
                          </span>
                        )}
                      </span>
                    </div>
                    <span className="flex gap-0.5">
                      <span className="hidden lg:contents">
                        <IconAction action={{ label: t("common.edit"), icon: Pencil, run: () => setEditing(m) }} />
                      </span>
                      <ActionsMenu
                        groups={actions(m)}
                        trigger={
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t("settings.paymentMethods.paymentMethodsPage.ariaLabel", { name: m.name })}
                            >
                              <MoreHorizontal strokeWidth={1.8} aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                        }
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="m-0 text-sm text-muted-foreground">
              {shown.length}{" "}
              {shown.length === 1
                ? t("settings.paymentMethods.paymentMethodsPage.methodCollectionPayment")
                : t("settings.paymentMethods.paymentMethodsPage.methodsCollectionPayment2")}
            </p>
          </>
        )}

        {editing && (
          <MethodDialog
            key={editing === "new" ? "new" : editing.id}
            open
            onOpenChange={(open) => !open && setEditing(null)}
            method={editing === "new" ? null : editing}
          />
        )}

        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(open) => !open && setRemoving(null)}
          title={t("settings.paymentMethods.paymentMethodsPage.deleteMethodPayment")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={() => removing && settingsStore.removePaymentMethod(removing.id)}
        >
          <p className="m-0">{t("settings.paymentMethods.paymentMethodsPage.document", { name: removing?.name })}</p>
        </ConfirmDialog>
        <ConfirmDialog
          open={blocked !== null}
          onOpenChange={(open) => !open && setBlocked(null)}
          title={t("settings.paymentMethods.paymentMethodsPage.methodPayment")}
          confirmLabel={t("settings.paymentMethods.paymentMethodsPage.confirmLabel")}
          onConfirm={() => blocked && settingsStore.updatePaymentMethod(blocked.method.id, { active: false })}
        >
          <p className="m-0">
            {t("settings.paymentMethods.paymentMethodsPage.description", {
              count: blocked?.uses ?? 0,
              name: blocked?.method.name,
            })}
          </p>
          <p className="m-0">{t("settings.paymentMethods.paymentMethodsPage.description2")}</p>
        </ConfirmDialog>
      </Page>
    </TooltipProvider>
  );
}
