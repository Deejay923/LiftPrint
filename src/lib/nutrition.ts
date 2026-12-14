import { G_PER_OZ, ML_PER_FLOZ } from './units';

/** Nutrients for some amount of food. Fibre is optional on labels. */
export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
}

export type FoodBase = 'g' | 'ml' | 'serving';

export interface FoodServing {
  /** Stable id: entries store `s:<id>`, so reordering or removing servings never remaps them. */
  id: string;
  label: string;
  /** In base units (g or ml); 1 for serving-only foods. */
  amount: number;
}

/** What the maths needs from a food: nutrients per 100 g/ml (or per 1 serving) and its servings. */
export interface FoodLike extends Nutrients {
  base: FoodBase;
  servings: FoodServing[];
}

export interface UnitOption {
  /**
   * `g`, `ml`, `oz`, `floz` or `s:<serving id>`. Serving ids are stable, so the key survives
   * reordering and removing other servings.
   */
  key: string;
  label: string;
  /** Grams or ml in one of this unit; null for serving-only foods. */
  grams: number | null;
}

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: null };

const add = (a: number | null, b: number | null) => (a == null && b == null ? null : (a ?? 0) + (b ?? 0));
const mul = (a: number | null, k: number) => (a == null ? null : a * k);

/** Label shows a serving: convert to per 100 g/ml. */
export function per100FromLabel(perServing: Nutrients, servingAmount: number): Nutrients {
  const k = 100 / servingAmount;
  return {
    kcal: perServing.kcal * k,
    protein: perServing.protein * k,
    carbs: perServing.carbs * k,
    fat: perServing.fat * k,
    fiber: mul(perServing.fiber, k),
  };
}

/** True for a serving unit key (`s:<id>`), false for g, ml, oz and fl oz. */
export function isServingKey(key: string | null | undefined): boolean {
  return !!key && key.startsWith('s:');
}

export function servingIdOf(key: string): string {
  return key.slice(2);
}

/** The id a serving without one gets: its position, so old data converts the same way everywhere. */
export const legacyServingId = (index: number) => `l${index}`;

/** A fresh serving id: short, random, always starts with a letter. */
export function newServingId(): string {
  return `k${Math.random().toString(36).slice(2, 9).padEnd(7, '0')}`;
}

/** Gives every serving without an id its legacy id (by position). Servings that have one are untouched. */
export function withServingIds<T extends { id?: string }>(servings: readonly T[]): (T & { id: string })[] {
  return servings.map((s, i) => ({ ...s, id: s.id || legacyServingId(i) }));
}

export function parseServings(json: string | null | undefined): FoodServing[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    if (!Array.isArray(v)) return [];
    // Filter first, so a bad row doesn't shift the legacy ids of the rows after it.
    return v
      .map((s, i) => (s && typeof s.label === 'string' && Number.isFinite(Number(s.amount)) && Number(s.amount) > 0
        ? { id: typeof s.id === 'string' && s.id ? s.id : legacyServingId(i), label: s.label, amount: Number(s.amount) }
        : null))
      .filter((s): s is FoodServing => s != null);
  } catch {
    return [];
  }
}

/** Servings first (the default is the first one), then g + oz or ml + fl oz. Serving-only: servings only. */
export function unitOptions(food: Pick<FoodLike, 'base' | 'servings'>): UnitOption[] {
  const servings: UnitOption[] = food.servings.map((s) => ({
    key: `s:${s.id}`,
    label: s.label,
    grams: food.base === 'serving' ? null : s.amount,
  }));
  if (food.base === 'serving') {
    return servings.length > 0 ? servings : [{ key: `s:${legacyServingId(0)}`, label: 'serving', grams: null }];
  }
  const base: UnitOption[] =
    food.base === 'g'
      ? [
          { key: 'g', label: 'g', grams: 1 },
          { key: 'oz', label: 'oz', grams: G_PER_OZ },
        ]
      : [
          { key: 'ml', label: 'ml', grams: 1 },
          { key: 'floz', label: 'fl oz', grams: ML_PER_FLOZ },
        ];
  return [...servings, ...base];
}

/** The serving's label to snapshot for a unit key, or null for g/ml/oz/fl oz. */
export function servingLabel(food: Pick<FoodLike, 'base' | 'servings'>, unitKey: string): string | null {
  if (!isServingKey(unitKey)) return null;
  return unitOptions(food).find((o) => o.key === unitKey)?.label ?? null;
}

