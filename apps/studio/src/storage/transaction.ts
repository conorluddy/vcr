import { fail, type Result, type StudioError, succeed } from "../domain/result";

// Thin promise layer over IndexedDB. Failures become StudioErrors; nothing escapes as a throw.

// === PUBLIC API ===

export type StoreName =
  | "workspaces"
  | "rounds"
  | "variants"
  | "regions"
  | "judgments"
  | "categories"
  | "assets"
  | "assetBlobs"
  | "counters";

export const DATABASE_NAME = "vcr-studio";
export const DATABASE_VERSION = 1;

/** Thrown inside a transaction body to abort it with a specific error. Never escapes `runTransaction`. */
class Rejection extends Error {
  constructor(readonly studioError: StudioError) {
    super(studioError.message);
  }
}

export function reject(code: StudioError["code"], message: string): never {
  throw new Rejection({ code, message, retryable: false });
}

export function request<T>(source: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, rejectRequest) => {
    source.onsuccess = () => resolve(source.result);
    source.onerror = () => rejectRequest(source.error);
  });
}

export function getAllByIndex<T>(
  tx: IDBTransaction,
  store: StoreName,
  index: string,
  key: IDBValidKey,
): Promise<T[]> {
  return request(tx.objectStore(store).index(index).getAll(key) as IDBRequest<T[]>);
}

export function getRecord<T>(tx: IDBTransaction, store: StoreName, key: string): Promise<T | undefined> {
  return request(tx.objectStore(store).get(key) as IDBRequest<T | undefined>);
}

export async function requireRecord<T>(
  tx: IDBTransaction,
  store: StoreName,
  key: string,
  label: string,
): Promise<T> {
  const record = await getRecord<T>(tx, store, key);
  if (record === undefined) {
    reject("not-found", `No ${label} with ID ${key}. It may have been deleted; reload and try again.`);
  }
  return record;
}

export async function putRecord(tx: IDBTransaction, store: StoreName, value: unknown): Promise<void> {
  await request(tx.objectStore(store).put(value));
}

/** Next value of a per-workspace counter, so labels (R1, M-01) are never reused after a delete. */
export async function nextCounterValue(tx: IDBTransaction, counterKey: string): Promise<number> {
  const stored = await getRecord<{ key: string; value: number }>(tx, "counters", counterKey);
  const value = (stored?.value ?? 0) + 1;
  await putRecord(tx, "counters", { key: counterKey, value });
  return value;
}

/** Runs `work` in one transaction and resolves once it has committed. Any failure rolls everything back. */
export async function runTransaction<T>(
  database: IDBDatabase,
  stores: readonly StoreName[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => Promise<T>,
): Promise<Result<T>> {
  let tx: IDBTransaction;
  try {
    tx = database.transaction([...stores], mode);
  } catch (error) {
    return toFailure(error);
  }
  const committed = new Promise<void>((resolve, rejectCommit) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => rejectCommit(tx.error ?? new DOMException("Transaction aborted", "AbortError"));
  });
  committed.catch(() => undefined);
  try {
    const value = await work(tx);
    await committed;
    return succeed(value);
  } catch (error) {
    abortQuietly(tx);
    return toFailure(error);
  }
}

// === HELPERS ===

function abortQuietly(tx: IDBTransaction): void {
  try {
    tx.abort();
  } catch {
    // Already finished or aborted; nothing left to roll back.
  }
}

function toFailure(error: unknown): Result<never> {
  if (error instanceof Rejection) {
    return { ok: false, error: error.studioError };
  }
  const name = error instanceof DOMException ? error.name : "";
  if (name === "QuotaExceededError") {
    return fail(
      "storage-quota",
      "This browser has no space left for the studio. Free some space or export, then retry.",
    );
  }
  if (name === "InvalidStateError" || name === "SecurityError") {
    return fail(
      "storage-unavailable",
      "This browser is not allowing the studio to save. Private windows often block it.",
    );
  }
  const detail = error instanceof Error ? error.message : String(error);
  return fail("storage-failed", `Saving failed and nothing was changed: ${detail}. Try again.`, true);
}
