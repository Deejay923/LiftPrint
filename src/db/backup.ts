import { backfillBarcodeNorm, normaliseServingKeys } from './foods';
import { ensureBuiltinSchemes } from './schemes';
import { SCHEMA_VERSION, TABLE_KEY, TABLES, type TableName } from './schema';
import { runInTransaction } from './tx';
import type { Db } from './types';

export const BACKUP_APP_ID = 'fitness-app';

export interface Backup {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  tables: Partial<Record<TableName, Record<string, unknown>[]>>;
  /** Tombstones (v6+): rows deleted on the exporting phone, so a merge doesn't bring them back. */
  deleted?: Tombstone[];
}

export interface Tombstone {
  tbl: string;
  key: string;
  deleted_at: string;
}

export type ImportMode = 'replace' | 'merge';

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
    deleted: await db.getAllAsync<Tombstone>(`SELECT tbl, key, deleted_at FROM deleted_rows ORDER BY tbl, key`),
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
  if (b.deleted !== undefined && !Array.isArray(b.deleted)) {
    throw new BackupError("That file isn't a backup from this app.");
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
 * replace: wipes every table, then inserts the backup (and takes on its tombstones).
 * merge: upserts each row; on conflict the row with the newer updated_at wins. Deletions win over
 * older copies, both ways: a row deleted here after the backup's copy was last edited stays
 * deleted, and a row the backup's phone deleted is removed here unless it was edited here since.
 * A row skipped that way takes its children with it (or, for an optional link such as an entry's
 * food, the link is cleared), as the delete did.
 * `restoreDeleted` (merge only, off by default) ignores this phone's deletions for this import, so
 * rows deleted here by mistake come back from the backup (and are no longer remembered as deleted).
 * Runs in one transaction, so a bad file changes nothing.
 */
export async function importBackup(
  db: Db,
  backup: Backup,
  mode: ImportMode,
  opts: { restoreDeleted?: boolean } = {},
): Promise<ImportResult> {
  // Replace would delete the workout on screen; merge can clash with the backup's own
  // in-progress workout (only one may be active). Either way the user should finish first.
  const active = await db.getFirstAsync(`SELECT id FROM workouts WHERE status = 'active' LIMIT 1`);
  if (active) {
    throw new BackupError('Finish or discard the workout in progress first, then import the backup.');
  }
  const tombstones = (backup.deleted ?? []).filter(
    (t): t is Tombstone =>
      !!t && (TABLES as readonly string[]).includes(t.tbl) && typeof t.key === 'string' && typeof t.deleted_at === 'string',
  );
  let count = 0;
  await runInTransaction(db, async () => {
    if (mode === 'replace') {
      for (const table of [...TABLES].reverse()) {
        await db.runAsync(`DELETE FROM ${table}`);
      }
      // The wipe above isn't something to remember: the backup's own tombstones are added below.
      await db.runAsync(`DELETE FROM deleted_rows`);
      // Built-in schemes are referenced by exercises and routines; older backups don't have them.
      await ensureBuiltinSchemes(db);
    } else {
      await applyTombstones(db, tombstones);
    }
    const local = new Map<string, string>();
    if (mode === 'merge' && !opts.restoreDeleted) {
      for (const t of await db.getAllAsync<Tombstone>(`SELECT tbl, key, deleted_at FROM deleted_rows`)) {
        local.set(`${t.tbl}\u0000${t.key}`, t.deleted_at);
      }
    }
    /** Keys of rows skipped because they were deleted, per table, so their children follow. */
    const skipped = new Map<string, Set<string>>();
    const skip = (table: string, key: unknown) => {
      if (!skipped.has(table)) skipped.set(table, new Set());
      skipped.get(table)!.add(String(key));
    };
    for (const table of TABLES) {
      const rows = backup.tables[table] ?? [];
      if (rows.length === 0) continue;
      const known = await columnsOf(db, table);
      const fks = await db.getAllAsync<{ table: string; from: string; on_delete: string }>(`PRAGMA foreign_key_list(${table})`);
      const key = TABLE_KEY[table];
      for (const original of rows) {
        // Built-in schemes come from the app's code (ensureBuiltinSchemes); only the user's edits to their sets travel in a file.
        if (table === 'set_schemes' && Number(original.is_builtin) === 1 && original.description !== 'edited') continue;
        const row = { ...original };
        const deletedAt = local.get(`${table}\u0000${String(row[key])}`);
        if (deletedAt && deletedAt >= String(row.updated_at ?? '')) {
          skip(table, row[key]);
          continue;
        }
        let orphan = false;
        for (const fk of fks) {
          const v = row[fk.from];
          if (v == null || !skipped.get(fk.table)?.has(String(v))) continue;
          if (fk.on_delete === 'SET NULL') row[fk.from] = null;
          else orphan = true;
        }
        if (orphan) {
          skip(table, row[key]);
          continue;
        }
        const cols = Object.keys(row).filter((c) => known.has(c));
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => normalise(row[c]));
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
    if (mode === 'replace') await rememberTombstones(db, tombstones);
    // Backups from before v7 carry position-based serving keys and no normalised barcodes.
    await normaliseServingKeys(db);
    await backfillBarcodeNorm(db);
  });
  return { rows: count };
}

/** Merge: deletes rows the backup's phone deleted, unless they were edited here after that. */
async function applyTombstones(db: Db, tombstones: readonly Tombstone[]): Promise<void> {
  for (const t of tombstones) {
    const table = t.tbl as TableName;
    const key = TABLE_KEY[table];
    // The delete trigger records its own tombstone, stamped now; keep the original time instead.
    const r = await db.runAsync(`DELETE FROM ${table} WHERE ${key} = ? AND updated_at <= ?`, t.key, t.deleted_at);
    if (r.changes > 0) {
      await db.runAsync(`UPDATE deleted_rows SET deleted_at = ? WHERE tbl = ? AND key = ?`, t.deleted_at, t.tbl, t.key);
    }
  }
  await rememberTombstones(db, tombstones);
}

/** Records tombstones for rows that aren't here, keeping the later time if one is already recorded. */
async function rememberTombstones(db: Db, tombstones: readonly Tombstone[]): Promise<void> {
  for (const t of tombstones) {
    const key = TABLE_KEY[t.tbl as TableName];
    const present = await db.getFirstAsync(`SELECT 1 FROM ${t.tbl} WHERE ${key} = ?`, t.key);
    if (present) continue;
    await db.runAsync(
      `INSERT INTO deleted_rows (tbl, key, deleted_at) VALUES (?, ?, ?)
       ON CONFLICT(tbl, key) DO UPDATE SET deleted_at = MAX(deleted_at, excluded.deleted_at)`,
      t.tbl, t.key, t.deleted_at,
    );
  }
}

function normalise(v: unknown): string | number | null {
  if (v == null) return null;
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return JSON.stringify(v);
}
