import { useTranslation, Trans } from "react-i18next";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { CircleAlert, CircleCheck, FileSpreadsheet, TriangleAlert } from "lucide-react";
import { sumBy, type ImportKind } from "@cuentalibre/core";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { Page } from "@/components/page";
import { CatalogImport } from "@/features/catalog/catalog-import";
import { IMPORT_KIND_OPTIONS, type CatalogImportKind } from "@/features/catalog/catalog-transfer";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { useCanReadDocuments } from "@/features/purchases/reading";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import { SettingsHeader } from "@/features/settings/settings-parts";
import { formatDate } from "@/lib/format";
import { SpreadsheetError, downloadBlob, readSpreadsheet, xlsxBlob } from "@/lib/xlsx";
import { IMPORT_KINDS, commitImport, previewImport, type ImportPreview } from "./import-model";
import { DropZone } from "./transfer-parts";
import { WorkbookImport } from "./workbook-import";
import { CATALOG_IMPORT_PARAMS } from "./transfer-model";

const DOCUMENT_KINDS: ImportKind[] = ["sales", "purchases", "expenses"];

type Kind = ImportKind | CatalogImportKind;

const isCatalogKind = (kind: Kind): kind is CatalogImportKind => kind in CATALOG_IMPORT_PARAMS;

/** Every kind of data, in the order of the selector, with its value in the `tipo` query. */
const KINDS: { value: Kind; label: string; param: string }[] = [
  ...DOCUMENT_KINDS.map((k) => ({ value: k, label: IMPORT_KINDS[k].label, param: IMPORT_KINDS[k].param })),
  ...IMPORT_KIND_OPTIONS.map((o) => ({ ...o, param: CATALOG_IMPORT_PARAMS[o.value] })),
];

/** Invoices, expenses and the catalog: one settings page, the kind of data picked at the top. */
export function ImportPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const asked = KINDS.find((k) => k.param === params.get("tipo"))?.value;
  const kind = asked ?? "sales";
  // Without a model, or for a given kind of data, files follow our template
  const canRead = useCanReadDocuments();
  const fromOtherApp = canRead && !asked;
  // Switching between the catalog and invoices remounts the form, select included: keep its focus
  const picked = useRef(false);
  const keepFocus = (el: HTMLElement | null) => {
    if (!el || !picked.current) return;
    picked.current = false;
    el.querySelector("button")?.focus();
  };

  const kindField = (
    <div ref={keepFocus} className="contents">
      <Field label={t("transfer.import.kindField.typeDetailsImport")} className="w-full max-w-md">
        {(p) => (
          <GroupedSelect
            {...p}
            value={kind}
            onChange={(v) => {
              picked.current = true;
              setParams({ tipo: KINDS.find((k) => k.value === v)!.param }, { replace: true, preventScrollReset: true });
            }}
            groups={[{ options: KINDS }]}
          />
        )}
      </Field>
    </div>
  );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("transfer.import.importPage.imports")}
          description={
            fromOtherApp
              ? t("importReview.help")
              : isCatalogKind(kind)
                ? t("transfer.import.importPage.description")
                : t("transfer.import.importPage.description2")
          }
        />
        {canRead && (
          <SegmentedControl
            label={t("importReview.mode.label")}
            className="self-start max-sm:w-full max-sm:[&>button]:flex-1"
            options={[
              { value: "otherApp", label: t("importReview.mode.otherApp") },
              { value: "template", label: t("importReview.mode.template") },
            ]}
            value={fromOtherApp ? "otherApp" : "template"}
            onChange={(mode) =>
              setParams(mode === "template" ? { tipo: KINDS[0]!.param } : {}, {
                replace: true,
                preventScrollReset: true,
              })
            }
          />
        )}
        {fromOtherApp ? (
          <WorkbookImport />
        ) : isCatalogKind(kind) ? (
          <CatalogImport kind={kind} kindField={kindField} />
        ) : (
          <DocumentImport kind={kind} kindField={kindField} />
        )}
      </Page>
    </TooltipProvider>
  );
}

