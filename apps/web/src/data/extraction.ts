import type { Attachment, PurchaseExtraction } from "@cuentalibre/contracts";
import { t } from "@/i18n";
import { dateLabels } from "@/i18n/dates";
import { ApiError } from "./api";
import { currentBackend } from "./backend";
import { storeNow } from "./files";

/*
 * Reading received invoices and receipts with AI, on servers that have a model
 * set up. The file is stored first, since the server reads it from storage;
 * what comes back is a draft for the form, and nothing is saved.
 */

/** Reads an attachment, storing its file first if it is only in this tab. */
export async function readAttachment(attachment: Attachment): Promise<PurchaseExtraction> {
  const extract = currentBackend().extractPurchase;
  if (!extract) throw new ApiError(503, "ai_unavailable", "Reading documents needs a server.");
  await storeNow(attachment);
  return extract(attachment.id);
}

/** "diciembre": the month after `today`'s, when the monthly limit starts afresh. */
export function nextMonthName(today = new Date()): string {
  return dateLabels.monthInSentence((today.getMonth() + 1) % 12);
}

/** Whether trying the same reading again may work: not when the month's limit is reached, nor for a document too long. */
export const canRetryReading = (error: unknown) =>
  !(error instanceof ApiError && (error.code === "ai_quota_exceeded" || error.code === "document_too_long"));

/** Why a reading failed, for the user. */
export function readingError(error: unknown): string {
  const code = error instanceof ApiError ? error.code : null;
  switch (code) {
    case "ai_quota_exceeded":
      return t("readingUsage.errors.quota", { month: nextMonthName() });
    case "unsupported_file":
      return t("readingUsage.errors.unsupported");
    case "document_too_long":
      return t("readingUsage.errors.tooLong");
    case "file_too_large":
      return t("readingUsage.errors.tooLarge");
    case "ai_unavailable":
      return t("readingUsage.errors.unavailable");
    default:
      return t("readingUsage.errors.failed");
  }
}
