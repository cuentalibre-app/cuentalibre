import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { ChevronLeft, Loader2, Star, TriangleAlert } from "lucide-react";
import { normalizeTaxId } from "@cuentalibre/core";
import type {
  BillingPeriod,
  BusinessProfile,
  FiscalRegion,
  IncomeTaxMethod,
  TaxSetup,
  VatRegime,
} from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Input } from "@cuentalibre/ui/components/input";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { currentBackend } from "@/data/backend";
import { AddressFields } from "@/features/contacts/contact-fields";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import { ActivityPicker } from "@/features/settings/activity-picker";
import { localDate, TRIAL_DAYS } from "@/features/settings/billing-model";
import { PeriodPicker } from "@/features/settings/period-picker";
import { formatDate } from "@/lib/format";
import {
  BUSINESS_KINDS,
  INCOME_TAX_METHODS,
  REGIONS,
  VAT_REGIMES,
  businessName,
  fullName,
  unsupportedSetup,
  type ProfileErrors,
} from "@/features/settings/settings-model";
import {
  AuthError,
  authErrorMessage,
  createOrganization,
  currentUser,
  saveSettings,
  signInMethods,
  startCheckout,
} from "./auth-api";
import { EmailCode } from "./email-code";
import { AuthButton, AuthLayout, runAction } from "./auth-layout";
import {
  CREATES_BUSINESS,
  newSetup,
  onboardingSteps,
  organizationName,
  resumesAtPlan,
  setupCommands,
  skipStep,
  stepErrors,
  type OnboardingStep,
  type Setup,
} from "./onboarding-model";
import { ONBOARDING_PATH, reloadAt, sessionState } from "./session";
import { scrollPageTo } from "@/lib/page-scroll";

type SetProfile = <K extends keyof BusinessProfile>(key: K, value: BusinessProfile[K]) => void;
type SetTax = <K extends keyof TaxSetup>(key: K, value: TaxSetup[K]) => void;

/** Which step the user is on, and how far along: a bar per step, filled up to the current one. */
function Progress({ steps, step }: { steps: OnboardingStep[]; step: number }) {
  const { t } = useTranslation();
  const current = steps[step]!;
  return (
    <div className="mb-3 flex flex-col gap-2.5">
      <ol aria-hidden="true" className="m-0 flex list-none gap-1.5 p-0">
        {steps.map((s, i) => (
          <li
            key={s.key}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-300",
              i <= step ? "bg-primary" : "bg-muted",
            )}
          />
        ))}
      </ol>
      <p className="m-0 text-sm font-medium text-muted-foreground">
        {t("auth.onboarding.progress.description", { value: step + 1, length: steps.length, label: current.label })}
        {current.optional && t("auth.onboarding.progress.description2")}
      </p>
    </div>
  );
}

function RegimeStep({ setup, setProfile, setTax }: { setup: Setup; setProfile: SetProfile; setTax: SetTax }) {
  const { t } = useTranslation();
  const { profile, tax } = setup;
  const notes = unsupportedSetup(tax);
  return (
    <>
      <SegmentedControl
        label={t("auth.onboarding.regimeStep.typeBusiness")}
        value={profile.kind}
        onChange={(kind) => setProfile("kind", kind)}
        options={BUSINESS_KINDS}
        className="self-start"
      />
      <Field label={t("auth.onboarding.regimeStep.region")}>
        {(p) => (
          <GroupedSelect
            {...p}
            value={tax.region}
            onChange={(v) => setTax("region", v as FiscalRegion)}
            groups={[{ options: REGIONS }]}
          />
        )}
      </Field>
      {profile.kind === "selfEmployed" && (
        <Field label={t("auth.onboarding.regimeStep.method")} help={t("auth.onboarding.regimeStep.incomeHelp")}>
          {(p) => (
            <GroupedSelect
              {...p}
              value={tax.incomeTaxMethod}
              onChange={(v) => setTax("incomeTaxMethod", v as IncomeTaxMethod)}
              groups={[{ options: INCOME_TAX_METHODS }]}
            />
          )}
        </Field>
      )}
      <Field label={t("auth.onboarding.regimeStep.regimeVat")}>
        {(p) => (
          <GroupedSelect
            {...p}
            value={tax.vatRegime}
            onChange={(v) => setTax("vatRegime", v as VatRegime)}
            groups={[{ options: VAT_REGIMES }]}
          />
        )}
      </Field>
      {notes.length > 0 && (
        <div role="note" className="flex gap-2 rounded-lg bg-warning-soft px-3 py-2.5 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <span className="font-medium">{t("auth.onboarding.regimeStep.forms")}</span>
            {notes.map((n) => (
              <span key={n} className="text-muted-foreground">
                {n}
              </span>
            ))}
            <span className="text-muted-foreground">{t("auth.onboarding.regimeStep.invoicesExpenses")}</span>
          </div>
        </div>
      )}
      <details className="group rounded-lg border border-border px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium text-foreground marker:text-muted-foreground">
          {t("auth.onboarding.regimeStep.message")}
        </summary>
        <div className="mt-2 flex flex-col gap-2 text-muted-foreground">
          <p className="m-0">{t("auth.onboarding.regimeStep.registration")}</p>
        </div>
      </details>
    </>
  );
}

