/**
 * @jest-environment node
 */
import { SEED_EXERCISES, seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { migrateDb, SCHEMA_VERSION, seedExercises, V1 } from '../schema';

const T = '2026-01-01T00:00:00.000Z';

/** A database as the v1 app left it on the phone: settings, a weigh-in, seed v1, a custom exercise. */
async function v1Db() {
  const db = createTestDb();
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(V1);
  await db.execAsync('PRAGMA user_version = 1');
  await db.runAsync(`INSERT INTO settings (key, value, updated_at) VALUES ('kcalGoal', '2500', ?)`, T);
  await db.runAsync(`INSERT INTO settings (key, value, updated_at) VALUES ('seedVersion', '1', ?)`, T);
  await db.runAsync(
    `INSERT INTO body_weights (id, date, weight_kg, created_at, updated_at) VALUES ('bw', '2026-01-01', 82.5, ?, ?)`,
    T, T,
  );
  await db.runAsync(
    `INSERT INTO exercises (id, name, primary_muscle, equipment, created_at, updated_at)
     VALUES (?, 'Bench Press (Barbell)', 'chest', 'barbell', ?, ?)`,
    seedExerciseId('barbell-bench-press'), T, T,
  );
  await db.runAsync(
    `INSERT INTO exercises (id, name, primary_muscle, equipment, is_custom, created_at, updated_at)
     VALUES ('custom-1', 'My Landmine Press', 'shoulders', 'barbell', 1, ?, ?)`,
    T, T,
  );
  return db;
}

const version = async (db: ReturnType<typeof createTestDb>) =>
  (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version;

describe('migration v1 → v2', () => {
  it('keeps settings, weigh-ins and custom exercises, and adds the new columns', async () => {
    const db = await v1Db();
    await migrateDb(db);

    expect(await version(db)).toBe(SCHEMA_VERSION);
    expect(await db.getFirstAsync(`SELECT value FROM settings WHERE key = 'kcalGoal'`)).toEqual({ value: '2500' });
    expect(await db.getFirstAsync(`SELECT weight_kg FROM body_weights WHERE id = 'bw'`)).toEqual({ weight_kg: 82.5 });
    const custom = await db.getFirstAsync<{ name: string; load_type: string; is_compound: number }>(
      `SELECT name, load_type, is_compound FROM exercises WHERE id = 'custom-1'`,
    );
    expect(custom).toEqual({ name: 'My Landmine Press', load_type: 'total', is_compound: 0 });

    const bench = await db.getFirstAsync<{ is_compound: number; load_type: string }>(
      `SELECT is_compound, load_type FROM exercises WHERE id = ?`,
      seedExerciseId('barbell-bench-press'),
    );
    expect(bench).toEqual({ is_compound: 1, load_type: 'total' });

    const n = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM exercises WHERE is_custom = 0`);
    expect(n!.n).toBe(SEED_EXERCISES.length);
  });

  it('recreates the workout tables with the v2 columns', async () => {
    const db = await v1Db();
    await migrateDb(db);
    const cols = async (t: string) =>
      (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`)).map((r) => r.name);
    expect(await cols('sets')).toEqual(
      expect.arrayContaining(['reps_left', 'reps_right', 'bodyweight_kg', 'target_to_failure', 'rest_after_s', 'completed_at']),
    );
    expect(await cols('routine_exercises')).not.toContain('target_sets');
    expect(await cols('workouts')).toContain('rest_until');
    expect(await cols('workout_exercises')).toContain('superset_group');
  });

  it('refuses to drop workout tables that hold data, and leaves the database at v1', async () => {
    const db = await v1Db();
    await db.runAsync(
      `INSERT INTO workouts (id, name, started_at, local_date, created_at, updated_at)
       VALUES ('w', 'Push', ?, '2026-01-01', ?, ?)`,
      T, T, T,
    );
    await expect(migrateDb(db)).rejects.toThrow(/workouts has data/);
    expect(await version(db)).toBe(1);
    const w = await db.getFirstAsync(`SELECT id FROM workouts`);
    expect(w).toEqual({ id: 'w' });
  });
});

describe('v2 rules', () => {
  async function freshDb() {
    const db = createTestDb();
    await migrateDb(db);
    return db;
  }

  it('allows only one active workout at a time', async () => {
    const db = await freshDb();
    const insert = (id: string, status: string) =>
      db.runAsync(
        `INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at)
         VALUES (?, 'W', ?, '2026-01-01', ?, ?, ?)`,
        id, T, status, T, T,
      );
    await insert('a', 'active');
    await insert('b', 'done');
    await insert('c', 'done');
    await expect(insert('d', 'active')).rejects.toThrow(/UNIQUE/i);
  });

  it('keeps user-owned exercise settings through a seed update', async () => {
    const db = await freshDb();
    const row = seedExerciseId('dumbbell-curl');
    await db.runAsync(
      `UPDATE exercises SET compound_override = 1, unilateral_override = 1, setup_note = 'Bench notch 3',
         weaker_side = 'L', archived = 1, is_compound = 1 WHERE id = ?`,
      row,
    );
    await db.runAsync(`UPDATE settings SET value = '0' WHERE key = 'seedVersion'`);
    await seedExercises(db);
    const ex = await db.getFirstAsync(
      `SELECT is_compound, compound_override, unilateral_override, setup_note, weaker_side, archived
       FROM exercises WHERE id = ?`,
      row,
    );
    // is_compound is seed-owned and gets restored; everything else is the user's.
    expect(ex).toEqual({
      is_compound: 0,
      compound_override: 1,
      unilateral_override: 1,
      setup_note: 'Bench notch 3',
      weaker_side: 'L',
      archived: 1,
    });
  });
});
