import { useMemo } from "react";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { useContacts } from "@/features/contacts/contacts-store";
import { useExpenses } from "@/features/purchases/expenses-store";
import { usePurchaseInvoices } from "@/features/purchases/purchases-store";
import { useSalesDocuments } from "@/features/sales/sales-store";
import { reviewDocuments } from "./import-review";
import { useImportSession, type StoredReview } from "./import-session";

/** The review as the file, the user's answers and what is in cuentalibre leave it. */
export function useReview({ workbook, answers, sent }: StoredReview) {
  const { saving } = useImportSession();
  const isLocked = useLockedQuarter();
  const sales = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();
  const clients = useContacts("client");
  const suppliers = useContacts("supplier");
  // Contacts are read from their stores: a new one may own a tax ID of the file
  return useMemo(() => {
    const stored = new Set([...sales, ...purchases, ...expenses].map((d) => d.id));
    const imported = new Map([...sent].filter(([, id]) => stored.has(id)));
    return reviewDocuments(workbook.files, answers, { isLocked, saving, imported });
  }, [workbook, answers, isLocked, saving, sent, sales, purchases, expenses, clients, suppliers]);
}
