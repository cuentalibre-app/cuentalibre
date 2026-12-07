import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { CircleAlert, CircleCheck, FileSpreadsheet, Sparkles, TriangleAlert } from "lucide-react";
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
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { DemoNotice } from "@/components/demo-notice";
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
import {
  ColumnMapper,
  fileSample,
  mappingRequest,
  useCanMapWithAi,
  type FileSample,
  type MapSource,
} from "./column-mapper";
import { DropZone } from "./transfer-parts";
import { CATALOG_IMPORT_PARAMS } from "./transfer-model";

const DOCUMENT_KINDS: ImportKind[] = ["sales", "purchases", "expenses"];

/** Invoices or expenses, the AI telling which from the file. */
const AUTO = "auto";
type DocumentKind = ImportKind | typeof AUTO;
type Kind = DocumentKind | CatalogImportKind;

const isCatalogKind = (kind: Kind): kind is CatalogImportKind => kind in CATALOG_IMPORT_PARAMS;

/** Importing with AI (it reads any app's export) or by hand (the template's columns). */
type Mode = "ai" | "manual";
const MODE_PARAMS: Record<Mode, string> = { ai: "ia", manual: "manual" };

/** Every kind of data imported by hand, in the order of the selector, with its value in the `tipo` query. */
const KIND_OPTIONS: { value: Kind; label: string; param: string }[] = [
  ...DOCUMENT_KINDS.map((k) => ({ value: k, label: IMPORT_KINDS[k].label, param: IMPORT_KINDS[k].param })),
  ...IMPORT_KIND_OPTIONS.map((o) => ({ ...o, param: CATALOG_IMPORT_PARAMS[o.value] })),
];

/**
 * Invoices, expenses and the catalog: one settings page. With AI (in beta) the file goes
 * as another app exported it and the AI tells the kind of data; by hand it has the
 * template's columns and the kind is picked at the top.
 */
export function ImportPage() {
  const [params, setParams] = useSearchParams();
  const canAi = useCanMapWithAi();
  const demo = sessionState() === "demo";
  // The demo offers AI too, to show it; a server without a model imports by hand only
  const offersAi = demo || canAi !== false;
  const mode: Mode = offersAi && params.get("modo") !== MODE_PARAMS.manual ? "ai" : "manual";
  // A list's «Importar» names the kind; else the AI tells it, or by hand it starts on issued invoices
  const named = KIND_OPTIONS.find((k) => k.param === params.get("tipo"))?.value;
  const kind: Kind = mode === "ai" ? (named && !isCatalogKind(named) ? named : AUTO) : (named ?? "sales");
  const setQuery = (next: { modo?: string; tipo?: string }) =>
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)) as Record<string, string>, {
      replace: true,
      preventScrollReset: true,
    });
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
              setQuery({ modo: MODE_PARAMS.manual, tipo: KIND_OPTIONS.find((k) => k.value === v)!.param });
            }}
            groups={[{ options: KIND_OPTIONS }]}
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
            mode === "ai"
              ? "Con IA (en pruebas): sube el Excel o CSV tal como lo exporta tu programa anterior. La IA reconoce si son facturas emitidas, recibidas o gastos y qué columna corresponde a cada dato, y lo revisas y corriges antes de importar nada. Manual: sube un Excel o CSV con las columnas de la plantilla."
              : isCatalogKind(kind)
                ? "Sube un Excel o CSV con las columnas de la plantilla y revisa lo que se va a importar antes de confirmarlo. Si el código de un producto ya existe, se actualiza."
                : "Sube un Excel o CSV con las columnas de la plantilla y revisa lo que se va a importar antes de confirmarlo. Una factura con varios conceptos ocupa una fila por concepto, con el mismo número."
          }
        />
        {offersAi && (
          <SegmentedControl
            label="Cómo importar"
            className="animate-rise-in self-start"
            value={mode}
            onChange={(m) => setQuery({ modo: MODE_PARAMS[m], tipo: params.get("tipo") ?? undefined })}
            options={[
              { value: "ai", label: "Con IA" },
              { value: "manual", label: "Manual con plantilla" },
            ]}
          />
        )}
        {isCatalogKind(kind) ? (
          <CatalogImport kind={kind} kindField={kindField} />
        ) : (
          <DocumentImport
            key={mode}
            kind={kind}
            kindField={mode === "ai" ? <AiTitle kind={kind} /> : kindField}
            ai={mode === "ai"}
            demo={demo}
          />
        )}
      </Page>
    </TooltipProvider>
  );
}

/** Heads the AI's card in place of the kind selector, the AI telling the kind unless a list named it; its Beta tag explains, on hover or tap, that it can be wrong. */
function AiTitle({ kind }: { kind: DocumentKind }) {
  return (
    <h2 className="m-0 flex items-center gap-2.5 text-base font-semibold tracking-tight">
      <Sparkles className="size-[18px] text-primary" strokeWidth={1.8} aria-hidden="true" />
      {kind === AUTO ? "Importar con IA" : `Importar ${IMPORT_KINDS[kind].label.toLowerCase()} con IA`}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label="Beta: qué significa"
            data-help-tip=""
            className="cursor-help rounded-full border-0 px-2 py-0.5 text-2xs font-semibold tracking-wide tag-cloud uppercase"
          >
            Beta
          </button>
        </TooltipTrigger>
        <TooltipContent className="block max-w-72 leading-snug font-normal">
          La importación con IA está en pruebas y puede equivocarse. Revisa las columnas que propone y la vista previa
          antes de importar, y comprueba después los datos importados.
        </TooltipContent>
      </Tooltip>
    </h2>
  );
}

