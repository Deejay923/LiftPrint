/**
 * @jest-environment node
 *
 * Backups and custom exercises that joined a movement (schema v14). Export is SELECT *, so the
 * join columns travel; import keeps only columns this schema has, so a v13 file (no columns)
 * brings its customs back unjoined. Merge: the newer row wins, by updated_at, join included.
 */
import { customWay } from '@/lib/movementView';
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup, type Backup } from '../backup';
import { createCustomExercise, getExercise, listJoinedCustoms, setExerciseWay } from '../exercises';
import { migrateDb } from '../schema';
import type { Db } from '../types';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const KNEELING = { movementId: 'row', values: { equipment: 'Cable', style: 'Kneeling' } };

async function freshDb(): Promise<Db> {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

const custom = (db: Db, name: string, way: typeof KNEELING | null = KNEELING) =>
  createCustomExercise(db, { name, primary_muscle: 'upper_back', equipment: 'cable', log_type: 'weight_reps', load_type: 'total', is_compound: true, is_unilateral: false, way });

const roundTrip = async (db: Db): Promise<Backup> => parseBackup(JSON.stringify(await exportBackup(db)));

/** The same backup as a v13 app would have written it: no join columns on any exercise row. */
function asV13(b: Backup): Backup {
  const exercises = (b.tables.exercises ?? []).map((r) => {
    const { movement_id: _m, axis_values: _a, ...rest } = r as Record<string, unknown>;
    return rest;
  });
  return parseBackup(JSON.stringify({ ...b, schemaVersion: 13, tables: { ...b.tables, exercises } }));
}

const setStamp = (db: Db, id: string, at: string) => db.runAsync(`UPDATE exercises SET updated_at = ? WHERE id = ?`, at, id);

describe('backups carry the join', () => {
  it('a v14 round-trip (replace) keeps movement_id and axis_values', async () => {
    const a = await freshDb();
    const ex = await custom(a, 'Kneeling Cable Row');
    const b = await freshDb();
    await importBackup(b, await roundTrip(a), 'replace');
    const got = await getExercise(b, ex.id);
    expect(customWay(got!)).toEqual(KNEELING);
    expect((await listJoinedCustoms(b)).map((r) => r.id)).toEqual([ex.id]);
  });

  it('a v14 merge into an empty phone keeps the join', async () => {
    const a = await freshDb();
    const ex = await custom(a, 'Kneeling Cable Row');
    const b = await freshDb();
    await importBackup(b, await roundTrip(a), 'merge');
    expect(customWay((await getExercise(b, ex.id))!)).toEqual(KNEELING);
  });

  it.each(['replace', 'merge'] as const)('a v13 backup without the columns imports (%s): customs come back unjoined', async (mode) => {
    const a = await freshDb();
    const ex = await custom(a, 'Kneeling Cable Row');
    const v13 = asV13(await roundTrip(a));
    expect(v13.tables.exercises!.some((r) => 'movement_id' in r)).toBe(false);
    const b = await freshDb();
    await importBackup(b, v13, mode);
    const got = await getExercise(b, ex.id);
    expect(got).toMatchObject({ name: 'Kneeling Cable Row', movement_id: null, axis_values: null });
    expect(customWay(got!)).toBeNull();
  });

  it('merge: the newer row wins, join included, both ways', async () => {
    const a = await freshDb();
    const ex = await custom(a, 'Kneeling Cable Row', null);
    // Phone B got the unjoined custom earlier.
    const b = await freshDb();
    await importBackup(b, await roundTrip(a), 'replace');

    // A joins it later: its row is newer, so B takes the join.
    await setExerciseWay(a, ex.id, KNEELING);
    await setStamp(a, ex.id, '2030-01-02T00:00:00.000Z');
    await setStamp(b, ex.id, '2030-01-01T00:00:00.000Z');
    await importBackup(b, await roundTrip(a), 'merge');
    expect(customWay((await getExercise(b, ex.id))!)).toEqual(KNEELING);

    // B then leaves it, later than A's join: an older backup from A doesn't bring the join back.
    await setExerciseWay(b, ex.id, null);
    await setStamp(b, ex.id, '2030-01-03T00:00:00.000Z');
    await importBackup(b, await roundTrip(a), 'merge');
    expect(await getExercise(b, ex.id)).toMatchObject({ movement_id: null, axis_values: null });
  });

  it('merge: a newer row from a v13 backup updates the other columns and leaves the join alone', async () => {
    const a = await freshDb();
    const ex = await custom(a, 'Kneeling Cable Row');
    const v13 = asV13(await roundTrip(a));
    const row = v13.tables.exercises!.find((r) => r.id === ex.id)!;
    row.setup_note = 'Pad on 3';
    row.updated_at = '2031-01-01T00:00:00.000Z';
    await importBackup(a, v13, 'merge');
    const got = await getExercise(a, ex.id);
    expect(got!.setup_note).toBe('Pad on 3');
    expect(customWay(got!)).toEqual(KNEELING);
  });

  it('a backup row with a corrupt join imports, and simply is not joined', async () => {
    const a = await freshDb();
    const ex = await custom(a, 'Kneeling Cable Row');
    const backup = await roundTrip(a);
    backup.tables.exercises!.find((r) => r.id === ex.id)!.axis_values = '{not json';
    const b = await freshDb();
    await importBackup(b, backup, 'replace');
    expect(customWay((await getExercise(b, ex.id))!)).toBeNull();
  });
});
