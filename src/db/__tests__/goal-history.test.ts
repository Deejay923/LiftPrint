/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup } from '../backup';
import { addQuickEntry } from '../diary';
import { goalsByDate, goalsForRange, goalsOn, recordGoals } from '../goals';
import { migrateDb, SCHEMA_VERSION } from '../schema';
import { loadSettings, saveSettings } from '../settings';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const FALLBACK = { kcal: 2000, protein: 100, carbs: 200, fat: 60 };
const G = (kcal: number) => ({ kcal, protein: 150, carbs: 230, fat: 65 });

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

describe('migration to v8', () => {
  it('creates the tables and seeds goal_history from the current goals, dated the earliest day', async () => {
    const db = createTestDb();
    await migrateDb(db);
    // Make it a v7 database again, with history and custom goals.
    await db.execAsync(`DROP TABLE goal_history; DROP TABLE progress_photos; PRAGMA user_version = 7;`);
    await db.runAsync(`INSERT INTO settings (key, value, updated_at) VALUES ('kcalGoal', '2500', 'x') ON CONFLICT(key) DO UPDATE SET value = '2500'`);
    await addQuickEntry(db, { date: '2026-03-05', meal: 'lunch', name: 'x', kcal: 100, protein: 1, carbs: 1, fat: 1 });
    await migrateDb(db);
    expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(SCHEMA_VERSION);
    expect(await db.getAllAsync(`SELECT date, kcal, protein FROM goal_history`)).toEqual([{ date: '2026-03-05', kcal: 2500, protein: 150 }]);
    expect(await db.getAllAsync(`SELECT * FROM progress_photos`)).toEqual([]);
  });

  it('seeds today with the default goals on a fresh install', async () => {
    const db = await freshDb();
    const rows = await db.getAllAsync<{ date: string; kcal: number }>(`SELECT date, kcal FROM goal_history`);
    expect(rows).toHaveLength(1);
    expect(rows[0].kcal).toBe(2200);
  });
});

describe('goal history', () => {
  it('overwrites the same day, and skips a save that changes nothing', async () => {
    const db = await freshDb();
    await db.runAsync(`DELETE FROM goal_history`);
    await recordGoals(db, G(2000), '2026-12-01');
    await recordGoals(db, G(2000), '2026-12-05'); // unchanged: no row
    await recordGoals(db, G(1900), '2026-12-10');
    await recordGoals(db, G(1800), '2026-12-10'); // same day: overwrites
    expect(await db.getAllAsync(`SELECT date, kcal FROM goal_history ORDER BY date`)).toEqual([
      { date: '2026-12-01', kcal: 2000 },
      { date: '2026-12-10', kcal: 1800 },
    ]);
  });

  it('judges each day by the goals of the time', async () => {
    const db = await freshDb();
    await db.runAsync(`DELETE FROM goal_history`);
    await recordGoals(db, G(2000), '2026-12-01');
    await recordGoals(db, G(1800), '2026-12-10');
    expect((await goalsOn(db, '2026-12-09', FALLBACK)).kcal).toBe(2000);
    expect((await goalsOn(db, '2026-12-10', FALLBACK)).kcal).toBe(1800);
    expect((await goalsOn(db, '2026-11-01', FALLBACK)).kcal).toBe(2000); // before the first row: the first row
    const range = await goalsForRange(db, '2026-12-08', '2026-12-11', FALLBACK);
    expect(Object.values(range).map((g) => g.kcal)).toEqual([2000, 2000, 1800, 1800]);
  });

  it('falls back to the given goals when there is no history', async () => {
    const db = await freshDb();
    await db.runAsync(`DELETE FROM goal_history`);
    expect(await goalsOn(db, '2026-12-09', FALLBACK)).toEqual(FALLBACK);
    expect(goalsByDate([], '2026-12-01', '2026-12-02', FALLBACK)['2026-12-02']).toEqual(FALLBACK);
  });

  it('is recorded whenever settings change the goals, and only then', async () => {
    const db = await freshDb();
    await db.runAsync(`DELETE FROM goal_history`);
    await saveSettings(db, { unit: 'kg' });
    expect(await db.getAllAsync(`SELECT * FROM goal_history`)).toEqual([]);
    await saveSettings(db, { kcalGoal: 2345 });
    const rows = await db.getAllAsync<{ kcal: number }>(`SELECT kcal FROM goal_history`);
    expect(rows).toEqual([{ kcal: 2345 }]);
    expect((await loadSettings(db)).kcalGoal).toBe(2345);
  });

  it('round-trips through a backup', async () => {
    const a = await freshDb();
    await recordGoals(a, G(1700), '2020-01-01');
    const backup = await exportBackup(a);
    const b = await freshDb();
    await importBackup(b, backup, 'replace');
    expect(await b.getAllAsync(`SELECT date, kcal FROM goal_history ORDER BY date`)).toEqual(
      await a.getAllAsync(`SELECT date, kcal FROM goal_history ORDER BY date`),
    );
  });
});