function DocumentImport({ kind, kindField }: { kind: ImportKind; kindField: ReactNode }) {
  const { t } = useTranslation();
  const config = IMPORT_KINDS[kind];
  const isLocked = useLockedQuarter();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [reading, setReading] = useState(false);
  const [imported, setImported] = useState<{ kind: ImportKind; count: number; contacts: number } | null>(null);

  // A preview of another kind no longer applies
  const [shownKind, setShownKind] = useState(kind);
  if (shownKind !== kind) {
    setShownKind(kind);
    setPreview(null);
    setError(null);
  }

  const pick = (picked: File | null) => {
    setFile(picked);
    setPreview(null);
    setError(null);
    setImported(null);
  };

  const read = async () => {
    if (!file) {
      setError(t("transfer.import.read.fileImport"));
      return;
    }
    setReading(true);
    try {
      const rows = await readSpreadsheet(file);
      setPreview(previewImport(kind, rows, { isLocked }));
      setError(null);
    } catch (e) {
      setPreview(null);
      setError(e instanceof SpreadsheetError ? e.message : t("transfer.import.read.readFile"));
    } finally {
      setReading(false);
    }
  };

  const confirm = () => {
    if (!preview) return;
    const valid = preview.items.filter((i) => i.errors.length === 0);
    const names = new Set(valid.map((i) => i.contactName));
    const contacts = preview.newContacts.filter((c) => names.has(c.name)).length;
    const count = commitImport(preview);
    setImported({ kind, count, contacts });
    setPreview(null);
    setFile(null);
  };

  const downloadSample = () =>
    downloadBlob(
      xlsxBlob([{ name: config.label, header: config.columns, rows: config.sample }]),
      `${config.sampleName}.xlsx`,
    );

  return (
    <>
      {imported && (
        <div
          role="status"
          className="flex animate-rise-in flex-wrap gap-2 rounded-xl bg-success-soft px-3.5 py-3 text-sm"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" strokeWidth={1.8} aria-hidden="true" />
          <span className="flex-1">
            {imported.count === 1
              ? t("transfer.import.documentImport.message", { value: IMPORT_KINDS[imported.kind].noun[0] })
              : t("transfer.import.documentImport.message2", {
                  value: imported.count,
                  value2: IMPORT_KINDS[imported.kind].noun[1],
                })}
            {imported.contacts > 0 && t("transfer.import.documentImport.newContacts", { count: imported.contacts })}.
          </span>
          <Link to={IMPORT_KINDS[imported.kind].listPath} className={buttonVariants({ variant: "link" })}>
            {t("transfer.import.documentImport.view", { listLabel: IMPORT_KINDS[imported.kind].listLabel })}
          </Link>
        </div>
      )}

      <section
        className="flex animate-rise-in flex-col gap-5 surface p-5 text-card-foreground"
        style={{ "--i": 1 } as CSSProperties}
      >
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          {kindField}
          <Button variant="secondary" onClick={downloadSample}>
            <FileSpreadsheet strokeWidth={1.8} aria-hidden="true" />
            {t("transfer.import.documentImport.downloadSample")}
          </Button>
        </div>

        <DropZone file={file} onPick={pick} />

        {error && (
          <p role="alert" className="m-0 flex items-center gap-2 text-sm text-destructive">
            <CircleAlert className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            {error}
          </p>
        )}

        <Button className="self-center" onClick={read} disabled={reading}>
          <CircleCheck strokeWidth={1.8} aria-hidden="true" />
          {reading ? t("transfer.import.documentImport.action") : t("common.continue")}
        </Button>
      </section>

      {preview && <Preview preview={preview} onConfirm={confirm} onCancel={() => setPreview(null)} />}
    </>
  );
}

