import { t } from "@/i18n";
import { useEffect, useState, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { Cloud, CreditCard, ExternalLink, FileText, Loader2, ScanText } from "lucide-react";
import type { Billing, BillingInvoice, BillingPeriod, Plan } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { ApiError } from "@/data/api";
import { currentBackend } from "@/data/backend";
import { nextMonthName } from "@/data/extraction";
import { signInMethods } from "@/features/auth/auth-api";
import { useReadingUsage } from "@/features/purchases/reading-usage";
import { Section } from "@/features/sales/form-fields";
import { formatDate } from "@/lib/format";
import {
  firstChargeOf,
  isLive,
  localDate,
  periodOf,
  planHeadline,
  planState,
  type PlanState,
  TRIAL_DAYS,
  trialDaysLeft,
  withVat,
} from "./billing-model";
import { setBilling as setSharedBilling } from "./billing-store";
import { PeriodPicker } from "./period-picker";
import { SettingsHeader } from "./settings-parts";
import { HelpTip, Page } from "@/components/page";

const readOnlyMessage = () => t("billing.readOnly.details");

/** How long to wait for Stripe's webhook after paying, checking every two seconds. */
const ACTIVATION_TRIES = 15;

function failureMessage(failure: unknown) {
  if (failure instanceof ApiError && failure.code === "forbidden") return t("billing.failureMessage.businessChange");
  return t("billing.failureMessage.message");
}

/** The company's Cloud plan: its trial, paying for it and managing the subscription in Stripe. */
export function BillingPage() {
  const { t } = useTranslation();
  const api = currentBackend().billing;
  const [searchParams, setSearchParams] = useSearchParams();
  // Stripe sends people back here with ?suscripcion=ok once they paid
  const [justPaid] = useState(() => searchParams.get("suscripcion") === "ok");
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.size) setSearchParams({}, { replace: true, preventScrollReset: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let active = true;
    void signInMethods().then(({ billing: on }) => active && setEnabled(on && Boolean(api)));
    return () => {
      active = false;
    };
  }, [api]);

  useEffect(() => {
    if (!enabled || !api) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async (tries: number) => {
      try {
        const next = await api.get();
        if (!active) return;
        setBilling(next);
        // So the read-only banner goes away as soon as the subscription is active
        setSharedBilling(next);
        // The webhook may land a moment after Stripe sends people back
        if (justPaid && !isLive(next.subscription) && tries > 1) timer = setTimeout(() => void load(tries - 1), 2000);
      } catch {
        if (active) setError(t("billing.load.plan"));
      }
    };
    void load(ACTIVATION_TRIES);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [t, enabled, api, justPaid]);

  useEffect(() => {
    if (!enabled || !api) return;
    // Stripe's portal opens in another tab: what changed there shows on coming back
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      api.get().then(
        (next) => {
          setBilling(next);
          setSharedBilling(next);
        },
        () => undefined,
      );
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [enabled, api]);

  return (
    // One narrow column: the page is short, and the prices read better side by side than stretched
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page className="max-w-4xl">
        <SettingsHeader title={t("billing.billingPage.plan")} description={t("billing.billingPage.subscription")} />

        {enabled === false ? (
          <p className="m-0 rounded-lg bg-muted px-4 py-3 text-sm">{t("billing.billingPage.description")}</p>
        ) : error ? (
          <p role="alert" className="m-0 rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
            {error}
          </p>
        ) : !billing ? (
          <p className="m-0 text-sm text-muted-foreground">{t("billing.billingPage.description2")}</p>
        ) : (
          <BillingDetails billing={billing} justPaid={justPaid} />
        )}
      </Page>
    </TooltipProvider>
  );
}

function BillingDetails({ billing, justPaid }: { billing: Billing; justPaid: boolean }) {
  const { t } = useTranslation();
  const subscribed = isLive(billing.subscription);
  return (
    <>
      {justPaid && (
        <p role="status" className="m-0 rounded-xl bg-success-soft px-3.5 py-3 text-sm">
          {subscribed ? (
            <strong className="font-semibold text-success">{t("billing.billingDetails.paymentSubscription")}</strong>
          ) : (
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin text-success" aria-hidden="true" />
              {t("billing.billingDetails.paymentSubscription2")}
            </span>
          )}
        </p>
      )}
      <PlanPanel billing={billing} />
      <ReadingUsage />
      {subscribed ? <ManageSection billing={billing} /> : <SubscribeSection plan={billing.plan} />}
      {billing.subscription && <InvoicesSection />}
    </>
  );
}

/** Where the company stands: trial, paying, a failed charge or read-only. */
function PlanPanel({ billing }: { billing: Billing }) {
  const { t } = useTranslation();
  const { plan, subscription } = billing;
  const subscribed = isLive(subscription);
  const period = subscription?.period ? periodOf(subscription.period) : null;
  const periodEnd = subscription?.currentPeriodEnd ? formatDate(localDate(subscription.currentPeriodEnd)) : null;
  const { title, badge, tone } = planHeadline(billing);
  const state = planState(billing);

  const body: Record<PlanState, ReactNode> = {
    cancelled: (
      <>
        {t("billing.body.cancelled", { periodEnd })}
        <PortalLink>{t("billing.body.subscription")}</PortalLink>.
      </>
    ),
    pastDue: <>{t("billing.body.collectPayment")}</>,
    active: period ? (
      <>
        <Trans
          t={t}
          i18nKey="billing.body.planCollectionVat"
          values={{
            lowerCase: period.label.toLowerCase(),
            periodEnd,
            eUR: formatEUR(withVat(period.price)),
            eUR2: formatEUR(period.price),
          }}
          components={{ span: <span className="amount font-semibold" /> }}
        />
      </>
    ) : (
      <>{t("billing.body.collection", { periodEnd })}</>
    ),
    trial: <>{t("billing.body.trial", { date: formatDate(localDate(plan.trialEndsAt)) })}</>,
    subscriptionEnded: <>{readOnlyMessage()}</>,
    trialEnded: <>{readOnlyMessage()}</>,
  };

  const trialUsed = plan.status === "trial" && !subscribed ? TRIAL_DAYS - trialDaysLeft(plan) : null;
  return (
    <section
      aria-label={t("billing.planPanel.plan")}
      className="flex animate-rise-in flex-col gap-4 rounded-xl border border-border bg-card p-5"
    >
      <div className={cn("flex items-start gap-4", state === "cancelled" && "max-md:items-center")}>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl tag-cloud">
          <Cloud className="size-6" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <div
            className={cn(
              "flex flex-wrap items-center gap-2",
              state === "cancelled" && "max-md:flex-col max-md:items-start max-md:gap-1",
            )}
          >
            <h2 className="m-0 text-lg font-semibold tracking-tight">{title}</h2>
            <Badge tone={tone}>{badge}</Badge>
          </div>
          {/* On phones a cancelled plan is told by its badge: the date and the way back are a tap away below */}
          <p className={cn("m-0 text-sm text-muted-foreground", state === "cancelled" && "max-md:hidden")}>
            {body[state]}
          </p>
        </div>
      </div>
      {trialUsed !== null && (
        <div
          role="meter"
          aria-label={t("billing.planPanel.ariaLabel")}
          aria-valuemin={0}
          aria-valuemax={TRIAL_DAYS}
          aria-valuenow={trialUsed}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-cloud" style={{ width: `${(trialUsed / TRIAL_DAYS) * 100}%` }} />
        </div>
      )}
    </section>
  );
}

/** Documents read with AI this month, where the server reads them and has a monthly limit. */
function ReadingUsage() {
  const { t } = useTranslation();
  const usage = useReadingUsage();
  if (!usage) return null;
  const { used } = usage;
  const limit = usage.limit!;
  const full = used >= limit;
  return (
    <section
      aria-label={t("billing.readingUsage.documents")}
      className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-center gap-3">
        <ScanText className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
        <p className="m-0 flex-1 text-sm">
          <span className="font-medium">
            <Trans t={t} i18nKey="billing.readingUsage.documents2" components={{ br: <br className="md:hidden" /> }} />
          </span>{" "}
          <HelpTip className="align-middle">
            {full
              ? t("billing.readingUsage.month", { nextMonthName: nextMonthName() })
              : t("billing.readingUsage.message", { nextMonthName: nextMonthName() })}
          </HelpTip>
        </p>
        <span className="shrink-0 amount text-sm font-semibold">
          {t("billing.readingUsage.month2", { min: Math.min(used, limit), limit })}
        </span>
      </div>
      <div
        role="meter"
        aria-label={t("billing.readingUsage.documentsMonth")}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn("h-full rounded-full", full ? "bg-warning" : "bg-primary")}
          style={{ width: `${(Math.min(used, limit) / limit) * 100}%` }}
        />
      </div>
    </section>
  );
}

/** Choosing a period and paying for it in Stripe Checkout. */
function SubscribeSection({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const firstCharge = firstChargeOf(plan);
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subscribe = async () => {
    setPending(true);
    setError(null);
    try {
      window.location.assign(await currentBackend().billing!.checkout(period));
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.code === "already_subscribed"
          ? t("billing.alreadySubscribed")
          : failureMessage(failure),
      );
      setPending(false);
    }
  };

  return (
    <Section title={t("billing.subscribeSection.title")} index={1}>
      <PeriodPicker value={period} onChange={setPeriod} />

      {error && (
        <p role="alert" className="m-0 rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button onClick={() => void subscribe()} disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t("billing.subscribeSection.payment")}
        </Button>
        <HelpTip className="align-middle">
          {firstCharge && t("billing.subscribeSection.message", { date: formatDate(localDate(firstCharge)) })}
          {t("billing.subscribeSection.withoutVatPay")}
        </HelpTip>
      </div>
    </Section>
  );
}

/** The way into Stripe's portal: period, card, billing details and cancelling. */
function ManageSection({ billing }: { billing: Billing }) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t("billing.manageSection.subscription")}
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"
    >
      <CreditCard className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
      <p className="m-0 flex-1 text-sm">
        <span className="font-medium">{t("billing.manageSection.subscription")}</span>{" "}
        <HelpTip className="align-middle">{t("billing.manageSection.periodCard")}</HelpTip>
      </p>
      <PortalButton
        variant={billing.plan.status === "pastDue" ? "primary" : "secondary"}
        label={t("billing.manageSection.label")}
      />
    </section>
  );
}

