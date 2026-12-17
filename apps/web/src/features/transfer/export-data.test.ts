import i18n from "i18next";
import { describe, expect, it } from "vitest";
import { initialExpenses } from "@/mocks/expenses";
import { initialPurchaseInvoices } from "@/mocks/purchases";
import { initialSalesDocuments } from "@/mocks/sales";
import { advancedSheets, type AdvancedOptions } from "./export-data";

const ENGLISH = {
  "sales.sales.status.paidLabel": "Paid",
  "sales.sales.status.overdueLabel": "Overdue",
  "common.pending": "Pending",
  "purchases.purchases.purchaseStatus.paidLabel": "Paid",
  "purchases.expenses.expenseStatus.paidLabel": "Paid",
  "purchases.purchases.assetConditions.newLabel": "New",
  "purchases.purchases.assetConditions.usedLabel": "Used",
  "purchases.purchases.assetCategoryLabels.information": "IT equipment",
  "purchases.purchases.assetCategoryLabels.installations": "Fittings and furniture",
  "sales.sales.clientOf.withoutClient": "No client",
};

const quote = initialSalesDocuments.find((d) => d.kind === "quote")!;
// Quotes can be saved without a client
const quoteWithoutClient = { ...quote, id: "quote-without-client", clientId: "" };

const options: AdvancedOptions = {
  invoices: true,
  invoiceDetail: false,
  payments: false,
  amortizations: true,
  expenses: true,
  quotes: { from: "2000-01-01", to: "2100-12-31" },
  quoteDetail: false,
  deliveryNotes: null,
  deliveryNoteDetail: false,
  contacts: false,
};

describe("advancedSheets", () => {
  // The import reads statuses, conditions and categories back in Spanish
  it("writes its labels in Spanish while the app uses another language", async () => {
    for (const [key, text] of Object.entries(ENGLISH)) i18n.addResource("en", "translation", key, text);
    await i18n.changeLanguage("en");
    try {
      const sheets = advancedSheets(
        {
          documents: [...initialSalesDocuments, quoteWithoutClient],
          purchases: initialPurchaseInvoices,
          expenses: initialExpenses,
          clients: [],
          suppliers: [],
        },
        options,
        { from: "2000-01-01", to: "2100-12-31" },
        new Date(2026, 11, 17),
      );
      const cells = new Set(sheets.flatMap((sheet) => sheet.rows.flat()));
      expect(Object.values(ENGLISH).filter((text) => cells.has(text))).toEqual([]);
      expect(cells.has("Pagada")).toBe(true);
      expect(cells.has("Sin cliente")).toBe(true);
    } finally {
      await i18n.changeLanguage("es");
      i18n.removeResourceBundle("en", "translation");
    }
  });
});