function Preview({
  preview,
  onConfirm,
  onCancel,
}: {
  preview: ImportPreview;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const config = IMPORT_KINDS[preview.kind];
  const valid = preview.items.filter((i) => i.errors.length === 0);
  const invalid = preview.items.length - valid.length;
  const total = sumBy(valid, (i) => i.total);
  const names = new Set(valid.map((i) => i.contactName));
  const newContacts = preview.newContacts.filter((c) => names.has(c.name));
  const [singular, plural] = config.noun;

  if (preview.fileErrors.length)
    return (
      <section className="flex animate-rise-in flex-col gap-2 rounded-xl bg-destructive-soft p-5">
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold tracking-tight text-destructive">
          <CircleAlert className="size-5" strokeWidth={1.8} aria-hidden="true" />
          {t("transfer.import.preview.importFile")}
        </h2>
        {preview.fileErrors.map((e) => (
          <p key={e} className="m-0 text-sm">
            {e}
          </p>
        ))}
      </section>
    );

  return (
    <section
      aria-label={t("transfer.import.preview.viewImport")}
      className="flex animate-rise-in flex-col overflow-hidden surface"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5">
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("transfer.import.preview.view")}</h2>
        <span className="text-sm">
          <Trans
            t={t}
            i18nKey="transfer.import.preview.import"
            values={{
              length: valid.length,
              value: valid.length === 1 ? `${singular} lista` : `${plural} listas`,
              eUR: formatEUR(total),
            }}
            components={{ span: <span className="font-semibold" />, span2: <span className="amount font-semibold" /> }}
          />
        </span>
        {invalid > 0 && (
          <span className="text-sm text-destructive">{t("transfer.import.preview.errors", { count: invalid })}</span>
        )}
        {newContacts.length > 0 && (
          <span className="text-sm text-muted-foreground">
            {t(
              preview.kind === "sales" ? "transfer.import.preview.newClients" : "transfer.import.preview.newSuppliers",
              { count: newContacts.length },
            )}
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse">
          <thead>
            <tr className={table.headRow}>
              <th scope="col" className={table.th}>
                {t("transfer.import.preview.message")}
              </th>
              <th scope="col" className={table.th}>
                {t("transfer.import.preview.number")}
              </th>
              <th scope="col" className={table.th}>
                {t("common.date")}
              </th>
              <th scope="col" className={table.th}>
                {preview.kind === "sales" ? t("navigation.labels.client") : t("navigation.labels.supplier")}
              </th>
              <th scope="col" className={cn(table.th, "text-right")}>
                {t("common.total")}
              </th>
              <th scope="col" className={table.th}>
                {t("common.status")}
              </th>
            </tr>
          </thead>
          <tbody>
            {preview.items.map((item, i) => {
              const ok = item.errors.length === 0;
              return (
                <tr key={`${item.rows[0]}-${i}`} className={cn(table.row, !ok && "bg-destructive-soft/40")}>
                  <td className={cn(table.td, "whitespace-nowrap text-muted-foreground tabular-nums")}>
                    {item.rows.length > 1 ? `${item.rows[0]}–${item.rows.at(-1)}` : item.rows[0]}
                  </td>
                  <td className={cn(table.td, "tabular-nums")}>{item.number || "—"}</td>
                  <td className={cn(table.td, "whitespace-nowrap text-muted-foreground")}>
                    {item.date ? formatDate(item.date) : "—"}
                  </td>
                  <td className={table.td}>{item.contactName || "—"}</td>
                  <td className={cn(table.td, "text-right amount")}>{ok ? formatEUR(item.total) : "—"}</td>
                  <td className={table.td}>
                    {ok ? (
                      <span className="flex items-center gap-2">
                        <Badge tone="success">{t("transfer.import.preview.badge")}</Badge>
                        {item.warnings.length > 0 && <Warnings warnings={item.warnings} />}
                      </span>
                    ) : (
                      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm text-destructive">
                        {item.errors.map((e) => (
                          <li key={e}>{e}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border px-4 py-3">
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button onClick={onConfirm} disabled={valid.length === 0}>
          {t("transfer.import.preview.import2", {
            length: valid.length,
            value: valid.length === 1 ? singular : plural,
          })}
        </Button>
      </div>
      {valid.length === 0 && (
        <p className="m-0 px-4 pb-3 text-right text-sm text-muted-foreground">
          {t("transfer.import.preview.errorsFile")}
        </p>
      )}
    </section>
  );
}

function Warnings({ warnings }: { warnings: string[] }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="flex cursor-default items-center gap-1 text-xs font-medium text-warning">
          <TriangleAlert className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
          {warnings.length} {warnings.length === 1 ? "aviso" : "avisos"}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-80">
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
