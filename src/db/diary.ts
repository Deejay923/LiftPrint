/**
 * The food diary. An entry belongs to the date it was added on, in one of four meals, and holds
 * a snapshot of its nutrients (food_id is only a link back for editing and re-applying).
 */
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';
import { snapshotOf } from '@/lib/foodItems';
import { scaleEntry, sumNutrients, unitOptions, type Nutrients } from '@/lib/nutrition';

import { getFood, touchFood, type Food } from './foods';
import { runInTransaction } from './tx';
import type { Db, MealType } from './types';

/** What an entry holds besides where it sits: shared with saved-meal items. */
export interface EntrySnapshot extends Nutrients {
  food_id: string | null;
  name: string;
  quantity: number;
  /** `g`, `ml`, `oz`, `floz`, `s:<index>`, or null for a quick add. */
  unit: string | null;
  unit_label: string | null;
  /** Total grams/ml; null for serving-only foods and quick adds. */
  amount: number | null;
}

export interface DiaryEntryRow extends EntrySnapshot {
  /** The chain, for entries of restaurant foods ("Big Mac" · McDonald's); null otherwise. */
  chain?: string | null;
  id: string;
  date: string;
  meal: MealType;
  position: number;
}

export type DayEntries = Record<MealType, DiaryEntryRow[]>;

const emptyDay = (): DayEntries => ({ breakfast: [], lunch: [], dinner: [], snacks: [] });

