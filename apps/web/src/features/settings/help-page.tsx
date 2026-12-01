import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, BookOpen, Check, Copy, Mail, Sparkles } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { SITE_URL } from "@/components/legal-links";
import { Page } from "@/components/page";
import { APP_VERSION } from "@/lib/app-version";
import { copyText } from "@/lib/clipboard";
import { SettingsHeader } from "./settings-parts";

const SUPPORT_EMAIL = "soporte@cuentalibre.es";
const DOCS_URL = `${SITE_URL || "https://cuentalibre.es"}/docs`;

export function HelpPage() {
  const { t } = useTranslation();
  const version = APP_VERSION && t("help.version", { version: APP_VERSION });
  // RFC 6068 uses CRLF for line breaks in the prefilled body.
  const body = version ? `?body=${encodeURIComponent(`\r\n\r\n${version}`)}` : "";

  return (
    <Page>
      <SettingsHeader title={t("help.title")} />

      <div className="flex max-w-xl flex-col divide-y divide-divider surface">
        {SITE_URL && (
          <Row
            icon={Mail}
            title={t("help.contact")}
            detail={SUPPORT_EMAIL}
            href={`mailto:${SUPPORT_EMAIL}${body}`}
            action={<CopyButton text={SUPPORT_EMAIL} label={t("help.copyEmail")} copiedLabel={t("help.copied")} />}
          />
        )}
        <Row
          icon={BookOpen}
          title={t("help.guide")}
          detail={t("help.guideDetail")}
          href={`${DOCS_URL}/guia/primeros-pasos`}
          external
        />
        <Row icon={Sparkles} title={t("help.news")} detail={version} href={`${DOCS_URL}/novedades`} external />
      </div>
    </Page>
  );
}

function Row({
  icon: Icon,
  title,
  detail,
  href,
  external,
  action,
}: {
  icon: ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
  title: string;
  detail?: string;
  href: string;
  external?: boolean;
  /** A control beside the link, such as copying what it points to. */
  action?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1 pr-2 first:rounded-t-[inherit] last:rounded-b-[inherit] has-[a:hover]:bg-accent">
      <a
        href={href}
        {...(external && { target: "_blank", rel: "noreferrer" })}
        className="group flex min-w-0 flex-1 items-center gap-3.5 rounded-[inherit] py-3.5 pl-4 text-foreground no-underline"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
          <Icon className="size-5" strokeWidth={1.8} aria-hidden={true} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold">{title}</span>
          {detail && <span className="truncate text-sm text-muted-foreground">{detail}</span>}
        </span>
        {external && (
          <ArrowUpRight
            className="mr-2 size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        )}
      </a>
      {action}
    </div>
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
