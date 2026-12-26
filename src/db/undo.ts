/**
 * Undo for deletes and inserts. A snapshot is the rows as they were, parent tables first. Restoring
 * inserts them again; the insert trigger removes the delete's tombstone (otherwise a later backup
 * merge would delete the rows again). Undoing an insert deletes the new rows and their tombstones:
 * rows that lived a few seconds never reached a backup.
 */
import type { TableName } from './schema';
import { runInTransaction } from './tx';
import type { Db } from './types';

export type SnapshotRow = Record<string, string | number | null>;

/** Rows of one table, in the order they must be inserted. Groups go parent before child. */
export interface RowGroup {
  table: TableName;
  rows: SnapshotRow[];
}

/** Rows of `table` whose `column` is one of `values`. */
export async function snapshotRows(
  db: Db,
  table: TableName,
  column: string,
  values: readonly string[],
): Promise<SnapshotRow[]> {
  if (values.length === 0) return [];
  return db.getAllAsync<SnapshotRow>(
    `SELECT * FROM ${table} WHERE ${column} IN (${values.map(() => '?').join(', ')})`,
    ...values,
  );
}

/** Diary entries by id. */
export async function snapshotEntries(db: Db, ids: readonly string[]): Promise<RowGroup[]> {
  return [{ table: 'diary_entries', rows: await snapshotRows(db, 'diary_entries', 'id', ids) }];
}

/** A workout with its exercises and sets. */
export async function snapshotWorkout(db: Db, workoutId: string): Promise<RowGroup[]> {
  const workouts = await snapshotRows(db, 'workouts', 'id', [workoutId]);
  const exercises = await snapshotRows(db, 'workout_exercises', 'workout_id', [workoutId]);
  const sets = await snapshotRows(db, 'sets', 'workout_exercise_id', exercises.map((e) => String(e.id)));
  return [
    { table: 'workouts', rows: workouts },
    { table: 'workout_exercises', rows: exercises },
    { table: 'sets', rows: sets },
  ];
}

/** Puts snapshot rows back, all or nothing. */
export async function restoreRows(db: Db, groups: readonly RowGroup[]): Promise<void> {
  await runInTransaction(db, async () => {
    for (const { table, rows } of groups) {
      for (const row of rows) {
        const cols = Object.keys(row);
        await db.runAsync(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          ...cols.map((c) => row[c]),
        );
      }
    }
  });
}

/** Deletes rows that were just inserted, and forgets they were ever there. */
export async function forgetInserted(db: Db, table: 'diary_entries', ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const marks = ids.map(() => '?').join(', ');
  await runInTransaction(db, async () => {
    await db.runAsync(`DELETE FROM ${table} WHERE id IN (${marks})`, ...ids);
    await db.runAsync(`DELETE FROM deleted_rows WHERE tbl = ? AND key IN (${marks})`, table, ...ids);
  });
}
