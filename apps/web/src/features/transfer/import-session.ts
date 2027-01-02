import {
  SAMPLE_MAX_CELL,
  maskText,
  readDocuments,
  sampleSheets,
  type FileDocument,
  type ImportKind,
  type SpreadsheetSheet,
} from "@cuentalibre/core";
import type { ImportStructure } from "@cuentalibre/contracts";
import { currentBackend } from "@/data/backend";
import { readingError } from "@/data/extraction";
import { createStore } from "@/data/store";
import { accountKey } from "@/features/settings/user-store";
import { SpreadsheetError, readWorkbook } from "@/lib/xlsx";
import type { Answers } from "./import-review";
import { storeReview, storedReview } from "./import-storage";

/*
 * The import of another app's spreadsheet under way. It outlives its page, and the review is
 * mirrored to the browser's storage, so it lasts until the user drops the file or signs out.
 */

export interface Workbook {
  name: string;
  sheets: SpreadsheetSheet[];
  structure: ImportStructure["sheets"];
  files: Record<ImportKind, FileDocument[]>;
}

/** The file read and everything the user has answered about it. */
export interface StoredReview {
  workbook: Workbook;
  answers: Answers;
  unchecked: ReadonlySet<string>;
  /** The ID each document was imported with. A rejected one leaves its store, and is to import again. */
  sent: ReadonlyMap<string, string>;
}

interface ImportSession {
  /** Looking for a stored review, reading a file, or neither. */
  status: "restoring" | "reading" | "idle";
  file: File | null;
  error: string | null;
  review: StoredReview | null;
  /** Documents whose answer from the server hasn't come. */
  saving: ReadonlySet<string>;
}

const session = createStore<ImportSession>({
  status: "restoring",
  file: null,
  error: null,
  review: null,
  saving: new Set(),
});
const patch = (changes: Partial<ImportSession>) => session.set({ ...session.get(), ...changes });

export const useImportSession = session.use;

function setReview(review: StoredReview | null) {
  patch({ review });
  const key = accountKey();
  if (key) void storeReview(key, review);
}

let restoring: Promise<void> | undefined;

/** Brings back the review this account left halfway, once per load. */
export function restoreImport() {
  restoring ??= (async () => {
    const key = accountKey();
    const review = key ? await storedReview(key) : undefined;
    patch({ status: "idle", review: review ?? null });
  })();
  return restoring;
}

/** Reads the whole spreadsheet of another app: the model tells its structure, and the rows are read here. */
async function readFile(file: File): Promise<Workbook> {
  const sheets = await readWorkbook(file);
  const { sheets: structure } = await currentBackend().importStructure!({
    fileName: maskText(file.name).slice(0, SAMPLE_MAX_CELL),
    sheets: sampleSheets(sheets),
  });
  return { name: file.name, sheets, structure, files: readDocuments(sheets, structure) };
}

/** Shows the file picked and, where a model can tell its structure, reads it. */
export async function pickImport(file: File | null) {
  const reads = file !== null && !!currentBackend().importStructure;
  patch({ file, error: null, status: reads ? "reading" : "idle" });
  if (!reads) return;
  try {
    setReview({ workbook: await readFile(file), answers: new Map(), unchecked: new Set(), sent: new Map() });
  } catch (e) {
    patch({ error: e instanceof SpreadsheetError ? e.message : readingError(e) });
  } finally {
    patch({ status: "idle" });
  }
}

export function updateReview(change: (review: StoredReview) => Partial<StoredReview>) {
  const { review } = session.get();
  if (review) setReview({ ...review, ...change(review) });
}

/** Drops the file and what was decided about it. What was imported stays in cuentalibre. */
export function closeImport() {
  patch({ file: null, error: null });
  setReview(null);
}

// Documents go to the server one by one: closing the tab before the last one would lose the rest
const warn = (e: BeforeUnloadEvent) => e.preventDefault();

/** Keeps the documents as being saved until the server answers about each. */
export function trackSaves(saves: { key: string; saved: Promise<void> }[]) {
  patch({ saving: new Set([...session.get().saving, ...saves.map((s) => s.key)]) });
  // Adding the same listener again does nothing
  if (saves.length > 0) window.addEventListener("beforeunload", warn);
  for (const { key, saved } of saves) {
    const done = () => {
      const saving = new Set(session.get().saving);
      saving.delete(key);
      patch({ saving });
      if (saving.size === 0) window.removeEventListener("beforeunload", warn);
    };
    void saved.then(done, done);
  }
}