function IdentityStep({ profile, set, errors }: { profile: BusinessProfile; set: SetProfile; errors: ProfileErrors }) {
  const { t } = useTranslation();
  const company = profile.kind === "company";
  const name = businessName(profile);
  return (
    <>
      <Field
        label={company ? t("auth.onboarding.identityStep.label") : t("common.taxId")}
        required
        error={errors.taxId}
        help={t("auth.onboarding.identityStep.help")}
      >
        {(p) => (
          <Input
            {...p}
            value={profile.taxId}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => set("taxId", e.target.value)}
            className="uppercase tabular-nums"
          />
        )}
      </Field>
      {company ? (
        <Field label={t("auth.onboarding.identityStep.legal")} required error={errors.legalName}>
          {(p) => (
            <Input
              {...p}
              value={profile.legalName}
              autoComplete="organization"
              onChange={(e) => set("legalName", e.target.value)}
            />
          )}
        </Field>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("common.name")} required error={errors.firstName} className="sm:col-span-2">
            {(p) => (
              <Input
                {...p}
                value={profile.firstName}
                autoComplete="given-name"
                onChange={(e) => set("firstName", e.target.value)}
              />
            )}
          </Field>
          <Field label={t("auth.onboarding.identityStep.label2")} required error={errors.lastName}>
            {(p) => (
              <Input
                {...p}
                value={profile.lastName}
                autoComplete="family-name"
                onChange={(e) => set("lastName", e.target.value)}
              />
            )}
          </Field>
          <Field label={t("auth.onboarding.identityStep.label3")}>
            {(p) => (
              <Input {...p} value={profile.secondLastName} onChange={(e) => set("secondLastName", e.target.value)} />
            )}
          </Field>
        </div>
      )}
      <Field
        label={t("auth.onboarding.identityStep.nameInvoices")}
        hint={t("auth.onboarding.identityStep.nameHint", {
          value: company ? t("auth.onboarding.legalName") : t("auth.onboarding.fullName"),
        })}
      >
        {(p) => (
          <Input
            {...p}
            value={profile.tradeName}
            placeholder={fullName(profile)}
            onChange={(e) => set("tradeName", e.target.value)}
          />
        )}
      </Field>
      <Field label={t("common.phone")}>
        {(p) => (
          <Input
            {...p}
            type="tel"
            value={profile.phone}
            autoComplete="tel"
            onChange={(e) => set("phone", e.target.value)}
          />
        )}
      </Field>
      {name && (
        <p className="m-0 flex flex-col gap-0.5 rounded-lg bg-muted px-4 py-3">
          <span className="text-2xs text-muted-foreground">{t("auth.onboarding.identityStep.invoices")}</span>
          <span className="font-semibold">{name}</span>
          {profile.taxId.trim() && (
            <span className="text-sm text-muted-foreground">
              {company ? t("auth.onboarding.identityStep.label") : t("common.taxId")} {normalizeTaxId(profile.taxId)}
            </span>
          )}
        </p>
      )}
    </>
  );
}

