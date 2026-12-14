import { ensureBuiltinSchemes } from './schemes';
import { SCHEMA_VERSION, TABLES, type TableName } from './schema';
import type { Db } from './types';

export const BACKUP_APP_ID = 'fitness-app';

export interface Backup {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  tables: Partial<Record<TableName, Record<string, unknown>[]>>;
}

export type ImportMode = 'replace' | 'merge';

/** Conflict target per table for merge mode. */
const CONFLICT_KEY: Record<TableName, string> = {
  settings: 'key',
  set_schemes: 'id',
  exercises: 'id',
  routines: 'id',
  routine_exercises: 'id',
  routine_sets: 'id',
  workouts: 'id',
  workout_exercises: 'id',
  sets: 'id',
  foods: 'id',
  saved_meals: 'id',
  saved_meal_items: 'id',
  diary_entries: 'id',
  body_weights: 'date',
};

export async function exportBackup(db: Db): Promise<Backup> {
  const tables: Backup['tables'] = {};
  for (const table of TABLES) {
    tables[table] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${table}`);
  }
  return {
    app: BACKUP_APP_ID,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  };
}

export class BackupError extends Error {}

export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("That file isn't valid JSON.");
  }
  const b = data as Partial<Backup>;
  if (!b || b.app !== BACKUP_APP_ID || typeof b.tables !== 'object' || b.tables == null) {
    throw new BackupError("That file isn't a backup from this app.");
  }
  if (typeof b.schemaVersion !== 'number' || !Number.isInteger(b.schemaVersion) || b.schemaVersion < 1) {
    throw new BackupError("That file isn't a backup from this app.");
  }
  if (b.schemaVersion > SCHEMA_VERSION) {
    throw new BackupError('This backup is from a newer version of the app. Update the app first.');
  }
  // Older backups are accepted as long as their columns still exist (unknown columns are dropped).
  return b as Backup;
}

async function columnsOf(db: Db, table: TableName): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return new Set(rows.map((r) => r.name));
}

export interface ImportResult {
  rows: number;
}

/**
 * replace: wipes every table, then inserts the backup.
 * merge: upserts each row; on conflict the row with the newer updated_at wins.
 * Runs in one transaction, so a bad file changes nothing.
 */
export async function importBackup(db: Db, backup: Backup, mode: ImportMode): Promise<ImportResult> {
  // Replace would delete the workout on screen; merge can clash with the backup's own
  // in-progress workout (only one may be active). Either way the user should finish first.
  const active = await db.getFirstAsync(`SELECT id FROM workouts WHERE status = 'active' LIMIT 1`);
  if (active) {
    throw new BackupError('Finish or discard the workout in progress first, then import the backup.');
  }
  let count = 0;
  await db.withTransactionAsync(async () => {
    if (mode === 'replace') {
      for (const table of [...TABLES].reverse()) {
        await db.runAsync(`DELETE FROM ${table}`);
      }
      // Built-in schemes are referenced by exercises and routines; older backups don't have them.
      await ensureBuiltinSchemes(db);
    }
    for (const table of TABLES) {
      const rows = backup.tables[table] ?? [];
      if (rows.length === 0) continue;
      const known = await columnsOf(db, table);
      for (const row of rows) {
        // Built-in schemes come from the app's code (ensureBuiltinSchemes), never from a file.
        if (table === 'set_schemes' && Number(row.is_builtin) === 1) continue;
        const cols = Object.keys(row).filter((c) => known.has(c));
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => normalise(row[c]));
        const key = CONFLICT_KEY[table];
        let sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`;
        if (mode === 'merge') {
          const updates = cols
            .filter((c) => c !== key)
            .map((c) => `${c} = excluded.${c}`)
            .join(', ');
          sql += updates
            ? ` ON CONFLICT(${key}) DO UPDATE SET ${updates} WHERE excluded.updated_at > ${table}.updated_at`
            : ` ON CONFLICT(${key}) DO NOTHING`;
        }
        await db.runAsync(sql, ...values);
        count++;
      }
    }
  });
  return { rows: count };
}

function normalise(v: unknown): string | number | null {
  if (v == null) return null;
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return JSON.stringify(v);
}
