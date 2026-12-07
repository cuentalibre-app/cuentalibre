import { useEffect, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CircleAlert, Loader2, Sparkles } from "lucide-react";
import {
  MAPPING_MAX_CELL,
  MAPPING_MAX_COLUMNS,
  MAPPING_MAX_ROWS,
  type ColumnMappingRequest,
} from "@cuentalibre/contracts";
import {
  IMPORT_COLUMNS,
  REQUIRED_IMPORT_COLUMNS,
  missingColumns,
  headerCandidates,
  type ColumnMap,
  type ImportKind,
} from "@cuentalibre/core";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { currentBackend } from "@/data/backend";
import { signInMethods } from "@/features/auth/auth-api";
import { sessionState } from "@/features/auth/session";
import { HelpTip } from "@/components/page";
import { GroupedSelect } from "@/features/sales/form-fields";

/*
 * Another app's spreadsheet: which of its columns holds each column of the template.
 * The AI proposes the map, from the header and a few rows; the user checks it here.
 */

/** A file's header and its first rows below it, cut to what the server takes. */
export interface FileSample {
  header: string[];
  rows: string[][];
}

const cut = (row: string[]) => row.slice(0, MAPPING_MAX_COLUMNS).map((c) => c.trim().slice(0, MAPPING_MAX_CELL));

/** The header at `headerIndex` and the rows below it. */
export function fileSample(table: string[][], headerIndex: number): FileSample {
  const rows = table
    .slice(headerIndex + 1)
    .filter((row) => row.some((c) => c.trim()))
    .slice(0, MAPPING_MAX_ROWS);
  return { header: cut(table[headerIndex] ?? []), rows: rows.map(cut) };
}

/** What the server is sent: without `kind`, it also tells which template the file is for. */
export const mappingRequest = (
  kind: ImportKind | undefined,
  sample: FileSample,
  fileName?: string,
): ColumnMappingRequest => ({
  ...(kind && { kind }),
  ...(fileName && { fileName: fileName.slice(0, MAPPING_MAX_CELL) }),
  ...sample,
});

/**
 * Whether the server maps columns with AI: false in the demo and without a server, null
 * until the server answers.
 */
export function useCanMapWithAi(): boolean | null {
  const [can, setCan] = useState<boolean | null>(() =>
    sessionState() === "demo" || !currentBackend().mapImportColumns ? false : null,
  );
  useEffect(() => {
    if (can === false) return;
    let live = true;
    void signInMethods().then((methods) => live && setCan(methods.ai));
    return () => {
      live = false;
    };
  }, []);
  return can;
}

/** How the map was proposed: by the AI (or while it reads), or by matching names only. */
export type MapSource = "reading" | "ai" | { error: string } | "names";

const UNASSIGNED = "-1";

const KIND_OPTIONS: ImportKind[] = ["sales", "purchases", "expenses"];