/** Opens Stripe's customer portal in a new tab. */
function usePortal() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    // Opened on the click, as browsers block tabs opened later, and sent to Stripe once the link arrives
    const tab = window.open("", "_blank");
    setPending(true);
    setError(null);
    try {
      const url = await currentBackend().billing!.portal();
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else window.location.assign(url);
    } catch (failure) {
      tab?.close();
      setError(failureMessage(failure));
    }
    setPending(false);
  };
  return { open, pending, error };
}

/** The portal as a link inside a sentence. */
function PortalLink({ children }: { children: ReactNode }) {
  const { open, pending, error } = usePortal();
  return (
    <>
      <button
        type="button"
        onClick={() => void open()}
        disabled={pending}
        className="cursor-pointer font-semibold text-foreground underline underline-offset-2 disabled:cursor-wait"
      >
        {children}
      </button>
      {error && (
        <span role="alert" className="block text-destructive">
          {error}
        </span>
      )}
    </>
  );
}

function PortalButton({ variant, label }: { variant: "primary" | "secondary" | "ghost"; label: string }) {
  const { open, pending, error } = usePortal();
  return (
    <span className="inline-flex flex-col gap-2">
      <Button variant={variant} onClick={() => void open()} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ExternalLink aria-hidden="true" />}
        {label}
      </Button>
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}