export async function dayEntries(db: Db, date: string): Promise<DayEntries> {
  const rows = await db.getAllAsync<DiaryEntryRow>(
    `SELECT e.*, CASE WHEN f.source = 'restaurant' THEN f.brand END AS chain
     FROM diary_entries e LEFT JOIN foods f ON f.id = e.food_id
     WHERE e.date = ? ORDER BY e.position, e.created_at, e.id`,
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

/**
 * Inserts snapshots (new ids) at the end of a meal, in order, and returns their ids. Doesn't open
 * a transaction: callers that insert several rows or write elsewhere too wrap it in one.
 */
export async function appendEntries(
  db: Db,
  date: string,
  meal: MealType,
  items: readonly EntrySnapshot[],
): Promise<string[]> {
  const now = nowIso();
  let pos = await nextPosition(db, date, meal);
  const ids: string[] = [];
  for (const i of items) {
    const id = newId();
    await db.runAsync(
      `INSERT INTO diary_entries
       (id, date, meal, food_id, name, quantity, unit, unit_label, amount, kcal, protein, carbs, fat, fiber, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, date, meal, i.food_id, i.name, i.quantity, i.unit, i.unit_label, i.amount,
      i.kcal, i.protein, i.carbs, i.fat, i.fiber, pos++, now, now,
    );
    ids.push(id);
  }
  return ids;
}

export async function addFoodEntry(
  db: Db,
  args: { date: string; meal: MealType; food: Food; quantity: number; unit: string },
): Promise<string> {
  const { date, meal, food, quantity, unit } = args;
  const snapshot = snapshotOf(food, quantity, unit);
  let id = '';
  await runInTransaction(db, async () => {
    [id] = await appendEntries(db, date, meal, [snapshot]);
    await touchFood(db, food.id, quantity, unit);
  });
  return id;
}

export interface QuickValues {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

const quickName = (name: string) => name.trim() || 'Quick add';

export async function addQuickEntry(db: Db, args: QuickValues & { date: string; meal: MealType }): Promise<string> {
  const [id] = await appendEntries(db, args.date, args.meal, [
    {
      food_id: null, name: quickName(args.name), quantity: 1, unit: null, unit_label: null, amount: null,
      kcal: args.kcal, protein: args.protein, carbs: args.carbs, fat: args.fat, fiber: null,
    },
  ]);
  return id;
}

/** The position for an entry that stays in its meal, or the end of the meal it moves to. */
async function positionFor(db: Db, e: DiaryEntryRow, meal: MealType): Promise<number> {
  return meal === e.meal ? e.position : nextPosition(db, e.date, meal);
}

/** Edits a quick add's name, numbers and meal. */
export async function updateQuickEntry(db: Db, id: string, v: QuickValues & { meal: MealType }): Promise<void> {
  const e = await getEntry(db, id);
  if (!e) return;
  await db.runAsync(
    `UPDATE diary_entries SET name = ?, kcal = ?, protein = ?, carbs = ?, fat = ?, meal = ?, position = ?, updated_at = ?
     WHERE id = ?`,
    quickName(v.name), v.kcal, v.protein, v.carbs, v.fat, v.meal, await positionFor(db, e, v.meal), nowIso(), id,
  );
}

/**
 * Changes a food entry's quantity, unit and/or meal. A new quantity in the same unit just rescales
 * the stored numbers (so it works after the food is deleted or edited "for future entries only");
 * a new unit needs the food.
 */
export async function updateEntry(
  db: Db,
  id: string,
  patch: { quantity?: number; unit?: string; meal?: MealType },
): Promise<void> {
  const e = await getEntry(db, id);
  if (!e) return;
  if (e.unit == null) throw new Error('Edit a quick add with updateQuickEntry.');
  const quantity = patch.quantity ?? e.quantity;
  const unit = patch.unit ?? e.unit;
  let next: EntrySnapshot = e;
  if (unit !== e.unit) {
    const food = e.food_id ? await getFood(db, e.food_id) : null;
    if (!food) throw new Error('This food was deleted, so only the amount can change.');
    if (!unitOptions(food).some((o) => o.key === unit)) throw new Error(`"${unit}" isn't available for ${food.name}.`);
    next = snapshotOf(food, quantity, unit);
  } else if (quantity !== e.quantity) {
    next = scaleEntry(e, quantity);
  }
  const meal = patch.meal ?? e.meal;
  await runInTransaction(db, async () => {
    await db.runAsync(
      `UPDATE diary_entries SET meal = ?, position = ?, quantity = ?, unit = ?, unit_label = ?, amount = ?,
         kcal = ?, protein = ?, carbs = ?, fat = ?, fiber = ?, updated_at = ? WHERE id = ?`,
      meal, await positionFor(db, e, meal), quantity, unit, next.unit_label, next.amount,
      next.kcal, next.protein, next.carbs, next.fat, next.fiber, nowIso(), id,
    );
    if (e.food_id && (quantity !== e.quantity || unit !== e.unit)) await touchFood(db, e.food_id, quantity, unit);
  });
}

export async function deleteEntry(db: Db, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM diary_entries WHERE id = ?`, id);
}

export async function clearMeal(db: Db, date: string, meal: MealType): Promise<void> {
  await db.runAsync(`DELETE FROM diary_entries WHERE date = ? AND meal = ?`, date, meal);
}

/** Copies a meal's entries (new ids) onto the end of another meal. Returns the new ids (none if the meal is empty). */
export async function copyMealEntries(db: Db, fromDate: string, fromMeal: MealType, toDate: string, toMeal: MealType): Promise<string[]> {
  const rows = await db.getAllAsync<DiaryEntryRow>(
    `SELECT * FROM diary_entries WHERE date = ? AND meal = ? ORDER BY position, created_at, id`,
    fromDate,
    fromMeal,
  );
  if (rows.length === 0) return [];
  let ids: string[] = [];
  await runInTransaction(db, async () => {
    ids = await appendEntries(db, toDate, toMeal, rows);
  });
  return ids;
}

/** Like copyMealEntries, returning how many were copied. */
export async function copyMeal(db: Db, fromDate: string, fromMeal: MealType, toDate: string, toMeal: MealType): Promise<number> {
  return (await copyMealEntries(db, fromDate, fromMeal, toDate, toMeal)).length;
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
