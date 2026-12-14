/**
 * Saved meals: a named list of food snapshots (like diary entries) you can add to any meal in one tap.
 */
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';
import { sumNutrients, type Nutrients } from '@/lib/nutrition';

import { touchFood } from './foods';
import type { Db, MealType } from './types';

export interface SavedMealItem extends Nutrients {
  food_id: string | null;
  name: string;
  quantity: number;
  unit: string | null;
  unit_label: string | null;
  amount: number | null;
}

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

const ITEM_INSERT = `INSERT INTO saved_meal_items
  (id, saved_meal_id, position, food_id, name, quantity, unit, unit_label, amount, kcal, protein, carbs, fat, fiber, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

async function insertItems(db: Db, mealId: string, items: readonly SavedMealItem[], now: string) {
  let pos = 0;
  for (const i of items) {
    await db.runAsync(
      ITEM_INSERT,
      newId(), mealId, pos++, i.food_id, i.name, i.quantity, i.unit, i.unit_label, i.amount,
      i.kcal, i.protein, i.carbs, i.fat, i.fiber, now, now,
    );
  }
}

export async function saveMealFromDiary(db: Db, name: string, date: string, meal: MealType): Promise<string> {
  const rows = await db.getAllAsync<SavedMealItem>(
    `SELECT food_id, name, quantity, unit, unit_label, amount, kcal, protein, carbs, fat, fiber
     FROM diary_entries WHERE date = ? AND meal = ? ORDER BY position, created_at, id`,
    date,
    meal,
  );
  const id = newId();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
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
    `SELECT food_id, name, quantity, unit, unit_label, amount, kcal, protein, carbs, fat, fiber
     FROM saved_meal_items WHERE saved_meal_id = ? ORDER BY position, created_at, id`,
    id,
  );
  return { id: m.id, name: m.name, items };
}

/** Renames the meal and replaces its items, in one transaction. */
export async function updateSavedMeal(db: Db, draft: SavedMealDraft): Promise<void> {
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`UPDATE saved_meals SET name = ?, updated_at = ? WHERE id = ?`, draft.name.trim(), now, draft.id);
    await db.runAsync(`DELETE FROM saved_meal_items WHERE saved_meal_id = ?`, draft.id);
    await insertItems(db, draft.id, draft.items, now);
  });
}

export async function deleteSavedMeal(db: Db, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM saved_meals WHERE id = ?`, id);
}

export function savedMealTotals(items: readonly SavedMealItem[]): Nutrients {
  return sumNutrients(items);
}

/** Copies the snapshots onto the end of a meal and marks their foods as used. Returns the item count. */
export async function addSavedMealToDiary(db: Db, id: string, date: string, meal: MealType): Promise<number> {
  const draft = await loadSavedMeal(db, id);
  if (!draft || draft.items.length === 0) return 0;
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    const r = await db.getFirstAsync<{ p: number | null }>(
      `SELECT MAX(position) AS p FROM diary_entries WHERE date = ? AND meal = ?`,
      date,
      meal,
    );
    let pos = (r?.p ?? -1) + 1;
    for (const i of draft.items) {
      await db.runAsync(
        `INSERT INTO diary_entries
         (id, date, meal, food_id, name, quantity, unit, unit_label, amount, kcal, protein, carbs, fat, fiber, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(), date, meal, i.food_id, i.name, i.quantity, i.unit, i.unit_label, i.amount,
        i.kcal, i.protein, i.carbs, i.fat, i.fiber, pos++, now, now,
      );
      if (i.food_id && i.unit) await touchFood(db, i.food_id, i.quantity, i.unit);
    }
  });
  return draft.items.length;
}
