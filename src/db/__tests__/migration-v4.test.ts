/**
 * @jest-environment node
 */
import { SEED_EXERCISES, SEED_VERSION, seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup } from '../backup';
import { updateExercisePrefs } from '../exercises';
import { migrateDb, SCHEMA_VERSION } from '../schema';

const T = '2026-01-01T00:00:00.000Z';
const BENCH = seedExerciseId('barbell-bench-press');

/** A database as the v3 app left it: no photo or machine-setting columns, one logged set. */
async function v3Db() {
  const db = createTestDb();
  await migrateDb(db);
  await db.execAsync(`
    ALTER TABLE exercises DROP COLUMN photo_uri;
    ALTER TABLE sets DROP COLUMN incline_pct;
    ALTER TABLE sets DROP COLUMN speed_kmh;
    ALTER TABLE sets DROP COLUMN resistance;
    PRAGMA user_version = 3;
  `);
  await db.runAsync(`UPDATE settings SET value = '2' WHERE key = 'seedVersion'`);
  await db.runAsync(`UPDATE exercises SET setup_note = 'Seat 4', steps = '[]' WHERE id = ?`, BENCH);
  await db.runAsync(
    `INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at)
     VALUES ('w', 'Push', ?, '2026-01-01', 'done', ?, ?)`,
    T, T, T,
  );
  await db.runAsync(
    `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at) VALUES ('we', 'w', ?, 0, ?, ?)`,
    BENCH, T, T,
  );
  await db.runAsync(
    `INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps, completed, created_at, updated_at)
     VALUES ('s', 'we', 0, 100, 5, 1, ?, ?)`,
    T, T,
  );
  return db;
}

const version = async (db: Awaited<ReturnType<typeof v3Db>>) =>
  (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version;

describe('migration v3 → v4', () => {
  it('adds the photo and machine-setting columns and keeps data', async () => {
    const db = await v3Db();
    await migrateDb(db);
    expect(await version(db)).toBe(SCHEMA_VERSION);
    expect(await db.getFirstAsync(`SELECT weight_kg, reps, incline_pct, speed_kmh, resistance FROM sets WHERE id = 's'`)).toEqual({
      weight_kg: 100,
      reps: 5,
      incline_pct: null,
      speed_kmh: null,
      resistance: null,
    });
    expect(await db.getFirstAsync(`SELECT setup_note, photo_uri FROM exercises WHERE id = ?`, BENCH)).toEqual({
      setup_note: 'Seat 4',
      photo_uri: null,
    });
  });

  it('is safe to run twice, and after a crash between the ALTERs and the version bump', async () => {
    const db = await v3Db();
    await migrateDb(db);
    await db.execAsync('PRAGMA user_version = 3'); // columns exist, version not yet written
    await migrateDb(db);
    await migrateDb(db);
    expect(await version(db)).toBe(SCHEMA_VERSION);
  });

  it('re-seeds the how-to text and adds the new cardio without touching user columns', async () => {
    const db = await v3Db();
    await migrateDb(db);
    const bench = await db.getFirstAsync<{ steps: string; setup_note: string }>(`SELECT steps, setup_note FROM exercises WHERE id = ?`, BENCH);
    expect(JSON.parse(bench!.steps).length).toBeGreaterThan(0);
    expect(bench!.setup_note).toBe('Seat 4');
    expect(await db.getFirstAsync(`SELECT name FROM exercises WHERE id = ?`, seedExerciseId('ski-erg'))).toEqual({ name: 'Ski Erg' });
    const n = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM exercises WHERE is_custom = 0`);
    expect(n!.n).toBe(SEED_EXERCISES.length);
    const seed = await db.getFirstAsync<{ value: string }>(`SELECT value FROM settings WHERE key = 'seedVersion'`);
    expect(JSON.parse(seed!.value)).toBe(SEED_VERSION);
  });
});

describe('backups with V4 columns', () => {
  it('round-trip the photo name and machine settings', async () => {
    const db = await v3Db();
    await migrateDb(db);
    await updateExercisePrefs(db, BENCH, { photo_uri: 'exercise-photos/bench.jpg' });
    await db.runAsync(`UPDATE sets SET incline_pct = 12, speed_kmh = 4.8, resistance = 8 WHERE id = 's'`);
    const text = JSON.stringify(await exportBackup(db));

    const fresh = createTestDb();
    await migrateDb(fresh);
    await importBackup(fresh, parseBackup(text), 'replace');
    expect(await fresh.getFirstAsync(`SELECT photo_uri FROM exercises WHERE id = ?`, BENCH)).toEqual({ photo_uri: 'exercise-photos/bench.jpg' });
    expect(await fresh.getFirstAsync(`SELECT incline_pct, speed_kmh, resistance FROM sets WHERE id = 's'`)).toEqual({
      incline_pct: 12,
      speed_kmh: 4.8,
      resistance: 8,
    });
  });

  it('still import from a v3 backup without the new columns', async () => {
    const old = await v3Db();
    const backup = await exportBackup(old);
    backup.schemaVersion = 3;
    const fresh = createTestDb();
    await migrateDb(fresh);
    await importBackup(fresh, parseBackup(JSON.stringify(backup)), 'replace');
    expect(await fresh.getFirstAsync(`SELECT reps, incline_pct FROM sets WHERE id = 's'`)).toEqual({ reps: 5, incline_pct: null });
    expect(await fresh.getFirstAsync(`SELECT setup_note, photo_uri FROM exercises WHERE id = ?`, BENCH)).toEqual({
      setup_note: 'Seat 4',
      photo_uri: null,
    });
  });
});
