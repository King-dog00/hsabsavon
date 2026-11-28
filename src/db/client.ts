import * as SQLite from 'expo-sqlite';
import { createLock, type DB, type Param } from './driver';
import { migrate } from './schema';

let instance: DB | null = null;
let opening: Promise<DB> | null = null;

function wrap(raw: SQLite.SQLiteDatabase): DB {
  const lock = createLock();
  const make = (inTx: boolean): DB => {
    const guard = <T>(fn: () => Promise<T>) => (inTx ? fn() : lock(fn));
    const self: DB = {
      run: (sql, params: Param[] = []) =>
        guard(async () => {
          const r = await raw.runAsync(sql, params);
          return { changes: r.changes };
        }),
      all: <T>(sql: string, params: Param[] = []) => guard(() => raw.getAllAsync<T>(sql, params)),
      first: <T>(sql: string, params: Param[] = []) => guard(() => raw.getFirstAsync<T>(sql, params)),
      exec: (sql) => guard(() => raw.execAsync(sql)),
      // All access goes through one lock, so a transaction never interleaves with other queries.
      tx: <T>(fn: (t: DB) => Promise<T>) => {
        if (inTx) return fn(self);
        return lock(async () => {
          let result: T | undefined;
          await raw.withTransactionAsync(async () => {
            result = await fn(make(true));
          });
          return result as T;
        });
      },
    };
    return self;
  };
  return make(false);
}

async function open(): Promise<DB> {
  const raw = await SQLite.openDatabaseAsync('hanouti.db');
  try {
    await raw.execAsync('PRAGMA journal_mode = WAL;');
  } catch {
    // not supported everywhere (web); the default journal is fine
  }
  await raw.execAsync('PRAGMA foreign_keys = ON;');
  const db = wrap(raw);
  await migrate(db);
  return db;
}

export function initDb(): Promise<DB> {
  if (instance) return Promise.resolve(instance);
  if (!opening) {
    opening = open().then(
      (db) => {
        instance = db;
        return db;
      },
      (e) => {
        opening = null;
        throw e;
      },
    );
  }
  return opening;
}

/** The opened database. The root layout only renders screens after initDb() resolved. */
export function getDb(): DB {
  if (!instance) throw new Error('Database not initialised');
  return instance;
}
