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
import { normaliseForSearch, shortName } from './bundleText';
import { usdaToFood, type UsdaFood } from './usda';

export interface SqlWriter {
  exec(sql: string): void;
  prepare(sql: string): { run(...params: (string | number | null)[]): unknown };
}

export interface BuildResult {
  written: number;
  dropped: number;
}

/** Converts and writes every food. Foods with no usable calories are dropped (and counted). */
export function writeBundle(db: SqlWriter, foods: readonly UsdaFood[], meta: { release: string }): BuildResult {
  db.exec(bundleSchema);
  const insert = db.prepare(
    `INSERT OR REPLACE INTO foods (fdc_id, data_type, name, short_name, search, kcal, protein, carbs, fat, fiber, servings)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  let written = 0;
  let dropped = 0;
  db.exec('BEGIN');
  for (const f of foods) {
    const food = usdaToFood(f);
    if (!food) {
      dropped++;
      continue;
    }
    insert.run(
      food.source_id,
      f.dataType === 'Foundation' ? 'foundation' : 'sr',
      food.name,
      shortName(food.name),
      normaliseForSearch(food.name),
      food.kcal,
      food.protein,
      food.carbs,
      food.fat,
      food.fiber,
      JSON.stringify(food.servings),
    );
    written++;
  }
  const meta_ = db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`);
  meta_.run('release', meta.release);
  meta_.run('row_count', String(written));
  meta_.run('built_at', new Date().toISOString());
  db.exec('COMMIT');
  return { written, dropped };
}
