import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { CircleAlert, CircleCheck, FileSpreadsheet, TriangleAlert } from "lucide-react";
import {
  applyColumnMap,
  isTemplateHeader,
  matchingColumns,
  spreadsheetHeader,
  sumBy,
  type ColumnMap,
} from "@cuentalibre/core";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { Page } from "@/components/page";
import { CatalogImport } from "@/features/catalog/catalog-import";
import { IMPORT_KIND_OPTIONS, type CatalogImportKind } from "@/features/catalog/catalog-transfer";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import { SettingsHeader } from "@/features/settings/settings-parts";
import { formatDate } from "@/lib/format";
import { currentBackend } from "@/data/backend";
import { readingError } from "@/data/extraction";
import { signInMethods } from "@/features/auth/auth-api";
import { sessionState } from "@/features/auth/session";
import { SpreadsheetError, downloadBlob, readSpreadsheet, xlsxBlob } from "@/lib/xlsx";
import { IMPORT_KINDS, commitImport, previewImport, type ImportKind, type ImportPreview } from "./import-model";
import { ColumnMapper, fileSample, mappingRequest, type FileSample, type MapSource } from "./column-mapper";
import { DropZone } from "./transfer-parts";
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
  const [params, setParams] = useSearchParams();
  const kind = KINDS.find((k) => k.param === params.get("tipo"))?.value ?? "sales";
  // Switching between the catalog and invoices remounts the form, select included: keep its focus
  const picked = useRef(false);
  const keepFocus = (el: HTMLElement | null) => {
    if (!el || !picked.current) return;
    picked.current = false;
    el.querySelector("button")?.focus();
  };

  const kindField = (
    <div ref={keepFocus} className="contents">
      <Field label="Elige el tipo de datos a importar" className="w-full max-w-md">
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
          title="Importaciones"
          description={
            isCatalogKind(kind)
              ? "Sube un Excel o CSV con las columnas de la plantilla y revisa lo que se va a importar antes de confirmarlo. Si el código de un producto ya existe, se actualiza."
              : "Sube un Excel o CSV con las columnas de la plantilla, o tal como lo exporta otro programa: la IA te propone qué columna corresponde a cada dato. Revisa lo que se va a importar antes de confirmarlo. Una factura con varios conceptos ocupa una fila por concepto, con el mismo número."
          }
        />
        {isCatalogKind(kind) ? (
          <CatalogImport kind={kind} kindField={kindField} />
        ) : (
          <DocumentImport kind={kind} kindField={kindField} />
        )}
      </Page>
    </TooltipProvider>
  );
}

