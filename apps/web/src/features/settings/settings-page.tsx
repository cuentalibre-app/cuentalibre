import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router";
import { ChevronRight, Cloud } from "lucide-react";
import { Badge } from "@cuentalibre/ui/components/badge";
import type { Billing } from "@cuentalibre/contracts";
import { formatDate } from "@/lib/format";
import { localDate, periodOf, planHeadline, planState, type PlanState } from "./billing-model";
import { useBilling } from "./billing-store";
import { BILLING_PATH, BUSINESS_PATH } from "./settings-model";
import { useSettingsGroups, useSettingsMenuShown, type SettingsEntry } from "./settings-nav";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { HelpTip, Page, PageHeader } from "@/components/page";

function EntryRow({ entry }: { entry: SettingsEntry }) {
  return (
    <Link
      to={entry.to}
      className="group flex min-h-13 items-center gap-3.5 px-4 py-2.5 text-foreground no-underline transition-colors hover:bg-muted/60"
    >
      <entry.icon className="size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{entry.title}</span>
        {entry.summary && <span className="truncate text-sm text-muted-foreground">{entry.summary}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

/** The plan gets a card of its own: when the trial runs out, nobody should miss it. */
function PlanCard({ billing }: { billing: Billing }) {
  const { title, badge, tone } = planHeadline(billing);
  const { subscription } = billing;
  const period = subscription?.period ? periodOf(subscription.period) : null;
  const periodEnd = subscription?.currentPeriodEnd ? formatDate(localDate(subscription.currentPeriodEnd)) : "";
  const summary: Record<PlanState, string | null> = {
    trial: "Suscríbete cuando quieras: no perderás nada de lo que hayas hecho.",
    trialEnded: "Tus datos están a salvo. Suscríbete para volver a emitir facturas y registrar gastos.",
    subscriptionEnded: "Tus datos están a salvo. Suscríbete para volver a emitir facturas y registrar gastos.",
    active: period
      ? `Plan ${period.label.toLowerCase()}. Próximo cobro el ${periodEnd}.`
      : `Próximo cobro el ${periodEnd}.`,
    // The badge says it all; the date and how to reactivate are on the plan page
    cancelled: null,
    pastDue: "No hemos podido cobrar el último pago. Revisa tu tarjeta.",
  };
  return (
    <Link
      to={BILLING_PATH}
      className="flex min-w-0 items-center gap-3.5 surface p-4 text-foreground no-underline transition-colors hover:bg-muted/60"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg tag-cloud">
        <Cloud className="size-5" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{title}</span>
          <Badge tone={tone}>{badge}</Badge>
        </span>
        {summary[planState(billing)] && (
          <span className="text-sm text-muted-foreground">{summary[planState(billing)]}</span>
        )}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

/** The settings index on phones and narrow windows; wide screens open the first page beside the menu. */
export function SettingsPage() {
  const { t } = useTranslation();
  const menuShown = useSettingsMenuShown();
  const groups = useSettingsGroups();
  const billing = useBilling();
  if (menuShown) return <Navigate to={BUSINESS_PATH} replace />;

  return (
    <Page>
      <PageHeader
        title={t("settings.title")}
        inline={
          <TooltipProvider delayDuration={300}>
            <HelpTip side="bottom">Los datos de tu negocio y cómo trabaja cuentalibre con ellos.</HelpTip>
          </TooltipProvider>
        }
      />

      <div className="flex w-full max-w-3xl flex-col gap-6">
        {billing && <PlanCard billing={billing} />}
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title} className="flex flex-col gap-2">
            <h2 className="m-0 px-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {group.title}
            </h2>
            <div className="divide-y divide-divider overflow-hidden surface">
              {group.entries.map((entry) => (
                <EntryRow key={entry.to} entry={entry} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}
