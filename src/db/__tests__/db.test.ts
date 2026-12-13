/**
 * @jest-environment node
 */
import { SEED_EXERCISES, seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup, BackupError } from '../backup';
import { migrateDb, SCHEMA_VERSION } from '../schema';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../settings';

const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-02-01T00:00:00.000Z';

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

describe('migrations', () => {
  it('creates the schema and seeds exercises on a fresh DB', async () => {
    const db = await freshDb();
    const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(v?.user_version).toBe(SCHEMA_VERSION);
    const n = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises');
    expect(n?.n).toBe(SEED_EXERCISES.length);
  });

  it('is idempotent across launches', async () => {
    const db = await freshDb();
    await migrateDb(db);
    await migrateDb(db);
    const n = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises');
    expect(n?.n).toBe(SEED_EXERCISES.length);
  });

  it('has unique seed slugs', () => {
    const slugs = SEED_EXERCISES.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe('settings', () => {
  it('returns defaults, then persisted values', async () => {
    const db = await freshDb();
    expect(await loadSettings(db)).toEqual(DEFAULT_SETTINGS);
    await saveSettings(db, { unit: 'kg', kcalGoal: 2500 });
    const s = await loadSettings(db);
    expect(s.unit).toBe('kg');
    expect(s.kcalGoal).toBe(2500);
    expect(s.repMin).toBe(DEFAULT_SETTINGS.repMin);
  });
});

async function addWorkout(db: Awaited<ReturnType<typeof freshDb>>, id: string, updatedAt: string, name = 'Push') {
  await db.runAsync(
    `INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at)
     VALUES (?, ?, ?, '2026-01-01', 'done', ?, ?)`,
    id, name, T1, T1, updatedAt,
  );
  await db.runAsync(
    `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at)
     VALUES (?, ?, ?, 0, ?, ?)`,
    `${id}-we`, id, seedExerciseId('barbell-bench-press'), T1, updatedAt,
  );
  await db.runAsync(
    `INSERT INTO sets (id, workout_exercise_id, position, weight_kg, weight_input, input_unit, reps, completed, created_at, updated_at)
     VALUES (?, ?, 0, 102.0583, 225, 'lb', 5, 1, ?, ?)`,
    `${id}-s1`, `${id}-we`, T1, updatedAt,
  );
}

describe('backup', () => {
  it('round-trips export -> replace into an identical DB', async () => {
    const a = await freshDb();
    await saveSettings(a, { unit: 'lb', kcalGoal: 2600 });
    await addWorkout(a, 'w1', T1);
    await a.runAsync(
      `INSERT INTO body_weights (id, date, weight_kg, created_at, updated_at) VALUES ('b1', '2026-01-01', 80, ?, ?)`,
      T1, T1,
    );
    const exported = await exportBackup(a);
    const text = JSON.stringify(exported);

    const b = await freshDb();
    await addWorkout(b, 'other', T1); // should be wiped by replace
    await importBackup(b, parseBackup(text), 'replace');

    const again = await exportBackup(b);
    expect(again.tables).toEqual(exported.tables);
    const set = await b.getFirstAsync<{ weight_input: number }>(`SELECT weight_input FROM sets`);
    expect(set?.weight_input).toBe(225);
  });

  it('merges without duplicates and keeps the newest edit', async () => {
    const a = await freshDb();
    await addWorkout(a, 'w1', T2, 'Push (edited)');
    await addWorkout(a, 'w2', T1, 'Pull');
    const backup = await exportBackup(a);

    const b = await freshDb();
    await addWorkout(b, 'w1', T1, 'Push');
    await addWorkout(b, 'w3', T1, 'Legs');
    await importBackup(b, backup, 'merge');
    await importBackup(b, backup, 'merge'); // twice: still no duplicates

    const rows = await b.getAllAsync<{ id: string; name: string }>(
      'SELECT id, name FROM workouts ORDER BY id',
    );
    expect(rows).toEqual([
      { id: 'w1', name: 'Push (edited)' },
      { id: 'w2', name: 'Pull' },
      { id: 'w3', name: 'Legs' },
    ]);
    const ex = await b.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises');
    expect(ex?.n).toBe(SEED_EXERCISES.length);
  });

  it('does not overwrite a newer local edit when merging an older backup', async () => {
    const a = await freshDb();
    await addWorkout(a, 'w1', T1, 'Old');
    const backup = await exportBackup(a);
    const b = await freshDb();
    await addWorkout(b, 'w1', T2, 'New');
    await importBackup(b, backup, 'merge');
    const row = await b.getFirstAsync<{ name: string }>(`SELECT name FROM workouts WHERE id = 'w1'`);
    expect(row?.name).toBe('New');
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('nope')).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ app: 'other', tables: {} }))).toThrow(BackupError);
    expect(() =>
      parseBackup(JSON.stringify({ app: 'fitness-app', schemaVersion: 999, tables: {} })),
    ).toThrow(/newer version/);
  });
});
