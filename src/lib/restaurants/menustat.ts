/**
 * MenuStat 2018 (NYC Health Department open data, 96 chains) → restaurant rows. The CSV:
 * https://data.cityofnewyork.us/api/v3/views/qgc5-ecnb/export.csv?accessType=DOWNLOAD (columns checked 2026-12-14:
 * Menu_Item_ID, Year, restaurant, Item_Name, Food_Category, Serving_Size, Serving_Size_Unit, Serving_Size_household,
 * Calories, Total_Fat, Carbohydrates, Protein, Dietary_Fiber, Kids_Meal, Limited_Time_Offer, Regional, Shareable).
 * Numbers can carry thousands separators ("1,210"). Serving_Size_Unit is g, oz, fl oz or ml, or empty.
 */
import { slugify } from './validate';
import type { Category, ChainEntry, RestaurantRow } from './types';

export const MENUSTAT_YEAR = '2018';

const CATEGORY: Record<string, Category> = {
  Beverages: 'drinks',
  Entrees: 'entrees',
  Burgers: 'burgers',
  'Toppings & Ingredients': 'components',
  Desserts: 'desserts',
  'Appetizers & Sides': 'sides',
  Sandwiches: 'sandwiches',
  Salads: 'salads',
  Soup: 'sides',
  'Fried Potatoes': 'sides',
  'Baked Goods': 'desserts',
  Pizza: 'pizza',
};

const G_PER_OZ = 28.3495;
const ML_PER_FL_OZ = 29.5735;

const num = (s: string | undefined): number | null => {
  const t = (s ?? '').trim().replace(/,/g, '');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places;

/** Weight or volume of one serving, or nulls when MenuStat doesn't give one. */
function measure(size: number | null, unit: string): { amount: number | null; unit: 'g' | 'ml' | null } {
  if (size == null || size <= 0) return { amount: null, unit: null };
  switch (unit.trim().toLowerCase()) {
    case 'g': return { amount: round(size), unit: 'g' };
    case 'oz': return { amount: round(size * G_PER_OZ), unit: 'g' };
    case 'ml': return { amount: round(size), unit: 'ml' };
    case 'fl oz': return { amount: round(size * ML_PER_FL_OZ), unit: 'ml' };
    default: return { amount: null, unit: null };
  }
}

export interface MenustatResult {
  rows: RestaurantRow[];
  /** Chains named in the CSV that chains.json doesn't map (they get no rows). */
  unmapped: string[];
  skipped: { year: number; incomplete: number; limitedTime: number };
}

/**
 * 2018 rows with calories, protein, carbs and fat, minus limited-time items (D4). Kids and regional
 * items stay. Same-named items of one chain get the serving or calories added so the list never shows
 * two identical lines.
 */
export function menustatRows(records: readonly Record<string, string>[], chains: readonly ChainEntry[]): MenustatResult {
  const bySource = new Map(chains.filter((c) => c.menustat).map((c) => [c.menustat as string, c.slug]));
  const unmapped = new Set<string>();
  const skipped = { year: 0, incomplete: 0, limitedTime: 0 };
  const rows: RestaurantRow[] = [];
  for (const r of records) {
    if (r.Year !== MENUSTAT_YEAR) {
      skipped.year++;
      continue;
    }
    const chain = bySource.get(r.restaurant);
    if (!chain) {
      unmapped.add(r.restaurant);
      continue;
    }
    const kcal = num(r.Calories);
    const protein = num(r.Protein);
    const carbs = num(r.Carbohydrates);
    const fat = num(r.Total_Fat);
    if (kcal == null || protein == null || carbs == null || fat == null || kcal < 0 || protein < 0 || carbs < 0 || fat < 0) {
      skipped.incomplete++;
      continue;
    }
    if (r.Limited_Time_Offer === '1') {
      skipped.limitedTime++;
      continue;
    }
    const name = r.Item_Name.trim();
    const category = CATEGORY[r.Food_Category];
    if (!name || !category || !r.Menu_Item_ID) {
      skipped.incomplete++;
      continue;
    }
    const m = measure(num(r.Serving_Size), r.Serving_Size_Unit);
    const fiber = num(r.Dietary_Fiber);
    rows.push({
      chain,
      id: `ms-${r.Menu_Item_ID}`,
      name,
      category,
      serving: r.Serving_Size_household?.trim() ?? '',
      amount: m.amount,
      unit: m.unit,
      kcal, protein, carbs, fat,
      fiber: fiber != null && fiber >= 0 ? fiber : null,
      origin: 'menustat',
    });
  }
  return { rows: disambiguate(rows), unmapped: [...unmapped].sort(), skipped };
}

/** Items with the same name in one chain: add the serving, then the calories, then the id. */
export function disambiguate(rows: RestaurantRow[]): RestaurantRow[] {
  const count = new Map<string, number>();
  const key = (r: RestaurantRow) => `${r.chain}/${slugify(r.name)}`;
  for (const r of rows) count.set(key(r), (count.get(key(r)) ?? 0) + 1);
  const withServing = rows.map((r) => ((count.get(key(r)) ?? 0) > 1 && r.serving ? { ...r, name: `${r.name} (${r.serving})` } : r));
  const count2 = new Map<string, number>();
  for (const r of withServing) count2.set(key(r), (count2.get(key(r)) ?? 0) + 1);
  const withKcal = withServing.map((r) => ((count2.get(key(r)) ?? 0) > 1 ? { ...r, name: `${r.name} (${Math.round(r.kcal)} kcal)` } : r));
  const count3 = new Map<string, number>();
  for (const r of withKcal) count3.set(key(r), (count3.get(key(r)) ?? 0) + 1);
  return withKcal.map((r) => ((count3.get(key(r)) ?? 0) > 1 ? { ...r, name: `${r.name} (${r.id})` } : r));
}
