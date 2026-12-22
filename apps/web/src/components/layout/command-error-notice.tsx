import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import i18n from "i18next";
import { CircleAlert, X } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { ApiError } from "@/data/api";
import { onCommandError } from "@/data/backend";
import { refreshBilling } from "@/features/settings/billing-store";

/** What the user reads when the server rejects a change, by the API's error code. */
const MESSAGES: Record<string, string> = {
  get verifactu_unauthorized() {
    return t("verifactu.unauthorized");
  },
  get verifactu_correction() {
    return t("verifactu.invalid");
  },
  get verifactu_stale() {
    return t("verifactu.stale");
  },
  get invoice_collected() {
    return t("verifactu.void.collected");
  },
  get quarter_closed() {
    return t("common.commandErrorNotice.messages.quarterDateClosed");
  },
  get date_out_of_order() {
    return t("common.commandErrorNotice.messages.seriesInvoice");
  },
  get number_taken() {
    return t("common.commandErrorNotice.messages.invoiceNumber");
  },
  get already_issued() {
    return t("common.commandErrorNotice.messages.invoiceIssued");
  },
  get issuer_missing() {
    return t("common.commandErrorNotice.messages.issueInvoicesBusiness");
  },
  get invalid_attachment() {
    return t("common.commandErrorNotice.messages.upload");
  },
  get file_too_large() {
    return t("common.commandErrorNotice.messages.filesAttachments");
  },
  get storage_quota_exceeded() {
    return t("common.commandErrorNotice.messages.businessLimit");
  },
  get subscription_required() {
    return t("common.commandErrorNotice.messages.businessReading");
  },
};

function messageOf(error: unknown) {
  const code = error instanceof ApiError ? error.code : undefined;
  const detail = code === "vies_invalid" ? i18n.t("vies.issue.rejected") : code ? MESSAGES[code] : undefined;
  return t("common.commandErrorNotice.messageOf.message", {
    value: detail ?? t("common.commandErrorNotice.reviewData"),
  });
}

/** Tells the user that a change was rejected by the server and undone, instead of letting it vanish. */
export function CommandErrorNotice() {
  const { t } = useTranslation();
  const [message, setMessage] = useState<string | null>(null);
  useEffect(
    () =>
      onCommandError((error) => {
        console.warn("Change rejected:", error);
        setMessage(messageOf(error));
        // The trial may have ended since the plan loaded: show the read-only banner
        if (error instanceof ApiError && error.code === "subscription_required") void refreshBilling();
      }),
    [],
  );
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start justify-center gap-2 bg-destructive-soft px-4 py-2 text-sm text-destructive"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      <span>{message}</span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("common.commandErrorNotice.closeNotice")}
        onClick={() => setMessage(null)}
        className="-my-1.5"
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