/** The template whose own header the file has, if any: such a file needs no column map. */
function templateKind(kinds: ImportKind[], header: string[]): ImportKind | undefined {
  return kinds.find((k) => isTemplateHeader(k, header));
}

function DocumentImport({
  kind,
  kindField,
  ai,
  demo,
}: {
  kind: DocumentKind;
  kindField: ReactNode;
  /** Whether another app's file goes through the AI's column map; by hand only the template is read. */
  ai: boolean;
  demo: boolean;
}) {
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
    /** The template it goes to: picked, or told by the AI. */
    kind: ImportKind;
    /** Whether the user or the page picked the kind, rather than the AI. */
    kindPicked: boolean;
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
      // A file with a template's own header (its first row) goes straight to the preview,
      // with the rates it leaves out worked out from its amounts, as another app's file
      const first = rows.findIndex((row) => row.some((c) => c.trim()));
      const template = first >= 0 && templateKind(kind === AUTO ? DOCUMENT_KINDS : [kind], rows[first]!);
      if (template) {
        const table = applyColumnMap(template, rows, matchingColumns(template, rows[first]!), first);
        setPreview(previewImport(template, table, { isLocked }));
        return;
      }
      // By hand only the template is read: the preview says which of its columns are missing
      const found = spreadsheetHeader(rows);
      if (!found || !ai) {
        setPreview(previewImport(kind === AUTO ? "sales" : kind, rows, { isLocked }));
        return;
      }
      setPreview(null);
      void proposeMap(rows, found.index, kind === AUTO ? undefined : kind, file.name);
    } catch (e) {
      setPreview(null);
      setError(e instanceof SpreadsheetError ? e.message : "No se ha podido leer el archivo.");
    } finally {
      setReading(false);
    }
  };

  /**
   * Maps another app's columns, with the header at `headerIndex`, to `target`'s template, or
   * to the one the AI tells without it: the names that match the template's, and what the AI
   * proposes where the server has a model.
   */
  const proposeMap = async (table: string[][], headerIndex: number, target: ImportKind | undefined, name?: string) => {
    const sample = fileSample(table, headerIndex);
    const map = currentBackend().mapImportColumns;
    const useAi = map && (await signInMethods()).ai;
    // Without AI nothing tells the kind: issued invoices, which the user can change
    const shown = target ?? "sales";
    const byName = (k: ImportKind) => matchingColumns(k, sample.header);
    setMapping({
      table,
      headerIndex,
      kind: shown,
      kindPicked: target !== undefined,
      sample,
      map: byName(shown),
      source: useAi ? "reading" : "names",
    });
    if (!useAi) return;
    // An answer for another file, header row or kind no longer applies
    const current = (m: typeof mapping) =>
      m?.table === table && m.headerIndex === headerIndex && (target === undefined || m.kind === target);
    try {
      const answer = await map(mappingRequest(target, sample, name));
      setMapping((m) =>
        current(m) ? { ...m!, kind: answer.kind, map: { ...answer.columns, ...byName(answer.kind) }, source: "ai" } : m,
      );
    } catch (e) {
      setMapping((m) => (current(m) ? { ...m!, source: { error: readingError(e) } } : m));
    }
  };

  const applyMap = () => {
    if (!mapping) return;
    const table = applyColumnMap(mapping.kind, mapping.table, mapping.map, mapping.headerIndex);
    setPreview(previewImport(mapping.kind, table, { isLocked }));
    setMapping(null);
  };

  const confirm = () => {
    if (!preview) return;
    const valid = preview.items.filter((i) => i.errors.length === 0);
    const names = new Set(valid.map((i) => i.contactName));
    const contacts = preview.newContacts.filter((c) => names.has(c.name)).length;
    const count = commitImport(preview);
    setImported({ kind: preview.kind, count, contacts });
    setPreview(null);
    setFile(null);
  };

  const sampleKind = kind === AUTO ? null : kind;
  const downloadSample = () => {
    if (!sampleKind) return;
    const config = IMPORT_KINDS[sampleKind];
    downloadBlob(
      xlsxBlob([{ name: config.label, header: [...config.columns], rows: config.sample }]),
      `${config.sampleName}.xlsx`,
    );
  };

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
          {sampleKind && !ai && (
            <Button variant="secondary" onClick={downloadSample}>
              <FileSpreadsheet strokeWidth={1.8} aria-hidden="true" />
              Descargar Excel de ejemplo
            </Button>
          )}
        </div>

        {ai && demo ? (
          <DemoNotice>
            En la demo no se leen archivos con IA. Crea una cuenta para importar tal cual el Excel o CSV de tu programa
            anterior, o usa la importación manual con plantilla.
          </DemoNotice>
        ) : (
          <DropZone file={file} onPick={pick} ai={ai} />
        )}

        {error && (
          <p role="alert" className="m-0 flex items-center gap-2 text-sm text-destructive">
            <CircleAlert className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            {error}
          </p>
        )}

        <div className={cn("flex flex-col items-center gap-2", ai && demo && "hidden")}>
          <Button onClick={read} disabled={reading}>
            {ai ? (
              <Sparkles strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <CircleCheck strokeWidth={1.8} aria-hidden="true" />
            )}
            {reading ? "Leyendo…" : ai ? "Leer con IA" : "Continuar"}
          </Button>
        </div>
      </section>

      {mapping && (
        <ColumnMapper
          kind={mapping.kind}
          onKindChange={(k) => void proposeMap(mapping.table, mapping.headerIndex, k)}
          sample={mapping.sample}
          table={mapping.table}
          headerIndex={mapping.headerIndex}
          onHeaderChange={(index) =>
            void proposeMap(mapping.table, index, mapping.kindPicked ? mapping.kind : undefined, file?.name)
          }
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
