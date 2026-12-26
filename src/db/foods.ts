/**
 * Foods: custom foods you create (source 'custom'); stage 6 adds cached online foods. Nutrients are
 * per 100 g/ml (base 'g' | 'ml') or per 1 serving (base 'serving'). Diary entries and saved-meal
 * items copy their numbers in, so deleting or editing a food never rewrites history unless asked.
 */
import { normaliseBarcode } from '@/lib/barcode';
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';
import { legacyServingId, newServingId, nutrientsFor, parseServings, servingLabel, unitOptions, type FoodBase, type FoodLike, type FoodServing } from '@/lib/nutrition';
import { matchesSearch } from '@/lib/search';

import type { OnlineFood } from '@/lib/foodSources/types';

import { runInTransaction } from './tx';
import type { Db } from './types';

export interface FoodRow {
  id: string;
  source: string;
  source_id: string | null;
  barcode: string | null;
  barcode_norm: string | null;
  /** 1 once you've edited an online food: a refresh never overwrites it. */
  edited: number;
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
  /** A serving without an id gets a fresh one when saved. */
  servings: (Omit<FoodServing, 'id'> & { id?: string })[];
  barcode?: string | null;
}

const servingsJson = (servings: FoodInput['servings']) =>
  JSON.stringify(servings.map((s) => ({ id: s.id || newServingId(), label: s.label, amount: s.amount })));

export async function getFood(db: Db, id: string): Promise<Food | null> {
  const row = await db.getFirstAsync<FoodRow>(`SELECT * FROM foods WHERE id = ?`, id);
  return row ? toFood(row) : null;
}