/** The invoices for the plan's charges, each with its PDF; asked for every time, as Stripe's links expire. */
function InvoicesSection() {
  const { t } = useTranslation();
  const [invoices, setInvoices] = useState<BillingInvoice[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    currentBackend()
      .billing!.invoices()
      .then((list) => active && setInvoices(list))
      .catch((failure: unknown) => {
        if (!active) return;
        setError(
          failure instanceof ApiError && failure.code === "forbidden"
            ? t("billing.invoicesSection.businessView")
            : t("billing.invoicesSection.invoices"),
        );
      });
    return () => {
      active = false;
    };
  }, [t]);

  return (
    <Section title={t("billing.invoicesSection.invoices2")} index={2}>
      {error ? (
        <p className="m-0 text-sm text-muted-foreground">{error}</p>
      ) : invoices === null ? (
        <p className="m-0 text-sm text-muted-foreground">{t("billing.invoicesSection.description")}</p>
      ) : invoices.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">{t("billing.invoicesSection.invoices3")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-medium">{formatDate(localDate(invoice.paidAt))}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {t("billing.invoicesSection.invoice", { number: invoice.number })}
                </span>
              </div>
              <span className="amount font-semibold">{formatEUR(invoice.total)}</span>
              <a
                href={currentBackend().billing!.pdfUrl(invoice.id)}
                target="_blank"
                rel="noreferrer"
                aria-label={t("billing.invoicesSection.invoice2", { number: invoice.number })}
                className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "no-underline")}
              >
                <FileText aria-hidden="true" />
                {t("billing.invoicesSection.message")}
              </a>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
