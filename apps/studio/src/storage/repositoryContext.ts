import type { Change } from "./storage.types";

/** What every operation needs, passed in rather than reached for. */
export interface RepositoryContext {
  database: IDBDatabase;
  /** ISO 8601 timestamp for "now". */
  now: () => string;
  newId: <Id extends string>() => Id;
}

export function changed(action: Change["action"], record: Change["record"], id: string): Change {
  return { action, record, id };
}
