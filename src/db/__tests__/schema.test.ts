/**
 * @jest-environment node
 */
import { SEED_EXERCISES, SEED_VERSION, seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { migrateDb, seedExercises, TABLES } from '../schema';

const T = '2026-01-01T00:00:00.000Z';

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

async function insertWorkoutWithSet(db: Awaited<ReturnType<typeof freshDb>>) {
  await db.runAsync(
    `INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at)
     VALUES ('w', 'Push', ?, '2026-01-01', 'done', ?, ?)`,
    T, T, T,
  );
  await db.runAsync(
    `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at)
     VALUES ('we', 'w', ?, 0, ?, ?)`,
    seedExerciseId('barbell-bench-press'), T, T,
  );
  await db.runAsync(
    `INSERT INTO sets (id, workout_exercise_id, position, reps, created_at, updated_at)
     VALUES ('s', 'we', 0, 5, ?, ?)`,
    T, T,
  );
}

const count = async (db: Awaited<ReturnType<typeof freshDb>>, table: string) =>
  (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;

describe('schema', () => {
  it('creates every table the app and backups expect', async () => {
    const db = await freshDb();
    const rows = await db.getAllAsync<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table'`,
    );
    const names = rows.map((r) => r.name);
    for (const t of TABLES) expect(names).toContain(t);
  });

  it('creates the query indexes', async () => {
    const db = await freshDb();
    const rows = await db.getAllAsync<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'`,
    );
    const names = rows.map((r) => r.name);
    for (const i of ['idx_sets_we', 'idx_we_exercise', 'idx_we_workout', 'idx_workouts_started', 'idx_diary_date', 'idx_foods_barcode']) {
      expect(names).toContain(i);
    }
  });

  it('turns foreign keys on', async () => {
    const db = await freshDb();
    const fk = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys');
    expect(fk?.foreign_keys).toBe(1);
  });

  it('deleting a workout deletes its exercises and sets', async () => {
    const db = await freshDb();
    await insertWorkoutWithSet(db);
    await db.runAsync(`DELETE FROM workouts WHERE id = 'w'`);
    expect(await count(db, 'workout_exercises')).toBe(0);
    expect(await count(db, 'sets')).toBe(0);
  });

  it('rejects a set that points at a missing workout exercise', async () => {
    const db = await freshDb();
    await expect(
      db.runAsync(
        `INSERT INTO sets (id, workout_exercise_id, position, created_at, updated_at)
         VALUES ('s', 'missing', 0, ?, ?)`,
        T, T,
      ),
    ).rejects.toThrow(/FOREIGN KEY/i);
  });

  it('refuses to delete an exercise that history depends on (archive instead)', async () => {
    const db = await freshDb();
    await insertWorkoutWithSet(db);
    await expect(
      db.runAsync(`DELETE FROM exercises WHERE id = ?`, seedExerciseId('barbell-bench-press')),
    ).rejects.toThrow(/FOREIGN KEY/i);
  });

  it('keeps diary entries when their food is deleted', async () => {
    const db = await freshDb();
    await db.runAsync(
      `INSERT INTO foods (id, source, name, kcal, created_at, updated_at) VALUES ('f', 'custom', 'Oats', 380, ?, ?)`,
      T, T,
    );
    await db.runAsync(
      `INSERT INTO diary_entries (id, date, meal, food_id, name, amount, unit, kcal, created_at, updated_at)
       VALUES ('d', '2026-01-01', 'breakfast', 'f', 'Oats', 50, 'g', 190, ?, ?)`,
      T, T,
    );
    await db.runAsync(`DELETE FROM foods WHERE id = 'f'`);
    const entry = await db.getFirstAsync<{ food_id: string | null; kcal: number }>(
      `SELECT food_id, kcal FROM diary_entries WHERE id = 'd'`,
    );
    expect(entry).toEqual({ food_id: null, kcal: 190 });
  });

  it('allows only one body weight per day', async () => {
    const db = await freshDb();
    const insert = (id: string) =>
      db.runAsync(
        `INSERT INTO body_weights (id, date, weight_kg, created_at, updated_at) VALUES (?, '2026-01-01', 80, ?, ?)`,
        id, T, T,
      );
    await insert('a');
    await expect(insert('b')).rejects.toThrow(/UNIQUE/i);
  });
});

describe('exercise seeding', () => {
  it('restores edited built-in content when the seed version changes, leaving custom exercises alone', async () => {
    const db = await freshDb();
    const bench = seedExerciseId('barbell-bench-press');
    await db.runAsync(`UPDATE exercises SET name = 'Tampered' WHERE id = ?`, bench);
    await db.runAsync(
      `INSERT INTO exercises (id, name, primary_muscle, equipment, is_custom, created_at, updated_at)
       VALUES ('custom-1', 'My Landmine Press', 'shoulders', 'barbell', 1, ?, ?)`,
      T, T,
    );
    // Simulate an app update with a newer library.
    await db.runAsync(`UPDATE settings SET value = '0' WHERE key = 'seedVersion'`);
    await seedExercises(db);

    const restored = await db.getFirstAsync<{ name: string }>(`SELECT name FROM exercises WHERE id = ?`, bench);
    expect(restored?.name).toBe('Bench Press (Barbell)');
    const custom = await db.getFirstAsync<{ name: string }>(`SELECT name FROM exercises WHERE id = 'custom-1'`);
    expect(custom?.name).toBe('My Landmine Press');
    expect(await count(db, 'exercises')).toBe(SEED_EXERCISES.length + 1);
  });

  it('does not re-seed when the library is already current', async () => {
    const db = await freshDb();
    const bench = seedExerciseId('barbell-bench-press');
    await db.runAsync(`UPDATE exercises SET archived = 1 WHERE id = ?`, bench);
    await seedExercises(db);
    const row = await db.getFirstAsync<{ archived: number }>(`SELECT archived FROM exercises WHERE id = ?`, bench);
    expect(row?.archived).toBe(1); // user's archive choice survives relaunches
    const v = await db.getFirstAsync<{ value: string }>(`SELECT value FROM settings WHERE key = 'seedVersion'`);
    expect(JSON.parse(v!.value)).toBe(SEED_VERSION);
  });

  it('stores exercise content as parseable JSON arrays', async () => {
    const db = await freshDb();
    const row = await db.getFirstAsync<{ steps: string; cues: string; mistakes: string; secondary_muscles: string }>(
      `SELECT steps, cues, mistakes, secondary_muscles FROM exercises WHERE id = ?`,
      seedExerciseId('deadlift'),
    );
    expect(JSON.parse(row!.steps).length).toBeGreaterThan(0);
    expect(JSON.parse(row!.cues).length).toBeGreaterThan(0);
    expect(JSON.parse(row!.mistakes).length).toBeGreaterThan(0);
    expect(JSON.parse(row!.secondary_muscles)).toContain('hamstrings');
  });
});
