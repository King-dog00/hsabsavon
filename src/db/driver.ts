// A minimal database interface so the business logic does not depend on expo-sqlite directly.
// This keeps the repositories testable in Node with an in-memory SQLite database.

export type Param = string | number | null;

export interface DB {
  run(sql: string, params?: Param[]): Promise<{ changes: number }>;
  all<T>(sql: string, params?: Param[]): Promise<T[]>;
  first<T>(sql: string, params?: Param[]): Promise<T | null>;
  exec(sql: string): Promise<void>;
  /** Runs fn atomically. Everything inside must use the provided handle. */
  tx<T>(fn: (t: DB) => Promise<T>): Promise<T>;
}

/** Serializes access so a transaction never interleaves with other queries. */
export function createLock() {
  let tail: Promise<unknown> = Promise.resolve();
  return function withLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = tail.then(fn, fn);
    tail = run.catch(() => undefined);
    return run;
  };
}
