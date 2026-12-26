/**
 * Saved meals: a named list of food snapshots (like diary entries) you can add to any meal in one tap.
 */
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';

import { appendEntries, type EntrySnapshot } from './diary';
import { touchFood } from './foods';
import { runInTransaction } from './tx';
import type { Db, MealType } from './types';

export type SavedMealItem = EntrySnapshot;

export interface SavedMealSummary {
  id: string;
  name: string;
  count: number;
  kcal: number;
}

export interface SavedMealDraft {
  id: string;
  name: string;
  items: SavedMealItem[];
}

const SNAPSHOT_COLS = 'food_id, name, quantity, unit, unit_label, amount, kcal, protein, carbs, fat, fiber';

async function insertItems(db: Db, mealId: string, items: readonly SavedMealItem[], now: string) {
  let pos = 0;
  for (const i of items) {
    await db.runAsync(
      `INSERT INTO saved_meal_items (id, saved_meal_id, position, ${SNAPSHOT_COLS}, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(), mealId, pos++, i.food_id, i.name, i.quantity, i.unit, i.unit_label, i.amount,
      i.kcal, i.protein, i.carbs, i.fat, i.fiber, now, now,
    );
  }
}

export async function saveMealFromDiary(db: Db, name: string, date: string, meal: MealType): Promise<string> {
  const rows = await db.getAllAsync<SavedMealItem>(
    `SELECT ${SNAPSHOT_COLS} FROM diary_entries WHERE date = ? AND meal = ? ORDER BY position, created_at, id`,
    date,
    meal,
  );
  const id = newId();
  const now = nowIso();
  await runInTransaction(db, async () => {
    await db.runAsync(`INSERT INTO saved_meals (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`, id, name.trim(), now, now);
    await insertItems(db, id, rows, now);
  });
  return id;
}

export async function listSavedMeals(db: Db): Promise<SavedMealSummary[]> {
  return db.getAllAsync<SavedMealSummary>(
    `SELECT m.id, m.name, COUNT(i.id) AS count, COALESCE(SUM(i.kcal), 0) AS kcal
     FROM saved_meals m LEFT JOIN saved_meal_items i ON i.saved_meal_id = m.id
     GROUP BY m.id ORDER BY m.name COLLATE NOCASE`,
  );
}

export async function loadSavedMeal(db: Db, id: string): Promise<SavedMealDraft | null> {
  const m = await db.getFirstAsync<{ id: string; name: string }>(`SELECT id, name FROM saved_meals WHERE id = ?`, id);
  if (!m) return null;
  const items = await db.getAllAsync<SavedMealItem>(
    `SELECT ${SNAPSHOT_COLS} FROM saved_meal_items WHERE saved_meal_id = ? ORDER BY position, created_at, id`,
    id,
  );
  return { id: m.id, name: m.name, items };
}

/** Renames the meal and replaces its items, in one transaction. */
export async function updateSavedMeal(db: Db, draft: SavedMealDraft): Promise<void> {
  const now = nowIso();
  await runInTransaction(db, async () => {
    await db.runAsync(`UPDATE saved_meals SET name = ?, updated_at = ? WHERE id = ?`, draft.name.trim(), now, draft.id);
    await db.runAsync(`DELETE FROM saved_meal_items WHERE saved_meal_id = ?`, draft.id);
    await insertItems(db, draft.id, draft.items, now);
  });
}

export async function deleteSavedMeal(db: Db, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM saved_meals WHERE id = ?`, id);
}

/** Copies the snapshots onto the end of a meal and marks their foods as used. Returns the new entry ids. */
export async function addSavedMealEntries(db: Db, id: string, date: string, meal: MealType): Promise<string[]> {
  const draft = await loadSavedMeal(db, id);
  if (!draft || draft.items.length === 0) return [];
  let ids: string[] = [];
  await runInTransaction(db, async () => {
    ids = await appendEntries(db, date, meal, draft.items);
    for (const i of draft.items) {
      if (i.food_id && i.unit) await touchFood(db, i.food_id, i.quantity, i.unit);
    }
  });
  return ids;
}

/** Like addSavedMealEntries, returning the item count. */
export async function addSavedMealToDiary(db: Db, id: string, date: string, meal: MealType): Promise<number> {
  return (await addSavedMealEntries(db, id, date, meal)).length;
}
