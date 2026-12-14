/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup } from '../backup';
import { deleteWeighIn, getWeighIn, importHealthWeights, listWeighIns, saveWeighIn } from '../bodyweight';
import { migrateDb } from '../schema';
import { loadSuggestion, workoutsDoneOn } from '../today';
import { forgetInserted, restoreRows, snapshotEntries, snapshotWorkout } from '../undo';
import { appendEntries, deleteEntry, dayEntries } from '../diary';
import { deleteWorkout } from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

describe('weigh-ins', () => {
  it('saves, replaces and deletes by date', async () => {
    const db = await freshDb();
    await saveWeighIn(db, '2026-12-10', 80, 80, 'kg');
    await saveWeighIn(db, '2026-12-10', 81, 81, 'kg');
    await saveWeighIn(db, '2026-12-12', 79, 174.2, 'lb');
    expect((await listWeighIns(db)).map((w) => [w.date, w.weight_kg])).toEqual([['2026-12-10', 81], ['2026-12-12', 79]]);
    expect((await listWeighIns(db, '2026-12-11')).map((w) => w.date)).toEqual(['2026-12-12']);
    await deleteWeighIn(db, '2026-12-10');
    expect(await getWeighIn(db, '2026-12-10')).toBeNull();
  });

  it('imports one Health Connect reading per day (the latest) and never overwrites the app entry', async () => {
    const db = await freshDb();
    await saveWeighIn(db, '2026-12-10', 80, 80, 'kg');
    const n = await importHealthWeights(db, [
      { kg: 90, time: new Date(2026, 11, 10, 8).toISOString() }, // same day as an app entry: skipped
      { kg: 78, time: new Date(2026, 11, 11, 7).toISOString() },
      { kg: 77.5, time: new Date(2026, 11, 11, 20).toISOString() }, // later that day wins
      { kg: -3, time: new Date(2026, 11, 12, 7).toISOString() }, // nonsense
    ]);
    expect(n).toBe(1);
    expect((await listWeighIns(db)).map((w) => [w.date, w.weight_kg, w.source])).toEqual([
      ['2026-12-10', 80, 'app'],
      ['2026-12-11', 77.5, 'health_connect'],
    ]);
  });

  it('updates a changed Health Connect day but leaves an unchanged one alone', async () => {
    const db = await freshDb();
    const at = new Date(2026, 11, 11, 7).toISOString();
    await importHealthWeights(db, [{ kg: 78, time: at }]);
    const before = await getWeighIn(db, '2026-12-11');
    expect(await importHealthWeights(db, [{ kg: 78, time: at }])).toBe(0);
    expect(await importHealthWeights(db, [{ kg: 77, time: at }])).toBe(1);
    expect((await getWeighIn(db, '2026-12-11'))!.weight_kg).toBe(77);
    expect(before!.id).toBe((await getWeighIn(db, '2026-12-11'))!.id);
  });

  it("does not bring back a reading you deleted", async () => {
    const db = await freshDb();
    const at = new Date(2026, 11, 11, 7).toISOString();
    await importHealthWeights(db, [{ kg: 78, time: at }]);
    await deleteWeighIn(db, '2026-12-11');
    expect(await importHealthWeights(db, [{ kg: 78, time: at }])).toBe(0);
    expect(await getWeighIn(db, '2026-12-11')).toBeNull();
  });
});

const entry = (name: string, kcal: number) => ({
  food_id: null, name, quantity: 1, unit: null, unit_label: null, amount: null, kcal, protein: 1, carbs: 1, fat: 1, fiber: null,
});
const tombstones = (db: Awaited<ReturnType<typeof freshDb>>) => db.getAllAsync(`SELECT tbl, key FROM deleted_rows`);

