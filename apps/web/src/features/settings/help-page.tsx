import { useEffect, useState, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  Bug,
  Check,
  CircleArrowUp,
  Code,
  Copy,
  Globe,
  Loader2,
  Mail,
  MessagesSquare,
  RefreshCw,
  ScrollText,
} from "lucide-react";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { LegalLinks, SITE_URL } from "@/components/legal-links";
import { LogoMark } from "@/components/logo";
import { Page } from "@/components/page";
import { APP_VERSION } from "@/lib/app-version";
import { copyText } from "@/lib/clipboard";
import { CAN_CHECK_UPDATES, UPDATE_GUIDE_URL, useUpdate } from "@/lib/update-check";
import { SettingsHeader } from "./settings-parts";

const SUPPORT_EMAIL = "soporte@cuentalibre.es";
const WEBSITE_URL = SITE_URL || "https://cuentalibre.es";
const REPO_URL = "https://github.com/cuentalibre-app/cuentalibre";
const DISCORD_URL = "https://discord.gg/Cj35X5vnQ";

export function HelpPage() {
  const { t } = useTranslation();
  const version = APP_VERSION && t("help.version", { version: APP_VERSION });
  // RFC 6068 uses CRLF for line breaks in the prefilled body.
  const body = version ? `?body=${encodeURIComponent(`\r\n\r\n${version}`)}` : "";
  const update = useUpdate();

  return (
    <Page>
      <SettingsHeader title={t("help.title")} />

      <section className="flex max-w-2xl flex-col gap-5 surface p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border bg-card">
            <LogoMark className="h-6" />
          </span>
          <div className="flex min-w-0 flex-col">
            <h2 className="m-0 font-brand text-lg font-semibold tracking-[-0.01em]">
              {t("settings.help.helpPage.heading")}
            </h2>
            {version && <span className="text-sm text-muted-foreground">{version}</span>}
            {CAN_CHECK_UPDATES && (
              <span role="status" className="text-sm empty:hidden">
                {update.upToDate && (
                  <span className="inline-flex items-center gap-1 text-success">
                    <Check className="size-4" aria-hidden="true" />
                    {t("help.update.upToDate")}
                  </span>
                )}
                {update.status === "error" && <span className="text-destructive">{t("help.update.failed")}</span>}
              </span>
            )}
          </div>
        </div>

        <p className="m-0 max-w-prose">{t("help.about")}</p>

        {update.available && <UpdateNotice version={update.available} />}

        <div className="flex flex-wrap gap-2">
          {CAN_CHECK_UPDATES && (
            <Button
              size="sm"
              variant={update.available ? "secondary" : "primary"}
              disabled={update.status === "checking"}
              onClick={() => void update.check()}
            >
              {update.status === "checking" ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw aria-hidden="true" />
              )}
              {t("help.update.check")}
            </Button>
          )}
          <LinkButton icon={ScrollText} href={`${WEBSITE_URL}/changelog`} label={t("help.changelog")} />
          <LinkButton icon={BookOpen} href={`${WEBSITE_URL}/docs/guia/primeros-pasos`} label={t("help.guide")} />
          <LinkButton icon={Globe} href={WEBSITE_URL} label={t("help.website")} />
          <LinkButton icon={Code} href={REPO_URL} label={t("help.source")} />
        </div>

        <hr className="m-0 border-divider" />

        <div className="flex flex-col gap-3">
          {SITE_URL && (
            <p className="m-0 flex flex-wrap items-center gap-x-1.5">
              {t("help.contactPrompt")}
              <span className="inline-flex items-center gap-0.5">
                <span className="font-semibold text-brand-mark">{SUPPORT_EMAIL}</span>
                <CopyButton text={SUPPORT_EMAIL} label={t("help.copyEmail")} copiedLabel={t("help.copied")} />
              </span>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {SITE_URL && (
              <a href={`mailto:${SUPPORT_EMAIL}${body}`} className={buttonVariants({ variant: "primary", size: "sm" })}>
                <Mail aria-hidden="true" />
                {t("help.contact")}
              </a>
            )}
            <LinkButton icon={MessagesSquare} href={DISCORD_URL} label={t("help.discord")} />
            <LinkButton icon={Bug} href={`${REPO_URL}/issues/new`} label={t("help.reportIssue")} />
          </div>
        </div>

        {SITE_URL && (
          <>
            <hr className="m-0 border-divider" />
            <LegalLinks />
          </>
        )}
      </section>
    </Page>
  );
}

/** A newer self-hosted release, with how to install it. */
function UpdateNotice({ version }: { version: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl bg-primary-soft px-3.5 py-3 text-primary-soft-foreground"
    >
      <CircleArrowUp className="mt-0.5 size-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <strong className="font-semibold">{t("help.update.available", { version })}</strong>
        <a href={UPDATE_GUIDE_URL} target="_blank" rel="noreferrer" className="w-fit text-sm">
          {t("help.update.how")}
        </a>
      </div>
    </div>
  );
}

function LinkButton({
  icon: Icon,
  href,
  label,
}: {
  icon: ComponentType<{ "aria-hidden"?: boolean }>;
  href: string;
  label: string;
}) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary", size: "sm" })}>
      <Icon aria-hidden={true} />
      {label}
    </a>
  );
}

function CopyButton({ text, label, copiedLabel }: { text: string; label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={copied ? copiedLabel : label}
      title={copied ? copiedLabel : label}
      onClick={async () => setCopied(await copyText(text))}
    >
      {copied ? <Check className="text-success" aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </Button>
  );
}
