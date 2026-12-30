import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useMemo } from "react";
import {
  isInPeriod,
  numberingGaps,
  periodKey,
  periodMonths,
  previousPeriod,
  quarterOfMonth,
  type Period,
  type Quarter,
} from "@cuentalibre/core";
import type { ClosedQuarter } from "@cuentalibre/contracts";
import { useExpenses } from "@/features/purchases/expenses-store";
import { EXPENSES_PATH } from "@/features/purchases/expenses-model";
import { outstanding, PURCHASES_PATH } from "@/features/purchases/purchases-model";
import { usePurchaseInvoices } from "@/features/purchases/purchases-store";
import { KINDS } from "@/features/sales/sales-model";
import { useSalesDocuments } from "@/features/sales/sales-store";

export const CLOSING_PATH = "/cierre-trimestre";

/** "3T 2026" */
export function quarterName(period: Period): string {
  return t("period.quarterLabel", { quarter: period.quarter, year: period.year });
}

/** Shown wherever a closed quarter blocks a change. */
export function lockedMessage(period: Period): string {
  return t("closing.closing.lockedMessage.closedClosing", { quarterName: quarterName(period) });
}

export function closingPath(period: Period): string {
  return `${CLOSING_PATH}?periodo=${periodKey(period)}`;
}

/**
 * One item to review before closing. Warnings are worth fixing first (they change the returns);
 * notices don't block anything.
 */
export interface QuarterCheck {
  id: string;
  tone: "ok" | "warning" | "notice";
  title: string;
  detail: string;
  /** Where to fix it. */
  to?: string;
}

export function useQuarterChecks(period: Period): QuarterCheck[] {
  const { t } = useTranslation();
  const documents = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();

  return useMemo(() => {
    const inQuarter = (isoDate: string) => isInPeriod(isoDate, period);
    const key = periodKey(period);
    const lastMonth = periodMonths(period).at(-1)! + 1;
    const quarterEnd = `${period.year}-${String(lastMonth).padStart(2, "0")}-31`;

    const drafts = documents.filter((d) => d.kind === "draft" && inQuarter(d.issuedOn));
    const invoices = documents.filter((d) => d.kind === "invoice" && d.number !== null);
    // Gaps up to the end of the quarter, within the year: later invoices can't fill them
    const gaps = numberingGaps(
      invoices
        .filter((d) => d.issuedOn.startsWith(String(period.year)) && d.issuedOn <= quarterEnd)
        .map((d) => d.number!),
    );
    const uncollected = invoices.filter((d) => inQuarter(d.issuedOn) && d.status === "pending");
    const quarterPurchases = purchases.filter((p) => inQuarter(p.bookedOn));
    const unpaid = quarterPurchases.filter((p) => outstanding(p) !== 0);
    const quarterExpenses = expenses.filter((e) => inQuarter(e.date));
    const withoutReceipt =
      quarterPurchases.filter((p) => !p.attachments?.length).length +
      quarterExpenses.filter((e) => !e.attachments?.length).length;

    return [
      drafts.length
        ? {
            id: "drafts",
            tone: "warning",
            title: t("closing.closing.quarterChecks.draftsTitle", { count: drafts.length }),
            detail: t("closing.closing.quarterChecks.draftsDetail"),
            to: `${KINDS.draft.path}?periodo=${key}`,
          }
        : {
            id: "drafts",
            tone: "ok",
            title: t("closing.closing.quarterChecks.draftsTitle3"),
            detail: t("closing.closing.quarterChecks.draftsDetail2"),
          },
      gaps.length
        ? {
            id: "numbering",
            tone: "warning",
            title: t("closing.closing.quarterChecks.numberingTitle", { count: gaps.length }),
            detail: t("closing.closing.quarterChecks.numberingDetail", {
              count: gaps.length,
              numbers: gaps.slice(0, 5).join(", ") + (gaps.length > 5 ? "…" : ""),
            }),
            to: `${KINDS.invoice.path}?periodo=${key}`,
          }
        : {
            id: "numbering",
            tone: "ok",
            title: t("closing.closing.quarterChecks.numberingTitle3"),
            detail: t("closing.closing.quarterChecks.numberingDetail2"),
          },
      uncollected.length
        ? {
            id: "uncollected",
            tone: "notice",
            title: t("closing.closing.quarterChecks.uncollectedTitle", { count: uncollected.length }),
            detail: t("closing.closing.quarterChecks.uncollectedDetail"),
            to: `${KINDS.invoice.path}?periodo=${key}`,
          }
        : {
            id: "uncollected",
            tone: "ok",
            title: t("closing.closing.quarterChecks.uncollectedTitle3"),
            detail: t("closing.closing.quarterChecks.uncollectedDetail2"),
          },
      unpaid.length
        ? {
            id: "unpaid",
            tone: "notice",
            title: t("closing.closing.quarterChecks.unpaidTitle", { count: unpaid.length }),
            detail: t("closing.closing.quarterChecks.unpaidDetail"),
            to: `${PURCHASES_PATH}?periodo=${key}`,
          }
        : {
            id: "unpaid",
            tone: "ok",
            title: t("closing.closing.quarterChecks.unpaidTitle3"),
            detail: t("closing.closing.quarterChecks.unpaidDetail2"),
          },
      withoutReceipt
        ? {
            id: "receipts",
            tone: "notice",
            title: t("closing.closing.quarterChecks.receiptsTitle", { count: withoutReceipt }),
            detail: t("closing.closing.quarterChecks.receiptsDetail"),
            to: quarterPurchases.some((p) => !p.attachments?.length)
              ? `${PURCHASES_PATH}?periodo=${key}`
              : `${EXPENSES_PATH}?periodo=${key}`,
          }
        : {
            id: "receipts",
            tone: "ok",
            title: t("closing.closing.quarterChecks.receiptsTitle3"),
            detail: t("closing.closing.quarterChecks.receiptsDetail2"),
          },
    ] satisfies QuarterCheck[];
  }, [t, documents, purchases, expenses, period]);
}

/** True when nothing has been recorded in the quarter yet: no invoices, drafts, purchases or expenses. */
export function useQuarterIsEmpty(period: Period): boolean {
  const documents = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();
  return useMemo(
    () =>
      !documents.some((d) => (d.kind === "invoice" || d.kind === "draft") && isInPeriod(d.issuedOn, period)) &&
      !purchases.some((p) => isInPeriod(p.bookedOn, period)) &&
      !expenses.some((e) => isInPeriod(e.date, period)),
    [documents, purchases, expenses, period],
  );
}

/**
 * The quarter to close next: the last one that has ended, unless it's closed already, in which
 * case the one in progress.
 */
export function quarterToClose(today: Date, closed: ClosedQuarter[]): Period {
  const current: Period = { year: today.getFullYear(), quarter: quarterOfMonth(today.getMonth()) as Quarter };
  const previous = previousPeriod(current);
  return closed.some((c) => c.period === periodKey(previous)) ? current : previous;
}