describe('undo', () => {
  it('restores a deleted entry exactly, and clears its tombstone', async () => {
    const db = await freshDb();
    const [id] = await appendEntries(db, '2026-12-14', 'lunch', [entry('Rice', 200)]);
    const before = await db.getFirstAsync(`SELECT * FROM diary_entries WHERE id = ?`, id);
    const snap = await snapshotEntries(db, [id]);
    await deleteEntry(db, id);
    expect(await tombstones(db)).toEqual([{ tbl: 'diary_entries', key: id }]);
    await restoreRows(db, snap);
    expect(await db.getFirstAsync(`SELECT * FROM diary_entries WHERE id = ?`, id)).toEqual(before);
    expect(await tombstones(db)).toEqual([]);
  });

  it('a restored entry survives merging a backup taken before the delete', async () => {
    const db = await freshDb();
    const [id] = await appendEntries(db, '2026-12-14', 'lunch', [entry('Rice', 200)]);
    const backup = await exportBackup(db);
    const snap = await snapshotEntries(db, [id]);
    await deleteEntry(db, id);
    await restoreRows(db, snap);
    await importBackup(db, await exportBackup(db), 'merge');
    await importBackup(db, backup, 'merge');
    expect((await dayEntries(db, '2026-12-14')).lunch.map((e) => e.name)).toEqual(['Rice']);
  });

  it('undoing inserts deletes the new rows without leaving tombstones', async () => {
    const db = await freshDb();
    const ids = await appendEntries(db, '2026-12-14', 'lunch', [entry('A', 1), entry('B', 2)]);
    await forgetInserted(db, 'diary_entries', ids);
    expect((await dayEntries(db, '2026-12-14')).lunch).toEqual([]);
    expect(await tombstones(db)).toEqual([]);
  });

  it('restores a deleted workout with its exercises and sets', async () => {
    const db = await freshDb();
    const ex = (await db.getFirstAsync<{ id: string }>(`SELECT id FROM exercises LIMIT 1`))!.id;
    const T = '2026-12-14T10:00:00.000Z';
    await db.runAsync(`INSERT INTO workouts (id, name, started_at, ended_at, local_date, status, created_at, updated_at) VALUES ('w', 'Push', ?, ?, '2026-12-14', 'done', ?, ?)`, T, T, T, T);
    await db.runAsync(`INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at) VALUES ('we', 'w', ?, 0, ?, ?)`, ex, T, T);
    for (const n of [0, 1]) {
      await db.runAsync(`INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps, completed, created_at, updated_at) VALUES (?, 'we', ?, 50, 8, 1, ?, ?)`, `s${n}`, n, T, T);
    }
    const snap = await snapshotWorkout(db, 'w');
    await deleteWorkout(db, 'w');
    expect(await db.getAllAsync(`SELECT id FROM sets`)).toEqual([]);
    expect((await tombstones(db)).length).toBeGreaterThan(0);
    await restoreRows(db, snap);
    expect(await db.getAllAsync(`SELECT id FROM sets ORDER BY position`)).toEqual([{ id: 's0' }, { id: 's1' }]);
    expect(await db.getFirstAsync(`SELECT name, status FROM workouts`)).toEqual({ name: 'Push', status: 'done' });
    expect(await tombstones(db)).toEqual([]);
  });

  it('rolls back everything if one row cannot be restored', async () => {
    const db = await freshDb();
    const [id] = await appendEntries(db, '2026-12-14', 'lunch', [entry('Rice', 200)]);
    const snap = await snapshotEntries(db, [id]);
    await deleteEntry(db, id);
    const bad = [{ table: 'diary_entries' as const, rows: [...snap[0].rows, { id: 'x', nonsense_column: 1 }] }];
    await expect(restoreRows(db, bad)).rejects.toThrow();
    expect((await dayEntries(db, '2026-12-14')).lunch).toEqual([]);
  });
});

describe('today queries', () => {
  it('lists workouts finished on a day with their completed sets', async () => {
    const db = await freshDb();
    const ex = (await db.getFirstAsync<{ id: string }>(`SELECT id FROM exercises LIMIT 1`))!.id;
    const T = '2026-12-14T10:00:00.000Z';
    await db.runAsync(`INSERT INTO workouts (id, name, started_at, ended_at, local_date, status, created_at, updated_at) VALUES ('w', 'Push', ?, ?, '2026-12-14', 'done', ?, ?)`, T, T, T, T);
    await db.runAsync(`INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at) VALUES ('w2', 'Pull', ?, '2026-12-14', 'active', ?, ?)`, T, T, T);
    await db.runAsync(`INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at) VALUES ('we', 'w', ?, 0, ?, ?)`, ex, T, T);
    await db.runAsync(`INSERT INTO sets (id, workout_exercise_id, position, completed, created_at, updated_at) VALUES ('a', 'we', 0, 1, ?, ?), ('b', 'we', 1, 0, ?, ?)`, T, T, T, T);
    const done = await workoutsDoneOn(db, '2026-12-14');
    expect(done.map((w) => [w.name, w.setCount])).toEqual([['Push', 1]]);
    expect(await workoutsDoneOn(db, '2026-12-13')).toEqual([]);
  });

  it('suggests a routine with its exercise count', async () => {
    const db = await freshDb();
    expect((await loadSuggestion(db)).kind).toBe('none');
    const ex = (await db.getFirstAsync<{ id: string }>(`SELECT id FROM exercises LIMIT 1`))!.id;
    const T = '2026-01-01T00:00:00.000Z';
    await db.runAsync(`INSERT INTO routines (id, name, position, created_at, updated_at) VALUES ('r', 'Upper', 0, ?, ?)`, T, T);
    await db.runAsync(`INSERT INTO routine_exercises (id, routine_id, exercise_id, position, created_at, updated_at) VALUES ('re', 'r', ?, 0, ?, ?)`, ex, T, T);
    const s = await loadSuggestion(db);
    expect(s.kind).toBe('rotation');
    expect(s.routines).toMatchObject([{ id: 'r', name: 'Upper', exerciseCount: 1 }]);
  });
});
