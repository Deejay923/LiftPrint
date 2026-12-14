/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup } from '../backup';
import { addFoodEntry } from '../diary';
import { createFood, getFood } from '../foods';
import { migrateDb, SCHEMA_VERSION } from '../schema';
import { saveMealFromDiary } from '../savedMeals';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const T = '2026-01-01T00:00:00.000Z';

/** A database as the v4 app left it: no food-diary columns or saved-meal tables, one entry. */
async function v4Db() {
  const db = createTestDb();
  await migrateDb(db);
  await db.execAsync(`
    DROP TABLE saved_meal_items;
    DROP TABLE saved_meals;
    DROP INDEX IF EXISTS idx_diary_date_meal;
    ALTER TABLE foods DROP COLUMN last_quantity;
    ALTER TABLE foods DROP COLUMN last_unit;
    ALTER TABLE diary_entries DROP COLUMN quantity;
    ALTER TABLE diary_entries DROP COLUMN position;
    ALTER TABLE diary_entries DROP COLUMN unit_label;
    PRAGMA user_version = 4;
  `);
  await db.runAsync(
    `INSERT INTO diary_entries (id, date, meal, name, kcal, created_at, updated_at) VALUES ('e', '2026-01-01', 'lunch', 'Old', 300, ?, ?)`,
    T, T,
  );
  return db;
}

const version = async (db: Awaited<ReturnType<typeof v4Db>>) =>
  (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version;

describe('migration v4 → v5', () => {
  it('adds the columns and tables and keeps entries', async () => {
    const db = await v4Db();
    await migrateDb(db);
    expect(await version(db)).toBe(SCHEMA_VERSION);
    expect(await db.getFirstAsync(`SELECT name, kcal, quantity, position, unit_label FROM diary_entries WHERE id = 'e'`)).toEqual({
      name: 'Old',
      kcal: 300,
      quantity: 1,
      position: 0,
      unit_label: null,
    });
    expect(await db.getAllAsync(`SELECT * FROM saved_meals`)).toEqual([]);
    expect(await db.getAllAsync(`SELECT * FROM saved_meal_items`)).toEqual([]);
  });

  it('is safe to run twice and after a crash before the version bump', async () => {
    const db = await v4Db();
    await migrateDb(db);
    await db.execAsync('PRAGMA user_version = 4');
    await migrateDb(db);
    await migrateDb(db);
    expect(await version(db)).toBe(SCHEMA_VERSION);
  });
});

describe('backups with food diary tables', () => {
  async function filled() {
    const db = createTestDb();
    await migrateDb(db);
    const id = await createFood(db, {
      name: 'Bar', brand: 'Acme', base: 'g', kcal: 400, protein: 20, carbs: 40, fat: 15, fiber: 5,
      servings: [{ id: 'l0', label: '1 bar', amount: 45 }],
    });
    const food = (await getFood(db, id))!;
    await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food, quantity: 2, unit: 's:l0' });
    await saveMealFromDiary(db, 'Usual', '2026-02-01', 'breakfast');
    return db;
  }

  it('round-trip foods, entries and saved meals', async () => {
    const db = await filled();
    const text = JSON.stringify(await exportBackup(db));
    const fresh = createTestDb();
    await migrateDb(fresh);
    await importBackup(fresh, parseBackup(text), 'replace');
    expect(await fresh.getFirstAsync(`SELECT name, quantity, unit, unit_label, amount FROM diary_entries`)).toEqual({
      name: 'Bar', quantity: 2, unit: 's:l0', unit_label: '1 bar', amount: 90,
    });
    expect(await fresh.getFirstAsync(`SELECT name FROM saved_meals`)).toEqual({ name: 'Usual' });
    expect(await fresh.getFirstAsync(`SELECT name, quantity FROM saved_meal_items`)).toEqual({ name: 'Bar', quantity: 2 });
    expect(await fresh.getFirstAsync(`SELECT last_quantity, last_unit FROM foods`)).toEqual({ last_quantity: 2, last_unit: 's:l0' });
  });

  it('merge does not duplicate', async () => {
    const db = await filled();
    const backup = await exportBackup(db);
    await importBackup(db, backup, 'merge');
    await importBackup(db, backup, 'merge');
    for (const t of ['foods', 'diary_entries', 'saved_meals', 'saved_meal_items']) {
      expect((await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))!.n).toBe(1);
    }
  });

  it('a v4 backup imports into v5', async () => {
    const full = createTestDb();
    await migrateDb(full);
    await full.runAsync(
      `INSERT INTO diary_entries (id, date, meal, name, kcal, created_at, updated_at) VALUES ('e', '2026-01-01', 'lunch', 'Old', 300, ?, ?)`,
      T, T,
    );
    const backup = await exportBackup(full);
    backup.schemaVersion = 4;
    delete backup.tables.saved_meals;
    delete backup.tables.saved_meal_items;
    for (const row of backup.tables.diary_entries!) {
      delete row.quantity;
      delete row.position;
      delete row.unit_label;
    }
    const fresh = createTestDb();
    await migrateDb(fresh);
    await importBackup(fresh, parseBackup(JSON.stringify(backup)), 'replace');
    expect(await fresh.getFirstAsync(`SELECT name, quantity, position FROM diary_entries`)).toEqual({ name: 'Old', quantity: 1, position: 0 });
  });
});
