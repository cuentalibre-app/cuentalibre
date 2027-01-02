import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { Page } from "@/components/page";
import { CatalogImport } from "@/features/catalog/catalog-import";
import { IMPORT_KIND_OPTIONS, type CatalogImportKind } from "@/features/catalog/catalog-transfer";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import { SettingsHeader } from "@/features/settings/settings-parts";
import { CATALOG_IMPORT_PARAMS } from "./transfer-model";
import { WorkbookImport } from "./workbook-import";

/** The spreadsheet of another app or, asked for in the `tipo` query, the catalog. */
export function ImportPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const kind = IMPORT_KIND_OPTIONS.find((o) => CATALOG_IMPORT_PARAMS[o.value] === params.get("tipo"))?.value;

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("transfer.import.importPage.imports")}
          description={kind ? t("transfer.import.importPage.description") : t("importReview.help")}
        />
        {kind ? (
          <CatalogImport
            kind={kind}
            kindField={
              <Field label={t("transfer.import.kindField.typeDetailsImport")} className="w-full max-w-md">
                {(p) => (
                  <GroupedSelect
                    {...p}
                    value={kind}
                    onChange={(v) =>
                      setParams(
                        { tipo: CATALOG_IMPORT_PARAMS[v as CatalogImportKind] },
                        { replace: true, preventScrollReset: true },
                      )
                    }
                    groups={[{ options: IMPORT_KIND_OPTIONS }]}
                  />
                )}
              </Field>
            }
          />
        ) : (
          <WorkbookImport />
        )}
      </Page>
    </TooltipProvider>
  );
}
