/**
 * Builds the bundled USDA database (assets/foods-usda-<release>.db) from FoodData_Central bulk JSON.
 * Used by scripts/build-food-db.mts and by tests, so both write the same schema. Pure: it takes a
 * minimal handle, which node:sqlite's DatabaseSync satisfies.
 *
 * Bulk JSON (FoodData_Central_foundation_food_json_*, _sr_legacy_food_json_*, checked 2026-12-14):
 * `{ FoundationFoods: [...] }` / `{ SRLegacyFoods: [...] }`, each food shaped like the /food/{id}
 * detail call: foodNutrients as { nutrient: { id }, amount } and foodPortions with gramWeight, so
 * usdaToFood handles it unchanged. dataType is "Foundation" or "SR Legacy".
 */
import { bundleSchema } from './bundleSchema';
import { distinctShortNames } from './bundleText';
import { normaliseForSearch } from './text';
import type { OnlineFood } from './types';
import { usdaToFood, type UsdaFood } from './usda';

export interface SqlWriter {
  exec(sql: string): void;
  prepare(sql: string): { run(...params: (string | number | null)[]): unknown };
}

export interface BuildResult {
  written: number;
  /** No usable calories. */
  dropped: number;
  /** Same name as a food already kept (USDA lists some foods in both Foundation and SR Legacy). */
  duplicates: number;
}

interface Converted {
  food: OnlineFood;
  foundation: boolean;
}

/**
 * Of two records with the same name, the one to keep: the one with household servings ("1 cup"),
 * then Foundation (the newer lab analysis) over SR Legacy.
 */
function preferred(a: Converted, b: Converted): Converted {
  const sa = a.food.servings.length > 0;
  const sb = b.food.servings.length > 0;
  if (sa !== sb) return sa ? a : b;
  if (a.foundation !== b.foundation) return a.foundation ? a : b;
  return a;
}

/**
 * Converts and writes every food. Foods with no usable calories are dropped; a food whose name
 * (ignoring case) is already in the list keeps one record, so search never shows the same line twice.
 */
export function writeBundle(db: SqlWriter, foods: readonly UsdaFood[], meta: { release: string; builtAt?: string }): BuildResult {
  let dropped = 0;
  const byName = new Map<string, Converted>();
  for (const f of foods) {
    const food = usdaToFood(f);
    if (!food) {
      dropped++;
      continue;
    }
    const c: Converted = { food, foundation: f.dataType === 'Foundation' };
    const key = normaliseForSearch(food.name);
    const had = byName.get(key);
    byName.set(key, had ? preferred(had, c) : c);
  }
  const kept = [...byName.values()];
  const shortNames = distinctShortNames(kept.map((c) => c.food.name));

  db.exec(bundleSchema);
  const insert = db.prepare(
    `INSERT OR REPLACE INTO foods (fdc_id, data_type, name, short_name, search, kcal, protein, carbs, fat, fiber, servings)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const setMeta = db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`);
  db.exec('BEGIN');
  kept.forEach(({ food, foundation }, i) =>
    insert.run(
      food.source_id,
      foundation ? 'foundation' : 'sr',
      food.name,
      shortNames[i],
      normaliseForSearch(food.name),
      food.kcal,
      food.protein,
      food.carbs,
      food.fat,
      food.fiber,
      JSON.stringify(food.servings),
    ),
  );
  setMeta.run('release', meta.release);
  setMeta.run('row_count', String(kept.length));
  setMeta.run('built_at', meta.builtAt ?? new Date().toISOString());
  db.exec('COMMIT');
  return { written: kept.length, dropped, duplicates: foods.length - dropped - kept.length };
}
