import {
  SAMPLE_MAX_CELL,
  SAMPLE_MAX_COLUMNS,
  SAMPLE_MAX_ROWS,
  SAMPLE_MAX_SHEETS,
  SHEET_KINDS,
} from "@cuentalibre/core";
import { z } from "zod";

/*
 * Telling the structure of a spreadsheet exported by another app with an AI model: what
 * each sheet, column and kind of row holds. The client reads the rows with it.
 */

const cell = z.string().max(SAMPLE_MAX_CELL);
const position = z.int().min(0);

/** The headers and a few rows of each sheet, with personal data masked; never the whole file. */
export const importStructureRequestSchema = z.object({
  fileName: cell,
  sheets: z
    .array(
      z.object({
        name: cell,
        /** Rows by their position in the sheet, from 0. */
        rows: z.array(z.object({ row: position, cells: z.array(cell).max(SAMPLE_MAX_COLUMNS) })).max(SAMPLE_MAX_ROWS),
      }),
    )
    .min(1)
    .max(SAMPLE_MAX_SHEETS),
});
export type ImportStructureRequest = z.infer<typeof importStructureRequestSchema>;

export const importStructureSchema = z.object({
  sheets: z.array(
    z.object({
      /** The sheet's position in the request. */
      sheet: position,
      kind: z.enum(SHEET_KINDS),
      /** The header's position in the sheet, from 0; null when it has none. */
      headerRow: position.nullable(),
      /** Which column of the sheet (from 0) holds each column of the import template; those it lacks are left out. */
      columns: z.record(z.string(), position),
      /** The column that tells kinds of row apart and its values for each; null when every row is a document or a concept. */
      rowKinds: z
        .object({
          source: position,
          document: z.array(z.string()),
          line: z.array(z.string()),
          payment: z.array(z.string()),
        })
        .nullable(),
    }),
  ),
});
export type ImportStructure = z.infer<typeof importStructureSchema>;
