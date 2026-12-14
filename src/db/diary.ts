/**
 * The food diary. An entry belongs to the date it was added on, in one of four meals, and holds
 * a snapshot of its nutrients (food_id is only a link back for editing and re-applying).
 */
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';
import { nutrientsFor, scaleEntry, sumNutrients, unitOptions, type Nutrients } from '@/lib/nutrition';

import { getFood, touchFood, type Food } from './foods';
import type { Db, MealType } from './types';
import { MEALS } from './types';

export interface DiaryEntryRow extends Nutrients {
  id: string;
  date: string;
  meal: MealType;
  food_id: string | null;
  name: string;
  quantity: number;
  /** `g`, `ml`, `oz`, `floz`, `s:<index>`, or null for a quick add. */
  unit: string | null;
  unit_label: string | null;
  /** Total grams/ml; null for serving-only foods and quick adds. */
  amount: number | null;
  position: number;
}

export type DayEntries = Record<MealType, DiaryEntryRow[]>;

const emptyDay = (): DayEntries => ({ breakfast: [], lunch: [], dinner: [], snacks: [] });

export async function dayEntries(db: Db, date: string): Promise<DayEntries> {
  const rows = await db.getAllAsync<DiaryEntryRow>(
    `SELECT * FROM diary_entries WHERE date = ? ORDER BY position, created_at, id`,
    date,
  );
  const day = emptyDay();
  for (const r of rows) (day[r.meal] ??= []).push(r);
  return day;
}

export async function getEntry(db: Db, id: string): Promise<DiaryEntryRow | null> {
  return db.getFirstAsync<DiaryEntryRow>(`SELECT * FROM diary_entries WHERE id = ?`, id);
}

async function nextPosition(db: Db, date: string, meal: MealType): Promise<number> {
  const r = await db.getFirstAsync<{ p: number | null }>(
    `SELECT MAX(position) AS p FROM diary_entries WHERE date = ? AND meal = ?`,
    date,
    meal,
  );
  return (r?.p ?? -1) + 1;
}

const INSERT = `INSERT INTO diary_entries
  (id, date, meal, food_id, name, quantity, unit, unit_label, amount, kcal, protein, carbs, fat, fiber, position, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

export async function addFoodEntry(
  db: Db,
  args: { date: string; meal: MealType; food: Food; quantity: number; unit: string },
): Promise<string> {
  const { date, meal, food, quantity, unit } = args;
  const n = nutrientsFor(food, quantity, unit);
  const opt = unitOptions(food).find((o) => o.key === unit)!;
  const id = newId();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      INSERT,
      id, date, meal, food.id, food.name, quantity, unit, unit.startsWith('s:') ? opt.label : null, n.amount,
      n.kcal, n.protein, n.carbs, n.fat, n.fiber, await nextPosition(db, date, meal), now, now,
    );
    await touchFood(db, food.id, quantity, unit);
  });
  return id;
}

export async function addQuickEntry(
  db: Db,
  args: { date: string; meal: MealType; name: string; kcal: number; protein: number; carbs: number; fat: number },
): Promise<string> {
  const id = newId();
  const now = nowIso();
  await db.runAsync(
    INSERT,
    id, args.date, args.meal, null, args.name.trim() || 'Quick add', 1, null, null, null,
    args.kcal, args.protein, args.carbs, args.fat, null, await nextPosition(db, args.date, args.meal), now, now,
  );
  return id;
}

/** Edits a quick add's name and numbers. */
export async function updateQuickEntry(
  db: Db,
  id: string,
  v: { name: string; kcal: number; protein: number; carbs: number; fat: number },
): Promise<void> {
  await db.runAsync(
    `UPDATE diary_entries SET name = ?, kcal = ?, protein = ?, carbs = ?, fat = ? , updated_at = ? WHERE id = ?`,
    v.name.trim() || 'Quick add', v.kcal, v.protein, v.carbs, v.fat, nowIso(), id,
  );
}

/**
 * Changes an entry's quantity, unit and/or meal. A new quantity in the same unit just rescales
 * the stored numbers (so it works after the food is deleted); a new unit needs the food.
 */
export async function updateEntry(
  db: Db,
  id: string,
  patch: { quantity?: number; unit?: string; meal?: MealType },
): Promise<void> {
  const e = await getEntry(db, id);
  if (!e) return;
  const quantity = patch.quantity ?? e.quantity;
  const unit = patch.unit ?? e.unit;
  let next: { amount: number | null; unit_label: string | null } & Nutrients = { ...e };
  if (e.unit == null) {
    // Quick add: only the meal can change.
  } else if (unit !== e.unit) {
    const food = e.food_id ? await getFood(db, e.food_id) : null;
    if (!food || !unit) throw new Error("This food was deleted, so only the amount can change.");
    const opt = unitOptions(food).find((o) => o.key === unit);
    if (!opt) throw new Error(`"${unit}" isn't available for ${food.name}.`);
    next = { ...nutrientsFor(food, quantity, unit), unit_label: unit.startsWith('s:') ? opt.label : null };
  } else if (quantity !== e.quantity) {
    next = scaleEntry(e, quantity);
  }
  const meal = patch.meal ?? e.meal;
  const position = meal === e.meal ? e.position : await nextPosition(db, e.date, meal);
  await db.runAsync(
    `UPDATE diary_entries SET meal = ?, position = ?, quantity = ?, unit = ?, unit_label = ?, amount = ?,
       kcal = ?, protein = ?, carbs = ?, fat = ?, fiber = ?, updated_at = ? WHERE id = ?`,
    meal, position, e.unit == null ? 1 : quantity, unit, next.unit_label, next.amount,
    next.kcal, next.protein, next.carbs, next.fat, next.fiber, nowIso(), id,
  );
  if (e.food_id && e.unit != null && (quantity !== e.quantity || unit !== e.unit)) {
    await touchFood(db, e.food_id, quantity, unit!);
  }
}