function ActivityStep({ tax, set }: { tax: TaxSetup; set: SetTax }) {
  const { t } = useTranslation();
  const main = tax.activities[0];
  if (main)
    return (
      <div className="flex items-start gap-3 rounded-lg border border-border bg-card px-4 py-3.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            <Star className="size-3.5 fill-current" aria-hidden="true" />
            {t("auth.onboarding.activityStep.activity")}
          </span>
          <span>
            {main.code && <span className="text-muted-foreground tabular-nums">{main.code}</span>} {main.name}
          </span>
          <span className="text-sm text-muted-foreground">{t("auth.onboarding.activityStep.settingsTaxes")}</span>
        </div>
        <Button variant="secondary" size="sm" onClick={() => set("activities", [])}>
          {t("auth.onboarding.activityStep.change")}
        </Button>
      </div>
    );
  return <ActivityPicker existing={tax.activities} onPick={(a) => set("activities", [a])} listClassName="max-h-64" />;
}

/**
 * Once the business exists, where the instance charges for it: straight into the app on
 * the free trial, or paying now in Stripe Checkout, which keeps the trial's days.
 */
function PlanStep({ trialEndsAt }: { trialEndsAt: string | null }) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [pending, setPending] = useState<"trial" | "subscribe" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Unless the plan said, the business was created a moment ago, so its trial ends 30 days from now
  const [trialEnd] = useState(() =>
    formatDate(localDate(trialEndsAt ?? new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString())),
  );

  useEffect(() => {
    // Back from Checkout, the browser may show the page as it was left: still waiting to go there
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(null);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  const startTrial = () => {
    setPending("trial");
    reloadAt("/");
  };

  const subscribe = async () => {
    setPending("subscribe");
    setError(null);
    try {
      window.location.assign(await startCheckout(period));
    } catch {
      setError(t("auth.onboarding.subscribe.message"));
      setPending(null);
    }
  };

  return (
    <div className="flex animate-rise-in flex-col gap-6">
      <div className="flex flex-col gap-3">
        <AuthButton onClick={startTrial} disabled={pending !== null}>
          {pending === "trial" ? t("auth.onboarding.planStep.message") : t("auth.onboarding.planStep.message2")}
        </AuthButton>
        <p className="m-0 text-center text-sm text-muted-foreground">
          {t("auth.onboarding.planStep.withoutCard", { trialEnd })}
        </p>
      </div>

      <section aria-labelledby="subscribe-now" className="flex flex-col gap-3 border-t border-border pt-6">
        <h2 id="subscribe-now" className="m-0 text-lg font-semibold tracking-tight">
          {t("auth.onboarding.planStep.heading")}
        </h2>
        <PeriodPicker rows value={period} onChange={setPeriod} />
        <p className="m-0 text-sm text-muted-foreground">{t("auth.onboarding.planStep.card", { trialEnd })}</p>
        {error && (
          <p role="alert" className="m-0 rounded-lg bg-destructive-soft px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button variant="secondary" size="lg" onClick={() => void subscribe()} disabled={pending !== null}>
          {pending === "subscribe" && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t("auth.onboarding.planStep.action")}
        </Button>
      </section>
    </div>
  );
}

/**
 * After signing up: a code to confirm the email, if it needs verifying, then the business's tax setup, tax ID and name, address
 * and activity, step by step. The business is created then, with everything at once, and the app opens with the first-run tour; on Cloud, after a last step to start the trial or subscribe.
 */
export function OnboardingPage() {
  const { t } = useTranslation();
  // The email to confirm, or null when it needs no verifying; undefined until known
  const [verifying, setVerifying] = useState<string | null>();
  const [billing, setBilling] = useState(false);
  const [setup, setSetup] = useState(newSetup);
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // When the trial ends, if the page loaded with the business already created; null for one created here
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null);
  // Saving the settings can fail after the business was created: a retry mustn't create another
  const created = useRef(false);
  const navigate = useNavigate();

  const steps = onboardingSteps(Boolean(verifying), billing);
  const current = steps[step]!;
  const creates = current.key === CREATES_BUSINESS;

  useEffect(() => {
    // The business exists (back from Checkout, or the history): it can't be created again, so only the plan is left
    if (sessionState() === "connected") {
      created.current = true;
      signInMethods()
        .then(async (methods) => (methods.billing ? ((await currentBackend().billing?.get()) ?? null) : null))
        .then((plan) => {
          if (!resumesAtPlan(plan)) return void navigate("/", { replace: true });
          setTrialEndsAt(plan.plan.trialEndsAt);
          setBilling(true);
          setStep(onboardingSteps(false, true).findIndex((s) => s.key === "plan"));
          setVerifying(null);
        })
        .catch(() => void navigate("/", { replace: true }));
      return;
    }
    Promise.all([currentUser(), signInMethods()])
      .then(([user, methods]) => {
        setBilling(methods.billing);
        setVerifying(methods.email && !user.emailVerified ? user.email : null);
      })
      // Unknown: the wizard goes on without it, and the app reminds the user later
      .catch(() => setVerifying(null));
  }, []);
  const errors = stepErrors(current.key, setup);
  // Once the activity is chosen, "later" would throw it away
  const skippable = current.optional && !(current.key === "activity" && setup.tax.activities.length > 0);

  const setProfile: SetProfile = (key, value) => setSetup((s) => ({ ...s, profile: { ...s.profile, [key]: value } }));
  const setTax: SetTax = (key, value) => setSetup((s) => ({ ...s, tax: { ...s.tax, [key]: value } }));

  const goTo = (next: number) => {
    setStep(next);
    setShowErrors(false);
    setError(null);
    scrollPageTo(0);
  };

  const finish = (done: Setup) =>
    runAction(
      async () => {
        if (!created.current) {
          try {
            await createOrganization(organizationName(done));
          } catch (error) {
            // Created meanwhile, in another tab: loading the page again picks it up
            if (error instanceof AuthError && error.code === "YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS")
              return reloadAt(ONBOARDING_PATH);
            throw error;
          }
          created.current = true;
        }
        await saveSettings(setupCommands(done));
        if (billing) {
          setPending(false);
          goTo(step + 1);
        } else reloadAt("/");
      },
      setPending,
      setError,
      authErrorMessage,
    );

  const next = () => {
    if (Object.keys(errors).length > 0) {
      setShowErrors(true);
      return;
    }
    if (creates) void finish(setup);
    else goTo(step + 1);
  };

  const skip = () => {
    const skipped = skipStep(current.key, setup);
    setSetup(skipped);
    if (creates) void finish(skipped);
    else goTo(step + 1);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    next();
  };

  // A moment, so the steps don't shift once it's known whether the email needs confirming
  if (verifying === undefined) return null;

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <AuthLayout
        wide
        eyebrow={<Progress steps={steps} step={step} />}
        title={current.title}
        description={current.description}
      >
        {current.key === "email" && verifying ? (
          <div key="email" className="animate-rise-in">
            <EmailCode
              large
              email={verifying}
              // Its step goes away, so the one after it is now the current one
              onVerified={() => setVerifying(null)}
              onLater={() => goTo(step + 1)}
            />
          </div>
        ) : current.key === "plan" ? (
          <PlanStep trialEndsAt={trialEndsAt} />
        ) : (
          <form key={current.key} onSubmit={submit} noValidate className="flex animate-rise-in flex-col gap-4">
            {current.key === "regime" && <RegimeStep setup={setup} setProfile={setProfile} setTax={setTax} />}
            {current.key === "identity" && (
              <IdentityStep profile={setup.profile} set={setProfile} errors={showErrors ? errors : {}} />
            )}
            {current.key === "address" && <AddressFields compact draft={setup.profile} set={setProfile} />}
            {current.key === "activity" && <ActivityStep tax={setup.tax} set={setTax} />}

            {error && (
              <p role="alert" className="m-0 rounded-lg bg-destructive-soft px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <AuthButton type="submit" disabled={pending} className="mt-1">
              {pending
                ? t("auth.onboarding.onboardingPage.message")
                : creates && !billing
                  ? t("auth.onboarding.onboardingPage.message2")
                  : t("common.continue")}
            </AuthButton>
            <div className="flex items-center justify-between gap-3">
              {step > 0 ? (
                <Button variant="secondary" size="sm" disabled={pending} onClick={() => goTo(step - 1)}>
                  <ChevronLeft aria-hidden="true" />
                  {t("common.back")}
                </Button>
              ) : (
                <span />
              )}
              {skippable && (
                <Button variant="secondary" size="sm" disabled={pending} onClick={skip}>
                  {t("auth.onboarding.onboardingPage.action")}
                </Button>
              )}
            </div>
          </form>
        )}
      </AuthLayout>
    </TooltipProvider>
  );
}