export function ColumnMapper({
  kind,
  onKindChange,
  sample,
  table,
  headerIndex,
  onHeaderChange,
  map,
  source,
  onChange,
  onCancel,
  onContinue,
}: {
  kind: ImportKind;
  onKindChange: (kind: ImportKind) => void;
  sample: FileSample;
  table: string[][];
  headerIndex: number;
  onHeaderChange: (index: number) => void;
  map: ColumnMap;
  source: MapSource;
  onChange: (map: ColumnMap) => void;
  onCancel: () => void;
  onContinue: () => void;
}) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const idBase = useId();
  const reading = source === "reading";
  const missing = missingColumns(kind, map);

  // The rows shown stay put while the user unassigns one: those required or proposed when the map arrived
  const proposed = useMemo(() => new Set([...REQUIRED_IMPORT_COLUMNS[kind], ...Object.keys(map)]), [kind, source]);
  const columns = IMPORT_COLUMNS[kind].filter((c) => showAll || proposed.has(c));
  const hidden = IMPORT_COLUMNS[kind].length - columns.length;

  const options = [
    { value: UNASSIGNED, label: t("importColumns.unassigned") },
    ...sample.header.map((name, i) => ({ value: String(i), label: name || t("importColumns.unnamed", { n: i + 1 }) })),
  ];
  const exampleOf = (at: number | undefined) =>
    at === undefined ? null : (sample.rows.map((r) => r[at] ?? "").find(Boolean) ?? "");

  const assign = (column: string, value: string) => {
    const next = { ...map };
    if (value === UNASSIGNED) delete next[column];
    else next[column] = Number(value);
    onChange(next);
  };

  return (
    <section aria-label={t("importColumns.title")} className="flex animate-rise-in flex-col overflow-hidden surface">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5">
        <h2 className="m-0 flex items-center gap-1.5 text-lg font-semibold tracking-tight">
          {t("importColumns.title")}
          <HelpTip label={t("importColumns.title")}>{t("importColumns.help")}</HelpTip>
        </h2>
        {reading && (
          <span role="status" className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" strokeWidth={1.8} aria-hidden="true" />
            {t("importColumns.reading")}
          </span>
        )}
        {source === "ai" && (
          <span className="flex items-center gap-1">
            <Badge tone="primary">
              <Sparkles className="size-3" strokeWidth={1.8} aria-hidden="true" />
              {t("importColumns.byAi")}
            </Badge>
            <HelpTip label={t("importColumns.byAi")}>{t("importColumns.byAiHelp")}</HelpTip>
          </span>
        )}
      </div>

      {typeof source === "object" && (
        <p role="alert" className="m-0 flex items-center gap-2 px-4 pb-3 text-sm text-destructive">
          <CircleAlert className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          {source.error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 border-t border-border px-4 py-2.5 md:grid-cols-[minmax(0,17rem)_minmax(0,18rem)] md:items-center">
        <label htmlFor={`${idBase}-kind`} className="text-sm font-medium">
          {t("importColumns.kind")}
        </label>
        <GroupedSelect
          id={`${idBase}-kind`}
          value={kind}
          onChange={(v) => onKindChange(v as ImportKind)}
          groups={[{ options: KIND_OPTIONS.map((k) => ({ value: k, label: t(`importColumns.kinds.${k}`) })) }]}
          disabled={reading}
        />
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 border-t border-border px-4 py-2.5 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:items-center">
        <label htmlFor={`${idBase}-header`} className="flex items-center gap-1.5 text-sm font-medium">
          {t("importColumns.headerRow")}
          <HelpTip label={t("importColumns.headerRow")}>{t("importColumns.headerRowHelp")}</HelpTip>
        </label>
        <GroupedSelect
          id={`${idBase}-header`}
          value={String(headerIndex)}
          onChange={(v) => onHeaderChange(Number(v))}
          groups={[
            {
              options: headerCandidates(table).map((i) => ({
                value: String(i),
                label: t("importColumns.row", {
                  n: i + 1,
                  cells: table[i]!.map((c) => c.trim())
                    .filter(Boolean)
                    .join(" · "),
                }),
              })),
            },
          ]}
          disabled={reading}
        />
      </div>

      <ul className={cn("m-0 flex list-none flex-col p-0", reading && "pointer-events-none opacity-60")}>
        {columns.map((column, i) => {
          const at = map[column];
          const example = exampleOf(at);
          const required = REQUIRED_IMPORT_COLUMNS[kind].includes(column) && missing.includes(column);
          return (
            <li
              key={column}
              className="grid grid-cols-1 gap-x-4 gap-y-1.5 border-t border-border px-4 py-2.5 md:grid-cols-[minmax(0,17rem)_minmax(0,18rem)_minmax(0,1fr)] md:items-center"
            >
              <label htmlFor={`${idBase}-${i}`} className={cn("text-sm font-medium", required && "text-destructive")}>
                {column}
              </label>
              <GroupedSelect
                id={`${idBase}-${i}`}
                aria-invalid={required || undefined}
                value={at === undefined ? UNASSIGNED : String(at)}
                onChange={(v) => assign(column, v)}
                groups={[{ options }]}
                disabled={reading}
              />
              <span className="min-w-0 truncate text-sm text-muted-foreground" title={example ?? undefined}>
                {example === null
                  ? ""
                  : example
                    ? t("importColumns.example", { value: example })
                    : t("importColumns.noExample")}
              </span>
            </li>
          );
        })}
      </ul>

      {missing.length > 0 && !reading && (
        <p className="m-0 border-t border-border px-4 pt-3 text-sm text-destructive">
          {t("importColumns.missing", {
            count: missing.length,
            columns: missing
              .map((c) =>
                c === "Concepto - Base imponible unitaria" ? `«${c}» o «Concepto - Total base imponible»` : `«${c}»`,
              )
              .join(", "),
          })}
        </p>
      )}
      <div
        className={cn(
          "flex flex-wrap items-center gap-2.5 px-4 py-3",
          !(missing.length > 0 && !reading) && "border-t border-border",
        )}
      >
        <Button variant="link" className="px-0" onClick={() => setShowAll(!showAll)}>
          {showAll ? t("importColumns.showAssigned") : t("importColumns.showAll", { count: hidden + columns.length })}
        </Button>
        <span className="ml-auto" />
        <Button variant="secondary" onClick={onCancel}>
          {t("importColumns.cancel")}
        </Button>
        <Button onClick={onContinue} disabled={reading || missing.length > 0}>
          {t("importColumns.continue")}
        </Button>
      </div>
    </section>
  );
}
