// === TYPES ===

/** Expected failures travel as values. Exceptions are for bugs and the truly unrecoverable. */
export type Result<T, E = StudioError> = { ok: true; value: T } | { ok: false; error: E };

/** Machine-readable failure: what went wrong, in words a person can act on, and whether retrying may help. */
export interface StudioError {
  code: StudioErrorCode;
  message: string;
  retryable: boolean;
}

export type StudioErrorCode =
  | "not-found"
  | "invalid-input"
  | "storage-unavailable"
  | "storage-quota"
  | "storage-failed"
  | "generation-failed"
  | "cancelled";

// === PUBLIC API ===

export function succeed<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function fail(code: StudioErrorCode, message: string, retryable = false): Result<never> {
  return { ok: false, error: { code, message, retryable } };
}
