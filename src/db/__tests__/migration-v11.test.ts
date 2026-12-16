/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup } from '../backup';
import { getRoutine, saveRoutine, startFromRoutine } from '../routines';
import { migrateDb, SCHEMA_VERSION, TABLES } from '../schema';
import type { Db } from '../types';
import { completeSet, finishWorkout, loadWorkout, updateSet } from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const set = (over: object = {}) => ({
  type: 'working' as const,
  rep_min: 5,
  rep_max: 8,
  to_failure: false,
  rir: null,
  rest_after_s: 120,
  ...over,
});

/** A database as the v10 app left it: a routine and a finished workout, none of the v11 columns. */
async function v10Db() {
  const db = createTestDb();
  await migrateDb(db);
  const routineId = await saveRoutine(db, {
    id: null,
    name: 'Push',
    notes: 'Mon',
    folder: null,
    exercises: [
      { exercise_id: seedExerciseId('barbell-bench-press'), notes: null, sets: [set(), set({ to_failure: true })] },
      { exercise_id: seedExerciseId('plank'), notes: null, sets: [set({ rep_min: null, rep_max: null, rest_after_s: 60 })] },
    ],
  });
  const workout = await startFromRoutine(db, routineId);
  for (const e of (await loadWorkout(db, workout.id))!.exercises) {
    for (const s of e.sets) {
      await updateSet(db, s.id, e.exercise.log_type === 'duration' ? { duration_s: 45 } : { weight_kg: 60, weight_input: 60, input_unit: 'kg', reps: 6 });
      await completeSet(db, s.id, true);
    }
  }
  await finishWorkout(db, workout.id);
  await db.execAsync(`
    ALTER TABLE sets DROP COLUMN hit_failure;
    ALTER TABLE sets DROP COLUMN target_duration_s;
    ALTER TABLE routine_sets DROP COLUMN target_duration_s;
    PRAGMA user_version = 10;
  `);
  return { db, routineId, workoutId: workout.id };
}

async function dump(db: Db) {
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const t of [...TABLES, 'deleted_rows']) out[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
  return out;
}

/** The new columns, which old rows must have as null. */
const withNulls = (before: Awaited<ReturnType<typeof dump>>) => ({
  ...before,
  sets: before.sets.map((r) => ({ ...r, hit_failure: null, target_duration_s: null })),
  routine_sets: before.routine_sets.map((r) => ({ ...r, target_duration_s: null })),
});

const version = async (db: Db) => (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version;

describe('migration v10 → v11', () => {
  it('keeps every row and value, with the new columns empty', async () => {
    const { db, routineId, workoutId } = await v10Db();
    const before = await dump(db);
    expect(before.sets).toHaveLength(3);
    expect(before.routine_sets).toHaveLength(3);
    await migrateDb(db);
    expect(await version(db)).toBe(SCHEMA_VERSION);
    expect(await dump(db)).toEqual(withNulls(before));
    expect((await getRoutine(db, routineId))!.exercises.map((e) => e.sets.length)).toEqual([2, 1]);
    expect((await loadWorkout(db, workoutId))!.exercises.map((e) => e.sets.length)).toEqual([2, 1]);
  });

  it('can run again after a launch that crashed before saving the version', async () => {
    const { db } = await v10Db();
    await migrateDb(db);
    const before = await dump(db);
    await db.execAsync('PRAGMA user_version = 10');
    await migrateDb(db);
    expect(await dump(db)).toEqual(before);
  });

  it('imports a v10 backup without losing sets or routines', async () => {
    const { db: old } = await v10Db();
    const backup = parseBackup(JSON.stringify({ ...(await exportBackup(old)), schemaVersion: 10 }));
    const db = createTestDb();
    await migrateDb(db);
    await importBackup(db, backup, 'replace');
    const after = await dump(db);
    const expected = withNulls(await dump(old));
    expect(after.sets).toEqual(expected.sets);
    expect(after.routine_sets).toEqual(expected.routine_sets);
  });
});
