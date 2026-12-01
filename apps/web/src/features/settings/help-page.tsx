import { useTranslation } from "react-i18next";
import { ExternalLink, Mail } from "lucide-react";
import { SITE_URL } from "@/components/legal-links";
import { Page } from "@/components/page";
import { APP_VERSION } from "@/lib/app-version";
import { SettingsHeader } from "./settings-parts";

const SUPPORT_EMAIL = "soporte@cuentalibre.es";
const RELEASE_NOTES_URL = `${SITE_URL || "https://cuentalibre.es"}/docs/novedades`;
const linkClass =
  "flex min-w-0 items-center gap-3 px-4 py-3.5 font-medium text-foreground no-underline hover:bg-accent focus-visible:bg-accent";

export function HelpPage() {
  const { t } = useTranslation();
  const version = APP_VERSION && t("help.version", { version: APP_VERSION });
  // RFC 6068 uses CRLF for line breaks in the prefilled body.
  const body = version ? `?body=${encodeURIComponent(`\r\n\r\n${version}`)}` : "";

  return (
    <Page>
      <SettingsHeader title={t("help.title")} />

      <div className="flex max-w-lg flex-col gap-3">
        <div className="divide-y divide-divider surface">
          {SITE_URL && (
            <a href={`mailto:${SUPPORT_EMAIL}${body}`} className={linkClass}>
              <Mail className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              {t("help.contact")}
            </a>
          )}
          <a href={RELEASE_NOTES_URL} target="_blank" rel="noreferrer" className={linkClass}>
            <ExternalLink className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            {t("help.news")}
          </a>
        </div>
        {version && <p className="m-0 text-sm text-muted-foreground">{version}</p>}
      </div>
    </Page>
  );
}
