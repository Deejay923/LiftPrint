import type { SQLiteDatabase } from 'expo-sqlite';

import type { Db } from './types';

/** Both expo-sqlite's SQLiteDatabase and nodeDb implement withTransactionAsync at runtime. */
type TransactionalDb = Db & Pick<SQLiteDatabase, 'withTransactionAsync'>;

const tails = new WeakMap<Db, Promise<void>>();

/**
 * Runs a SQLite transaction sequentially per `Db` connection.
 *
 * `expo-sqlite`'s `withTransactionAsync` executes raw `BEGIN` / `COMMIT` / `ROLLBACK` on the
 * shared connection with no lock: two overlapping calls cause the second `BEGIN` to fail and its
 * `catch` to `ROLLBACK` the first caller's live transaction. `withExclusiveTransactionAsync`
 * avoids that only by opening a fresh connection, which drops `PRAGMA foreign_keys = ON`.
 * Queuing on the existing connection keeps foreign keys enforced and stops transactions from
 * overlapping each other. It does not isolate plain statements: a `runAsync` issued elsewhere while
 * a transaction is open still runs inside it (same connection), so multi-statement writes that must
 * not interleave belong in here too.
 *
 * Never call `runInTransaction` from inside another one on the same `Db`: the inner call waits for
 * the outer one to finish, which never happens.
 */
export function runInTransaction(db: Db, fn: () => Promise<void>): Promise<void> {
  const prev = tails.get(db) ?? Promise.resolve();
  const next = prev.then(() => (db as TransactionalDb).withTransactionAsync(fn));
  const tail = next.then(
    () => undefined,
    () => undefined,
  );
  tails.set(db, tail);
  void tail.then(() => {
    if (tails.get(db) === tail) tails.delete(db);
  });
  return next;
}
