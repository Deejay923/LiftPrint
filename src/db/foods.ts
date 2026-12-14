/**
 * Foods: custom foods you create (source 'custom'); stage 6 adds cached online foods. Nutrients are
 * per 100 g/ml (base 'g' | 'ml') or per 1 serving (base 'serving'). Diary entries and saved-meal
 * items copy their numbers in, so deleting or editing a food never rewrites history unless asked.
 */
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';
import { nutrientsFor, parseServings, unitOptions, type FoodBase, type FoodLike, type FoodServing } from '@/lib/nutrition';
import { matchesSearch } from '@/lib/search';

import type { Db } from './types';

export interface FoodRow {
  id: string;
  source: string;
  source_id: string | null;
  barcode: string | null;
  name: string;
  brand: string | null;
  base: FoodBase;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
  servings: string;
  last_used_at: string | null;
  last_quantity: number | null;
  last_unit: string | null;
  created_at: string;
  updated_at: string;
}

/** A food with its servings parsed. */
export type Food = Omit<FoodRow, 'servings'> & FoodLike;

export function toFood(row: FoodRow): Food {
  return { ...row, servings: parseServings(row.servings) };
}

export interface FoodInput {
  name: string;
  brand: string | null;
  base: FoodBase;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
  servings: FoodServing[];
  barcode?: string | null;
}

export async function getFood(db: Db, id: string): Promise<Food | null> {
  const row = await db.getFirstAsync<FoodRow>(`SELECT * FROM foods WHERE id = ?`, id);
  return row ? toFood(row) : null;
}

export async function createFood(db: Db, input: FoodInput): Promise<string> {
  const id = newId();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO foods (id, source, barcode, name, brand, base, kcal, protein, carbs, fat, fiber, servings, created_at, updated_at)
     VALUES (?, 'custom', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, input.barcode ?? null, input.name.trim(), input.brand?.trim() || null, input.base,
    input.kcal, input.protein, input.carbs, input.fat, input.fiber, JSON.stringify(input.servings), now, now,
  );
  return id;
}

export async function updateFood(db: Db, id: string, input: FoodInput): Promise<void> {
  await db.runAsync(
    `UPDATE foods SET name = ?, brand = ?, base = ?, kcal = ?, protein = ?, carbs = ?, fat = ?, fiber = ?,
       servings = ?, updated_at = ? WHERE id = ?`,
    input.name.trim(), input.brand?.trim() || null, input.base, input.kcal, input.protein, input.carbs,
    input.fat, input.fiber, JSON.stringify(input.servings), nowIso(), id,
  );
}

/** Hard delete. Entries and saved-meal items keep their numbers (food_id becomes null). */
export async function deleteFood(db: Db, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM foods WHERE id = ?`, id);
}

export async function listRecentFoods(db: Db, limit = 30): Promise<Food[]> {
  const rows = await db.getAllAsync<FoodRow>(
    `SELECT * FROM foods WHERE last_used_at IS NOT NULL ORDER BY last_used_at DESC LIMIT ?`,
    limit,
  );
  return rows.map(toFood);
}

export async function listMyFoods(db: Db): Promise<Food[]> {
  const rows = await db.getAllAsync<FoodRow>(`SELECT * FROM foods WHERE source = 'custom' ORDER BY name COLLATE NOCASE`);
  return rows.map(toFood);
}

/** Name/brand match over every stored food; `onlyCustom` limits it to My foods. */
export async function searchLocalFoods(db: Db, query: string, opts: { onlyCustom?: boolean; limit?: number } = {}): Promise<Food[]> {
  const rows = await db.getAllAsync<FoodRow>(
    `SELECT * FROM foods ${opts.onlyCustom ? `WHERE source = 'custom'` : ''} ORDER BY last_used_at DESC, name COLLATE NOCASE`,
  );
  return rows
    .filter((r) => matchesSearch(`${r.brand ?? ''} ${r.name}`, query))
    .slice(0, opts.limit ?? 50)
    .map(toFood);
}

export async function touchFood(db: Db, id: string, quantity: number, unit: string): Promise<void> {
  await db.runAsync(`UPDATE foods SET last_used_at = ?, last_quantity = ?, last_unit = ? WHERE id = ?`, nowIso(), quantity, unit, id);
}

export async function entriesUsingFood(db: Db, id: string): Promise<{ count: number; from: string | null; to: string | null }> {
  const r = await db.getFirstAsync<{ n: number; a: string | null; b: string | null }>(
    `SELECT COUNT(*) AS n, MIN(date) AS a, MAX(date) AS b FROM diary_entries WHERE food_id = ?`,
    id,
  );
  return { count: r?.n ?? 0, from: r?.a ?? null, to: r?.b ?? null };
}

/**
 * Recomputes every diary entry that uses the food from its quantity and unit. Entries whose unit
 * no longer exists on the food (a serving that was removed) keep their old numbers and are counted.
 */
export async function reapplyFoodToEntries(db: Db, id: string): Promise<{ updated: number; skipped: number }> {
  const food = await getFood(db, id);
  if (!food) return { updated: 0, skipped: 0 };
  const entries = await db.getAllAsync<{ id: string; quantity: number; unit: string | null }>(
    `SELECT id, quantity, unit FROM diary_entries WHERE food_id = ?`,
    id,
  );
  const options = unitOptions(food);
  let updated = 0;
  let skipped = 0;
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    for (const e of entries) {
      const opt = e.unit ? options.find((o) => o.key === e.unit) : null;
      if (!e.unit || !opt) {
        skipped++;
        continue;
      }
      const n = nutrientsFor(food, e.quantity, e.unit);
      await db.runAsync(
        `UPDATE diary_entries SET name = ?, amount = ?, unit_label = ?, kcal = ?, protein = ?, carbs = ?, fat = ?, fiber = ?, updated_at = ?
         WHERE id = ?`,
        food.name, n.amount, e.unit.startsWith('s:') ? opt.label : null, n.kcal, n.protein, n.carbs, n.fat, n.fiber, now, e.id,
      );
      updated++;
    }
  });
  return { updated, skipped };
}
