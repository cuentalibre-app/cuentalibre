import { useTranslation, Trans } from "react-i18next";
import { Button } from "@cuentalibre/ui/components/button";
import { Notice } from "@/components/page";

/**
 * Shown where an invoice can be issued while the business profile lacks what
 * names the issuer: the server refuses to issue until it's filled in.
 */
export function IssuerNotice({ missing, onComplete }: { missing: string; onComplete: () => void }) {
  const { t } = useTranslation();
  return (
    <Notice role="status" tone="warning">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="m-0 flex-1">
          <Trans
            t={t}
            i18nKey="sales.issuerNotice.issueInvoices"
            values={{ missing }}
            components={{ strong: <strong className="font-semibold" /> }}
          />
        </p>
        <Button size="sm" variant="secondary" className="self-start sm:self-auto" onClick={onComplete}>
          {t("sales.issuerNotice.details")}
        </Button>
      </div>
    </Notice>
  );
}