/** Inserts a new food row: yours ('custom', no source_id) or one from an online source. */
async function insertFood(db: Db, input: FoodInput, source: string, sourceId: string | null): Promise<string> {
  const id = newId();
  const now = nowIso();
  const barcode = input.barcode?.trim() || null;
  await db.runAsync(
    `INSERT INTO foods (id, source, source_id, barcode, barcode_norm, name, brand, base, kcal, protein, carbs, fat, fiber, servings, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, source, sourceId, barcode, normaliseBarcode(barcode), input.name.trim(), input.brand?.trim() || null, input.base,
    input.kcal, input.protein, input.carbs, input.fat, input.fiber, servingsJson(input.servings), now, now,
  );
  return id;
}

export function createFood(db: Db, input: FoodInput): Promise<string> {
  return insertFood(db, input, 'custom', null);
}

/** Saves an edit. Editing an online food marks it `edited`, so refreshing it never overwrites your changes. */
export async function updateFood(db: Db, id: string, input: FoodInput): Promise<void> {
  const barcode = input.barcode === undefined ? undefined : input.barcode?.trim() || null;
  await db.runAsync(
    `UPDATE foods SET name = ?, brand = ?, base = ?, kcal = ?, protein = ?, carbs = ?, fat = ?, fiber = ?,
       servings = ?, updated_at = ?, edited = CASE WHEN source = 'custom' THEN 0 ELSE 1 END
       ${barcode === undefined ? '' : ', barcode = ?, barcode_norm = ?'} WHERE id = ?`,
    input.name.trim(), input.brand?.trim() || null, input.base, input.kcal, input.protein, input.carbs,
    input.fat, input.fiber, servingsJson(input.servings), nowIso(),
    ...(barcode === undefined ? [] : [barcode, normaliseBarcode(barcode)]), id,
  );
}

/**
 * Saves an online food the first time you open or log it (not for every search result: each row
 * goes into backups). Finds it by (source, source_id) first, so it's never duplicated; a food you
 * edited is left as it is.
 */
export async function upsertOnlineFood(db: Db, food: OnlineFood): Promise<string> {
  const existing = await db.getFirstAsync<{ id: string; edited: number }>(
    `SELECT id, edited FROM foods WHERE source = ? AND source_id = ?`,
    food.source, food.source_id,
  );
  const now = nowIso();
  if (existing) {
    if (!existing.edited) {
      await db.runAsync(
        `UPDATE foods SET name = ?, brand = ?, base = ?, kcal = ?, protein = ?, carbs = ?, fat = ?, fiber = ?,
           servings = ?, barcode = ?, barcode_norm = ?, updated_at = ? WHERE id = ?`,
        food.name, food.brand, food.base, food.kcal, food.protein, food.carbs, food.fat, food.fiber,
        servingsJson(food.servings), food.barcode, normaliseBarcode(food.barcode), now, existing.id,
      );
    }
    return existing.id;
  }
  return insertFood(db, food, food.source, food.source_id);
}

/** Foods with this barcode (any form of it), the one you used most recently first. */
export async function findByBarcode(db: Db, code: string): Promise<Food | null> {
  const norm = normaliseBarcode(code);
  if (!norm) return null;
  const row = await db.getFirstAsync<FoodRow>(
    `SELECT * FROM foods WHERE barcode_norm = ? ORDER BY last_used_at IS NULL, last_used_at DESC, updated_at DESC LIMIT 1`,
    norm,
  );
  return row ? toFood(row) : null;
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

/** Chains you've logged food from, most recent first: `slug` is the first part of the restaurant source_id. */
export async function listRecentChains(db: Db, limit = 8): Promise<{ slug: string; name: string }[]> {
  const rows = await db.getAllAsync<{ source_id: string; brand: string | null }>(
    `SELECT source_id, brand FROM foods WHERE source = 'restaurant' AND last_used_at IS NOT NULL AND source_id LIKE '%/%'
     ORDER BY last_used_at DESC`,
  );
  const seen = new Map<string, string>();
  for (const r of rows) {
    const slug = r.source_id.slice(0, r.source_id.indexOf('/'));
    if (!seen.has(slug)) seen.set(slug, r.brand?.trim() || slug);
    if (seen.size >= limit) break;
  }
  return [...seen].map(([slug, name]) => ({ slug, name }));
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
  const keys = new Set(unitOptions(food).map((o) => o.key));
  let updated = 0;
  let skipped = 0;
  const now = nowIso();
  await runInTransaction(db, async () => {
    for (const e of entries) {
      if (!e.unit || !keys.has(e.unit)) {
        skipped++;
        continue;
      }
      const n = nutrientsFor(food, e.quantity, e.unit);
      await db.runAsync(
        `UPDATE diary_entries SET name = ?, amount = ?, unit_label = ?, kcal = ?, protein = ?, carbs = ?, fat = ?, fiber = ?, updated_at = ?
         WHERE id = ?`,
        food.name, n.amount, servingLabel(food, e.unit), n.kcal, n.protein, n.carbs, n.fat, n.fiber, now, e.id,
      );
      updated++;
    }
  });
  return { updated, skipped };
}

/**
 * Converts old position-based serving keys (`s:0`) to stable ids (`s:l0`), in one transaction.
 * Idempotent. Foods whose servings lack ids get `l<index>`; entries, saved-meal items and last-used
 * units that point at a food are rewritten. Snapshots of deleted foods keep their keys (they show
 * from unit_label). Doesn't touch updated_at: it's a format change, not an edit, so it mustn't win merges.
 */
export async function normaliseServingKeys(db: Db): Promise<void> {
  const foods = await db.getAllAsync<{ id: string; servings: string }>(`SELECT id, servings FROM foods`);
  for (const f of foods) {
    let raw: unknown;
    try {
      raw = JSON.parse(f.servings);
    } catch {
      continue;
    }
    if (!Array.isArray(raw) || raw.every((s) => s && typeof s.id === 'string' && s.id)) continue;
    const next = raw.map((s, i) => (s && typeof s.id === 'string' && s.id ? s : { ...s, id: legacyServingId(i) }));
    await db.runAsync(`UPDATE foods SET servings = ? WHERE id = ?`, JSON.stringify(next), f.id);
  }
  for (const [table, col] of [['diary_entries', 'unit'], ['saved_meal_items', 'unit'], ['foods', 'last_unit']] as const) {
    const idCol = table === 'foods' ? 'id' : 'food_id';
    await db.runAsync(
      `UPDATE ${table} SET ${col} = 's:l' || substr(${col}, 3)
       WHERE ${col} GLOB 's:[0-9]*' AND ${col} NOT GLOB 's:*[^0-9]*' AND ${idCol} IN (SELECT id FROM foods)`,
    );
  }
}

/** Fills barcode_norm for foods that have a barcode but no normalised copy. */
export async function backfillBarcodeNorm(db: Db): Promise<void> {
  const rows = await db.getAllAsync<{ id: string; barcode: string }>(
    `SELECT id, barcode FROM foods WHERE barcode IS NOT NULL AND barcode_norm IS NULL`,
  );
  for (const r of rows) {
    await db.runAsync(`UPDATE foods SET barcode_norm = ? WHERE id = ?`, normaliseBarcode(r.barcode), r.id);
  }
}