function DocumentImport({ kind, kindField }: { kind: ImportKind; kindField: ReactNode }) {
  const config = IMPORT_KINDS[kind];
  const isLocked = useLockedQuarter();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [reading, setReading] = useState(false);
  const [imported, setImported] = useState<{ kind: ImportKind; count: number; contacts: number } | null>(null);
  // Another app's file: its rows, and the map of its columns the user checks before the preview
  const [mapping, setMapping] = useState<{
    table: string[][];
    /** The row with the file's column names: guessed, or picked by the user. */
    headerIndex: number;
    sample: FileSample;
    map: ColumnMap;
    source: MapSource;
  } | null>(null);

  // A preview of another kind no longer applies
  const [shownKind, setShownKind] = useState(kind);
  if (shownKind !== kind) {
    setShownKind(kind);
    setPreview(null);
    setMapping(null);
    setError(null);
  }

  const pick = (picked: File | null) => {
    setFile(picked);
    setPreview(null);
    setMapping(null);
    setError(null);
    setImported(null);
  };

  const read = async () => {
    if (!file) {
      setError("Elige primero el archivo que quieres importar.");
      return;
    }
    setReading(true);
    try {
      const rows = await readSpreadsheet(file);
      setError(null);
      // A file with the template's own header (its first row) goes straight to the preview,
      // with the rates it leaves out worked out from its amounts, as another app's file
      const first = rows.findIndex((row) => row.some((c) => c.trim()));
      if (first >= 0 && isTemplateHeader(kind, rows[first]!)) {
        const table = applyColumnMap(kind, rows, matchingColumns(kind, rows[first]!), first);
        setPreview(previewImport(kind, table, { isLocked }));
        return;
      }
      const found = spreadsheetHeader(rows);
      if (!found) {
        setPreview(previewImport(kind, rows, { isLocked }));
        return;
      }
      setPreview(null);
      void proposeMap(rows, found.index);
    } catch (e) {
      setPreview(null);
      setError(e instanceof SpreadsheetError ? e.message : "No se ha podido leer el archivo.");
    } finally {
      setReading(false);
    }
  };

  /**
   * Maps another app's columns, with the header at `headerIndex`: the names that match the
   * template's, and what the AI proposes where the server has a model.
   */
  const proposeMap = async (table: string[][], headerIndex: number) => {
    const sample = fileSample(table, headerIndex);
    const byName = matchingColumns(kind, sample.header);
    const map = currentBackend().mapImportColumns;
    const demo = sessionState() === "demo";
    const ai = !demo && map && (await signInMethods()).ai;
    setMapping({ table, headerIndex, sample, map: byName, source: demo ? "demo" : ai ? "reading" : "names" });
    if (!ai) return;
    // An answer for another file or header row no longer applies
    const current = (m: typeof mapping) => m?.table === table && m.headerIndex === headerIndex;
    try {
      const { columns } = await map(mappingRequest(kind, sample));
      setMapping((m) => (current(m) ? { ...m!, map: { ...columns, ...byName }, source: "ai" } : m));
    } catch (e) {
      setMapping((m) => (current(m) ? { ...m!, source: { error: readingError(e) } } : m));
    }
  };

  const applyMap = () => {
    if (!mapping) return;
    const table = applyColumnMap(kind, mapping.table, mapping.map, mapping.headerIndex);
    setPreview(previewImport(kind, table, { isLocked }));
    setMapping(null);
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
      xlsxBlob([{ name: config.label, header: [...config.columns], rows: config.sample }]),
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
              ? `Se ha importado 1 ${IMPORT_KINDS[imported.kind].noun[0]}`
              : `Se han importado ${imported.count} ${IMPORT_KINDS[imported.kind].noun[1]}`}
            {imported.contacts > 0 &&
              ` y ${imported.contacts === 1 ? "1 contacto nuevo" : `${imported.contacts} contactos nuevos`}`}
            .
          </span>
          <Link to={IMPORT_KINDS[imported.kind].listPath} className={buttonVariants({ variant: "link" })}>
            Ver {IMPORT_KINDS[imported.kind].listLabel}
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
            Descargar Excel de ejemplo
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
          {reading ? "Leyendo…" : "Continuar"}
        </Button>
      </section>

      {mapping && (
        <ColumnMapper
          kind={kind}
          sample={mapping.sample}
          table={mapping.table}
          headerIndex={mapping.headerIndex}
          onHeaderChange={(index) => void proposeMap(mapping.table, index)}
          map={mapping.map}
          source={mapping.source}
          onChange={(map) => setMapping({ ...mapping, map })}
          onCancel={() => setMapping(null)}
          onContinue={applyMap}
        />
      )}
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
          No se puede importar el archivo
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
      aria-label="Vista previa de la importación"
      className="flex animate-rise-in flex-col overflow-hidden surface"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5">
        <h2 className="m-0 text-lg font-semibold tracking-tight">Vista previa</h2>
        <span className="text-sm">
          <span className="font-semibold">{valid.length}</span>{" "}
          {valid.length === 1 ? `${singular} lista` : `${plural} listas`} para importar ·{" "}
          <span className="amount font-semibold">{formatEUR(total)}</span>
        </span>
        {invalid > 0 && (
          <span className="text-sm text-destructive">
            {invalid} con errores {invalid === 1 ? "no se importará" : "no se importarán"}
          </span>
        )}
        {newContacts.length > 0 && (
          <span className="text-sm text-muted-foreground">
            Se {newContacts.length === 1 ? "creará 1" : `crearán ${newContacts.length}`}{" "}
            {preview.kind === "sales" ? "cliente" : "proveedor"}
            {newContacts.length === 1 ? "" : preview.kind === "sales" ? "s" : "es"} nuevo
            {newContacts.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse">
          <thead>
            <tr className={table.headRow}>
              <th scope="col" className={table.th}>
                Fila
              </th>
              <th scope="col" className={table.th}>
                Número
              </th>
              <th scope="col" className={table.th}>
                Fecha
              </th>
              <th scope="col" className={table.th}>
                {preview.kind === "sales" ? "Cliente" : "Proveedor"}
              </th>
              <th scope="col" className={cn(table.th, "text-right")}>
                Total
              </th>
              <th scope="col" className={table.th}>
                Estado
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
                        <Badge tone="success">Correcta</Badge>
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
          Cancelar
        </Button>
        <Button onClick={onConfirm} disabled={valid.length === 0}>
          Importar {valid.length} {valid.length === 1 ? singular : plural}
        </Button>
      </div>
      {valid.length === 0 && (
        <p className="m-0 px-4 pb-3 text-right text-sm text-muted-foreground">
          Corrige los errores en el archivo y vuelve a subirlo.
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
