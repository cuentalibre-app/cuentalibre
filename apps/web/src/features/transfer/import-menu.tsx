import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ChevronDown, FileSpreadsheet, FileText, FileUp } from "lucide-react";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@cuentalibre/ui/components/dropdown-menu";
import { cn } from "@cuentalibre/ui/lib/cn";
import { currentBackend } from "@/data/backend";
import { BULK_PATHS } from "@/features/purchases/bulk-reading";
import type { BulkKind } from "@/features/purchases/bulk-reading-model";
import { useCanReadDocuments } from "@/features/purchases/reading";
import { documentImportPath } from "./transfer-model";

/* A list's «Importar»: another app's Excel or CSV and, for purchases, PDFs or photos read with AI. */

const className = "max-lg:size-10 max-lg:px-0";

function Content({ chevron }: { chevron?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <FileUp strokeWidth={1.8} aria-hidden="true" />
      <span className="max-lg:sr-only">{t("importMenu.button")}</span>
      {chevron && <ChevronDown className="-ml-0.5 size-3.5 max-lg:hidden" strokeWidth={2} aria-hidden="true" />}
    </>
  );
}

/** Issued invoices only come from another app's file: the button goes straight to it. */
export function SalesImportButton() {
  return (
    <Link to={documentImportPath("sales")} className={cn(buttonVariants({ variant: "secondary" }), className)}>
      <Content />
    </Link>
  );
}

/**
 * Received invoices and expenses: their PDFs or photos, read with AI (disabled, with the
 * reason, where the server can't read documents), or another app's Excel or CSV.
 */
export function PurchasesImportMenu({ kind }: { kind: BulkKind }) {
  const { t } = useTranslation();
  const canRead = useCanReadDocuments();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" className={className}>
          <Content chevron />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-80">
        <DropdownMenuItem disabled={!canRead} asChild className={cn(!canRead && "h-auto items-start py-2")}>
          <Link to={BULK_PATHS[kind]}>
            <FileText className={cn(!canRead && "mt-0.5")} aria-hidden="true" />
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-3">
                {t("importMenu.documents")}
                <span className="ml-auto rounded-full px-1.5 py-px text-2xs font-semibold tracking-wide tag-cloud">
                  {t("importMenu.aiTag")}
                </span>
              </span>
              {!canRead && (
                <span className="text-xs text-muted-foreground">
                  {currentBackend().extractPurchase
                    ? t("bulkReading.buttonUnavailable")
                    : t("bulkReading.buttonNeedsAccount")}
                </span>
              )}
            </span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={documentImportPath(kind === "invoice" ? "purchases" : "expenses")}>
            <FileSpreadsheet aria-hidden="true" />
            {t("importMenu.spreadsheet")}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
