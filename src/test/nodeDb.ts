/**
 * Test-only Db backed by Node's built-in SQLite (node:sqlite, Node 22+), so migrations and
 * queries run against a real SQLite engine in Jest instead of a mock.
 */
import type { Db } from '@/db/types';

type Param = string | number | null;

function toArgs(params: unknown[]): Param[] {
  if (params.length === 1 && Array.isArray(params[0])) return params[0] as Param[];
  return params as Param[];
}

export function createTestDb(): Db {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const plain = <T>(row: unknown): T => (row ? ({ ...(row as object) } as T) : (row as T));

  const db = {
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async runAsync(sql: string, ...params: unknown[]) {
      const r = raw.prepare(sql).run(...toArgs(params));
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    async getFirstAsync<T>(sql: string, ...params: unknown[]) {
      const row = raw.prepare(sql).get(...toArgs(params));
      return row ? plain<T>(row) : null;
    },
    async getAllAsync<T>(sql: string, ...params: unknown[]) {
      return raw.prepare(sql).all(...toArgs(params)).map((r: unknown) => plain<T>(r));
    },
    async withTransactionAsync(fn: () => Promise<void>) {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db as unknown as Db;
}