/** The quantity and unit for a one-tap add: last time's, else the default unit (1 serving, or 100 g/ml). */
export function defaultPortion(food: FoodLike & { last_quantity?: number | null; last_unit?: string | null }): { quantity: number; unit: string } {
  const opts = unitOptions(food);
  if (food.last_quantity && food.last_unit && opts.some((o) => o.key === food.last_unit)) {
    return { quantity: food.last_quantity, unit: food.last_unit };
  }
  const first = opts[0];
  return { quantity: isServingKey(first.key) ? 1 : 100, unit: first.key };
}

export function nutrientsFor(food: FoodLike, quantity: number, unitKey: string): Nutrients & { amount: number | null } {
  const opt = unitOptions(food).find((o) => o.key === unitKey);
  if (!opt) throw new Error(`Unknown unit "${unitKey}"`);
  if (food.base === 'serving') {
    const k = quantity * (food.servings.find((s) => s.id === servingIdOf(unitKey))?.amount ?? 1);
    return {
      kcal: food.kcal * k,
      protein: food.protein * k,
      carbs: food.carbs * k,
      fat: food.fat * k,
      fiber: mul(food.fiber, k),
      amount: null,
    };
  }
  const amount = quantity * (opt.grams ?? 1);
  const k = amount / 100;
  return {
    kcal: food.kcal * k,
    protein: food.protein * k,
    carbs: food.carbs * k,
    fat: food.fat * k,
    fiber: mul(food.fiber, k),
    amount,
  };
}

/** Rescales an entry's totals to a new quantity, without needing its food. */
export function scaleEntry<E extends Nutrients & { quantity: number; amount: number | null }>(entry: E, newQuantity: number): E {
  const k = entry.quantity > 0 ? newQuantity / entry.quantity : 0;
  return {
    ...entry,
    quantity: newQuantity,
    amount: entry.amount == null ? null : entry.amount * k,
    kcal: entry.kcal * k,
    protein: entry.protein * k,
    carbs: entry.carbs * k,
    fat: entry.fat * k,
    fiber: mul(entry.fiber, k),
  };
}

export function kcalFromMacros(protein: number, carbs: number, fat: number): number {
  return 4 * protein + 4 * carbs + 9 * fat;
}

/** Sums unrounded values; round only for display so a day's total isn't off by row-rounding. */
export function sumNutrients(list: readonly Nutrients[]): Nutrients {
  return list.reduce<Nutrients>(
    (t, n) => ({
      kcal: t.kcal + n.kcal,
      protein: t.protein + n.protein,
      carbs: t.carbs + n.carbs,
      fat: t.fat + n.fat,
      fiber: add(t.fiber, n.fiber),
    }),
    { ...ZERO },
  );
}

export function formatKcal(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** One decimal under 10 g, otherwise whole. */
export function formatGrams(n: number): string {
  const r = Math.abs(n) < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return String(r);
}

export function remaining(goal: number, eaten: number): { left: number } | { over: number } {
  const diff = Math.round(goal) - Math.round(eaten);
  return diff >= 0 ? { left: diff } : { over: -diff };
}

/** "1.5 × 1 bar", "150 g", "5 fl oz": how an entry's amount reads in the diary. */
export function amountLabel(e: { quantity: number; unit: string | null; unit_label: string | null }): string {
  const q = String(Math.round(e.quantity * 100) / 100);
  if (e.unit == null) return '';
  if (isServingKey(e.unit)) {
    const label = e.unit_label ?? 'serving';
    return e.quantity === 1 ? label : `${q} × ${label}`;
  }
  return `${q} ${e.unit === 'floz' ? 'fl oz' : e.unit}`;
}

/** "P 20 · C 30 · F 8", or "P 20" when carbs and fat are hidden. */
export function macroLine(n: Pick<Nutrients, 'protein' | 'carbs' | 'fat'>, mode: 'full' | 'kcalProtein'): string {
  const p = `P ${formatGrams(n.protein)}`;
  return mode === 'kcalProtein' ? p : `${p} · C ${formatGrams(n.carbs)} · F ${formatGrams(n.fat)}`;
}
