import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { Bot, CalendarCheck, ChartColumn, FileText, Percent, ScanText, type LucideIcon } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { LegalLinks, SITE_URL } from "@/components/legal-links";
import { LogoMark } from "@/components/logo";
import { signInMethods } from "./auth-api";
import appScreen from "./assets/inicio.webp";

interface AuthLayoutProps {
  title: string;
  description?: string;
  children: ReactNode;
  /** Shown under the form: links to the other screens. */
  footer?: ReactNode;
  /** Shown above the title, such as the step of a wizard. */
  eyebrow?: ReactNode;
  /** A wider column, for forms with fields side by side. */
  wide?: boolean;
}

/**
 * The screens around the app (sign-in, sign-up, onboarding). On wide screens they speak like the public
 * site: serif headline and a panel that shows the app. On phones they look like the app itself:
 * a sans headline and the form on a card.
 */
export function AuthLayout({ title, description, children, footer, eyebrow, wide = false }: AuthLayoutProps) {
  const { billing: cloud, ai } = useInstance();
  return (
    <div className="relative isolate grid min-h-dvh bg-canvas lg:grid-cols-2 lg:bg-background">
      <main className="flex flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-10 sm:py-8">
        <Brand cloud={cloud} />
        <div className="flex flex-1 justify-center pt-6 pb-2 lg:items-center lg:py-10">
          <div
            className={cn(
              "flex w-full animate-rise-in flex-col gap-5 lg:gap-7",
              wide ? "max-w-[480px]" : "max-w-[400px]",
            )}
          >
            <div className="flex flex-col gap-2">
              {eyebrow}
              <h1 className="m-0 text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] text-balance lg:font-display lg:text-[clamp(32px,5vw,40px)] lg:leading-[1.08] lg:tracking-[-0.025em]">
                {title}
              </h1>
              {description && <p className="m-0 text-md text-pretty text-muted-foreground">{description}</p>}
            </div>
            {/* A card on phones, like the app's panels; on wide screens the form sits on the page */}
            <div className="flex flex-col gap-5 surface p-5 lg:contents">{children}</div>
            {footer && <div className="flex flex-col items-center gap-2 text-base text-muted-foreground">{footer}</div>}
          </div>
        </div>
        {/* Phones reach these from the consent line and from the app's menu */}
        <LegalLinks className="hidden lg:flex" />
      </main>
      <BrandPanel ai={ai} />
    </div>
  );
}

/** Whether this instance is cuentalibre Cloud (it charges for a plan) and whether it reads documents with AI. */
function useInstance() {
  const [instance, setInstance] = useState({ billing: false, ai: false });
  useEffect(() => {
    let active = true;
    void signInMethods().then(({ billing, ai }) => active && setInstance({ billing, ai }));
    return () => {
      active = false;
    };
  }, []);
  return instance;
}

/** Logo and name: back to the public site, or to the app's start on instances without one. */
function Brand({ cloud }: { cloud: boolean }) {
  const { t } = useTranslation();
  const name = cloud ? t("auth.authLayout.name.message") : "cuentalibre";
  return (
    <a
      href={SITE_URL ?? "/"}
      aria-label={t("auth.authLayout.brand.start", { name })}
      className="flex items-center gap-2.5 self-start rounded-lg text-foreground"
    >
      <LogoMark className="h-6" />
      <span className="font-brand text-xl font-semibold tracking-[-0.01em]">{t("auth.authLayout.brand.message")}</span>
      {cloud && (
        <span className="animate-rise-in rounded-full px-2.5 py-0.5 text-sm font-semibold tracking-[0.01em] tag-cloud">
          {t("auth.authLayout.brand.message2")}
        </span>
      )}
    </a>
  );
}

/** What the app does for whoever signs up, in the site's own claims. */
const highlights: { icon: LucideIcon; text: string; ai?: boolean }[] = [
  {
    icon: FileText,
    get text() {
      return t("auth.authLayout.highlights.invoicesQuotes");
    },
  },
  {
    icon: ScanText,
    get text() {
      return t("auth.authLayout.highlights.invoicesReceived");
    },
    ai: true,
  },
  {
    icon: Percent,
    get text() {
      return t("auth.authLayout.highlights.vatQuarter");
    },
  },
  {
    icon: Bot,
    get text() {
      return t("auth.authLayout.highlights.text");
    },
  },
  {
    icon: CalendarCheck,
    get text() {
      return t("auth.authLayout.highlights.calendarClosingQuarter");
    },
  },
  {
    icon: ChartColumn,
    get text() {
      return t("auth.authLayout.highlights.collectionsPaymentsReports");
    },
  },
];

/**
 * What the app does, over a glimpse of it, beside the form. The scanner is listed only where the
 * instance reads documents with AI. Only on wide screens.
 */
function BrandPanel({ ai }: { ai: boolean }) {
  const { t } = useTranslation();
  return (
    <aside className="relative m-3 hidden flex-col overflow-hidden rounded-[24px] border border-border bg-canvas lg:flex">
      <div className="flex flex-col gap-7 px-12 pt-12 xl:px-16 xl:pt-16">
        <p className="m-0 font-display text-[clamp(32px,3.2vw,46px)] leading-[1.06] font-semibold tracking-[-0.025em] text-balance">
          {t("auth.authLayout.brandPanel.business")}
        </p>
        <ul className="m-0 grid list-none gap-y-3 p-0 text-md">
          {highlights
            .filter((highlight) => ai || !highlight.ai)
            .map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <Icon className="size-5 shrink-0 text-brand-mark" strokeWidth={1.8} aria-hidden />
                {text}
              </li>
            ))}
        </ul>
      </div>
      {/* Decorative: the app's home screen, peeking in from the bottom-right corner */}
      <div className="relative mt-12 min-h-[280px] flex-1">
        <img
          src={appScreen}
          alt=""
          loading="lazy"
          decoding="async"
          width={1400}
          height={875}
          className="pointer-events-none absolute top-0 left-12 w-[1400px] max-w-none rounded-tl-[14px] border border-border bg-background shadow-[-10px_-10px_36px_-14px_rgb(17_18_20/0.28)] select-none xl:left-16"
        />
      </div>
    </aside>
  );
}

interface AuthFormProps {
  onSubmit: () => Promise<void>;
  submitLabel: string;
  pending: boolean;
  error: string | null;
  children: ReactNode;
}

export function AuthForm({ onSubmit, submitLabel, pending, error, children }: AuthFormProps) {
  const { t } = useTranslation();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit();
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {children}
      {error && (
        <p role="alert" className="m-0 rounded-lg bg-destructive-soft px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <AuthButton type="submit" disabled={pending} className="mt-1">
        {pending ? t("auth.authLayout.authForm.message") : submitLabel}
      </AuthButton>
    </form>
  );
}

/** The main action of an auth screen: full width, sized for the foot of a phone screen. */
export function AuthButton({ className, ...props }: ComponentProps<typeof Button>) {
  return <Button size="xl" className={cn("w-full", className)} {...props} />;
}

/** Runs a form action, keeping track of whether it's pending and the error to show. */
export async function runAction(
  action: () => Promise<void>,
  setPending: (pending: boolean) => void,
  setError: (message: string | null) => void,
  message: (error: unknown) => string,
) {
  setPending(true);
  setError(null);
  try {
    await action();
  } catch (error) {
    setError(message(error));
    setPending(false);
  }
}
