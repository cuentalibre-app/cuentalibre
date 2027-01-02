import type { StoredReview } from "./import-session";

/*
 * Where a half-done import waits in this browser, by account: IndexedDB, since a workbook may not
 * fit in sessionStorage. Apart from the session, so signing out doesn't load the import's code.
 */

const DATABASE = "cuentalibre-import";
const REVIEWS = "reviews";
/** Raise it when `StoredReview`, or anything in it, changes shape: reviews stored before are dropped. */
const VERSION = 2;

async function inDatabase<T>(run: (reviews: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, VERSION);
    opening.onupgradeneeded = () => {
      const { result } = opening;
      if (result.objectStoreNames.contains(REVIEWS)) result.deleteObjectStore(REVIEWS);
      result.createObjectStore(REVIEWS);
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(REVIEWS, "readwrite");
      const request = run(transaction.objectStore(REVIEWS));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

/** One write at a time, so an older review never lands over a newer one. */
let writes: Promise<unknown> = Promise.resolve();

function write(run: (reviews: IDBObjectStore) => IDBRequest) {
  // Storage blocked or full: the review still lasts until the page reloads
  writes = writes
    .then(() => inDatabase(run))
    .catch((error: unknown) => console.warn("Import review not stored:", error));
  return writes;
}

/** The review the account left halfway, if any. */
export const storedReview = (account: string) =>
  inDatabase<StoredReview | undefined>((reviews) => reviews.get(account)).catch(() => undefined);

/** Keeps the account's review, or removes it with null. */
export const storeReview = (account: string, review: StoredReview | null) =>
  write((reviews) => (review ? reviews.put(review, account) : reviews.delete(account)));

/** Whoever signs in next in this browser mustn't find the file. */
export const forgetImports = () => write((reviews) => reviews.clear());
