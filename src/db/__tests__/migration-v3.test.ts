/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { suggestGoals, tdee, type BodyProfile } from '@/lib/tdee';
import { createTestDb } from '@/test/nodeDb';

import { migrateDb, SCHEMA_VERSION } from '../schema';
import { loadSettings } from '../settings';

const T = '2026-01-01T00:00:00.000Z';
const profile = (goal: BodyProfile['goal']): BodyProfile => ({ sex: 'male', age: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal });

/** A database as the v2 app left it, with a workout and the given settings. */
async function v2Db(settings: Record<string, unknown>) {
  const db = createTestDb();
  await migrateDb(db);
  // Roll back to what v2 looked like: no folder column.
  await db.execAsync(`DROP INDEX IF EXISTS idx_workouts_routine; ALTER TABLE routines DROP COLUMN folder; PRAGMA user_version = 2;`);
  await db.execAsync(`DELETE FROM settings WHERE key != 'seedVersion'`);
  for (const [k, v] of Object.entries(settings)) {
    await db.runAsync(`INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)`, k, JSON.stringify(v), T);
  }
  await db.runAsync(`INSERT INTO routines (id, name, created_at, updated_at) VALUES ('r', 'Push', ?, ?)`, T, T);
  await db.runAsync(
    `INSERT INTO workouts (id, name, routine_id, started_at, local_date, status, created_at, updated_at)
     VALUES ('w', 'Push', 'r', ?, '2026-01-01', 'done', ?, ?)`,
    T, T, T,
  );
  await db.runAsync(
    `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at) VALUES ('we', 'w', ?, 0, ?, ?)`,
    seedExerciseId('barbell-bench-press'), T, T,
  );
  return db;
}

const oldGainKcal = (p: BodyProfile) => Math.round((tdee(p) + 300) / 5) * 5;

describe('migration v2 → v3', () => {
  it('adds routine folders and keeps workouts', async () => {
    const db = await v2Db({ kcalGoal: 2500 });
    await migrateDb(db);
    expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(SCHEMA_VERSION);
    expect(await db.getFirstAsync(`SELECT name, folder FROM routines`)).toEqual({ name: 'Push', folder: null });
    expect(await db.getFirstAsync(`SELECT routine_id FROM workouts WHERE id = 'w'`)).toEqual({ routine_id: 'r' });
    expect((await loadSettings(db)).kcalGoal).toBe(2500);
  });

  it('moves gain users on the suggested goal to a lean pace, with a one-time note', async () => {
    const p = profile('gain');
    const db = await v2Db({ profile: p, kcalGoal: oldGainKcal(p), unit: 'lb' });
    await migrateDb(db);
    const s = await loadSettings(db);
    expect(s.goalPaceKgPerWeek).toBeCloseTo(0.1134, 3);
    expect(s.kcalGoal).toBe(suggestGoals(p, s.goalPaceKgPerWeek).kcal);
    expect(s.kcalGoal).toBe(oldGainKcal(p) - 175); // +300 → +125
    expect(s.gainPaceNotice).toBe(true);
  });

  it('leaves hand-typed gain goals alone', async () => {
    const db = await v2Db({ profile: profile('gain'), kcalGoal: 3400 });
    await migrateDb(db);
    const s = await loadSettings(db);
    expect(s.kcalGoal).toBe(3400);
    expect(s.gainPaceNotice).toBe(false);
  });

  it('keeps lose users’ numbers (−500 ≈ 1 lb/wk)', async () => {
    const db = await v2Db({ profile: profile('lose'), kcalGoal: 2260 });
    await migrateDb(db);
    const s = await loadSettings(db);
    expect(s.kcalGoal).toBe(2260);
    expect(s.goalPaceKgPerWeek).toBe(-0.45);
  });

  it('maps the old rest on/off setting to the new choice', async () => {
    expect((await loadSettings(await v2Db({ restNotification: false }))).restAlert).toBe('off');
    expect((await loadSettings(await v2Db({ restNotification: true }))).restAlert).toBe('sound');
    expect((await loadSettings(await v2Db({ restNotification: false, restAlert: 'vibrate' }))).restAlert).toBe('vibrate');
  });
});