export async function deleteEntry(db: Db, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM diary_entries WHERE id = ?`, id);
}

export async function clearMeal(db: Db, date: string, meal: MealType): Promise<void> {
  await db.runAsync(`DELETE FROM diary_entries WHERE date = ? AND meal = ?`, date, meal);
}

/** Copies a meal's entries (new ids) onto the end of another meal. Returns how many were copied. */
export async function copyMeal(db: Db, fromDate: string, fromMeal: MealType, toDate: string, toMeal: MealType): Promise<number> {
  const rows = await db.getAllAsync<DiaryEntryRow>(
    `SELECT * FROM diary_entries WHERE date = ? AND meal = ? ORDER BY position, created_at, id`,
    fromDate,
    fromMeal,
  );
  if (rows.length === 0) return 0;
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    let pos = await nextPosition(db, toDate, toMeal);
    for (const r of rows) {
      await db.runAsync(
        INSERT,
        newId(), toDate, toMeal, r.food_id, r.name, r.quantity, r.unit, r.unit_label, r.amount,
        r.kcal, r.protein, r.carbs, r.fat, r.fiber, pos++, now, now,
      );
    }
  });
  return rows.length;
}

export interface MealDay {
  date: string;
  count: number;
  kcal: number;
}

/** The last days before `beforeDate` that have something in this meal, newest first. */
export async function recentDaysWithMeal(db: Db, meal: MealType, beforeDate: string, limit = 7): Promise<MealDay[]> {
  return db.getAllAsync<MealDay>(
    `SELECT date, COUNT(*) AS count, SUM(kcal) AS kcal FROM diary_entries
     WHERE meal = ? AND date < ? GROUP BY date ORDER BY date DESC LIMIT ?`,
    meal,
    beforeDate,
    limit,
  );
}

export async function dayTotals(db: Db, date: string): Promise<Nutrients> {
  const rows = await db.getAllAsync<Nutrients>(
    `SELECT kcal, protein, carbs, fat, fiber FROM diary_entries WHERE date = ?`,
    date,
  );
  return sumNutrients(rows);
}

export function mealTotals(entries: readonly DiaryEntryRow[]): Nutrients {
  return sumNutrients(entries);
}

export { MEALS };
