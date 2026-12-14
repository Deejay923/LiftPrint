/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup, type Backup } from '../backup';
import { addFoodEntry, deleteEntry } from '../diary';
import { createFood, deleteFood, getFood } from '../foods';
import { loadSavedMeal, saveMealFromDiary, updateSavedMeal, deleteSavedMeal } from '../savedMeals';
import { migrateDb } from '../schema';
import type { Db } from '../types';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const count = async (db: Db, table: string) => (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;
const tombstones = (db: Db) => db.getAllAsync<{ tbl: string; key: string }>(`SELECT tbl, key FROM deleted_rows ORDER BY tbl, key`);
/** A copy as if read from a file, so later changes to the database don't leak into it. */
const snapshot = async (db: Db): Promise<Backup> => parseBackup(JSON.stringify(await exportBackup(db)));

async function filled() {
  const db = createTestDb();
  await migrateDb(db);
  const id = await createFood(db, {
    name: 'Bar', brand: null, base: 'g', kcal: 400, protein: 20, carbs: 40, fat: 15, fiber: null,
    servings: [{ id: 'l0', label: '1 bar', amount: 45 }],
  });
  const food = (await getFood(db, id))!;
  const entry = await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food, quantity: 1, unit: 's:l0' });
  const meal = await saveMealFromDiary(db, 'Usual', '2026-02-01', 'breakfast');
  return { db, food, entry, meal };
}

describe('tombstones', () => {
  it('records deletes, cascades included, and forgets a key that is inserted again', async () => {
    const { db, meal } = await filled();
    await deleteSavedMeal(db, meal);
    expect((await tombstones(db)).map((t) => t.tbl)).toEqual(['saved_meal_items', 'saved_meals']);
    await db.runAsync(
      `INSERT INTO body_weights (id, date, weight_kg, created_at, updated_at) VALUES ('w1', '2026-02-01', 80, 'x', 'x')`,
    );
    await db.runAsync(`DELETE FROM body_weights WHERE id = 'w1'`);
    expect(await tombstones(db)).toContainEqual({ tbl: 'body_weights', key: '2026-02-01' });
    await db.runAsync(
      `INSERT INTO body_weights (id, date, weight_kg, created_at, updated_at) VALUES ('w2', '2026-02-01', 81, 'x', 'x')`,
    );
    expect(await tombstones(db)).not.toContainEqual({ tbl: 'body_weights', key: '2026-02-01' });
  });

  it('merging an older backup does not bring back a deleted entry', async () => {
    const { db, entry } = await filled();
    const old = await snapshot(db);
    await deleteEntry(db, entry);
    await importBackup(db, old, 'merge');
    expect(await count(db, 'diary_entries')).toBe(0);
  });

  it('restoreDeleted brings a deleted row back once, and forgets that it was deleted', async () => {
    const { db, entry, meal } = await filled();
    const old = await snapshot(db);
    await deleteEntry(db, entry);
    await deleteSavedMeal(db, meal);
    await importBackup(db, old, 'merge', { restoreDeleted: true });
    expect(await count(db, 'diary_entries')).toBe(1);
    expect(await count(db, 'saved_meal_items')).toBe(1);
    expect(await tombstones(db)).toEqual([]);
  });

  it('merging an older backup does not duplicate an edited saved meal', async () => {
    const { db, meal } = await filled();
    const old = await snapshot(db);
    const draft = (await loadSavedMeal(db, meal))!;
    await updateSavedMeal(db, { ...draft, items: [...draft.items, { ...draft.items[0], name: 'Second' }] });
    await importBackup(db, old, 'merge');
    expect((await loadSavedMeal(db, meal))!.items.map((i) => i.name)).toEqual(['Bar', 'Second']);
  });

  it('a deleted saved meal stays deleted with its items, without breaking the import', async () => {
    const { db, meal } = await filled();
    const old = await snapshot(db);
    await deleteSavedMeal(db, meal);
    await importBackup(db, old, 'merge');
    expect(await count(db, 'saved_meals')).toBe(0);
    expect(await count(db, 'saved_meal_items')).toBe(0);
  });

  it("clears a link to a deleted food instead of failing on the backup's new entries", async () => {
    const { db, food } = await filled();
    const backup = await snapshot(db);
    await deleteFood(db, food.id);
    // An entry only the backup has, still pointing at the food.
    backup.tables.diary_entries!.push({ ...backup.tables.diary_entries![0], id: 'only-in-backup', updated_at: new Date().toISOString() });
    await importBackup(db, backup, 'merge');
    expect(await count(db, 'foods')).toBe(0);
    expect(await db.getFirstAsync(`SELECT food_id FROM diary_entries WHERE id = 'only-in-backup'`)).toEqual({ food_id: null });
  });

  it("merge applies the backup's deletions, unless the row was edited here since", async () => {
    const a = await filled();
    const b = createTestDb();
    await migrateDb(b);
    await importBackup(b, await snapshot(a.db), 'replace');
    await deleteEntry(a.db, a.entry);
    await deleteSavedMeal(a.db, a.meal);
    // b renamed the saved meal after a deleted it: b's edit is newer, so b keeps it.
    await new Promise((r) => setTimeout(r, 5));
    await b.runAsync(`UPDATE saved_meals SET name = 'Kept', updated_at = ? WHERE id = ?`, new Date().toISOString(), a.meal);
    await importBackup(b, await snapshot(a.db), 'merge');
    expect(await count(b, 'diary_entries')).toBe(0);
    expect(await b.getFirstAsync(`SELECT name FROM saved_meals`)).toEqual({ name: 'Kept' });
    expect(await tombstones(b)).toContainEqual({ tbl: 'diary_entries', key: a.entry });
  });

  it("replace doesn't remember the wipe, takes on the backup's tombstones, and reads old backups", async () => {
    const { db, entry } = await filled();
    await deleteEntry(db, entry);
    const backup = await snapshot(db);
    const other = createTestDb();
    await migrateDb(other);
    await createFood(other, { name: 'Gone', brand: null, base: 'g', kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: null, servings: [] });
    await importBackup(other, backup, 'replace');
    expect(await tombstones(other)).toEqual([{ tbl: 'diary_entries', key: entry }]);

    const legacy = await snapshot(db);
    delete legacy.deleted;
    legacy.schemaVersion = 5;
    await importBackup(other, parseBackup(JSON.stringify(legacy)), 'replace');
    expect(await tombstones(other)).toEqual([]);
    expect(await count(other, 'foods')).toBe(1);
  });
});
