/**
 * USDA FoodData Central. Field names verified against live responses on 2026-12-13 (__fixtures__):
 *  - search  GET api.nal.usda.gov/fdc/v1/foods/search?query=&dataType=&pageSize=  → { foods: [...] }.
 *    A food's `foodNutrients` is flat: { nutrientId, nutrientNumber, nutrientName, value, unitName }.
 *    Branded foods add gtinUpc, brandOwner/brandName, servingSize, servingSizeUnit ("g", "ml", "MLT"),
 *    householdServingFullText ("1 CAN", "12 fl oz (360 mL)"). Search results carry no portions
 *    or labelNutrients. There is no GTIN parameter: a barcode goes in `query` and results are
 *    filtered on `gtinUpc`.
 *  - detail  GET /fdc/v1/food/{fdcId}  → foodNutrients as { nutrient: { id }, amount }, plus
 *    foodPortions [{ amount, gramWeight, modifier, measureUnit: { name }, sequenceNumber }] for
 *    Foundation / SR Legacy, and labelNutrients (per serving) for Branded.
 *  - nutrient ids: energy 1008 (kcal; Foundation foods without it have Atwater 2047 / 2048),
 *    protein 1003, fat 1004 (else 1085), carbs 1005 (else 1050 "by summation"), fibre 1079. Values are per 100 g (or per 100 ml for
 *    liquid Branded foods, e.g. cola 360 mL = 42 kcal).
 * Limits: 1,000/hour per key (this key measured 3,600); 429 blocks the key for an hour. No key = source off.
 */
import { isValidBarcode, normaliseBarcode } from '../barcode';
import { MAX_KCAL_PER_100, looksWrong } from '../foodQuality';
import { legacyServingId, type FoodServing } from '../nutrition';

import { getJson } from './http';
import { num, tidyCase } from './text';
import type { FoodSource, OnlineFood } from './types';

type FlatNutrient = { nutrientId?: number; value?: number };
type DetailNutrient = { nutrient?: { id?: number }; amount?: number };

export interface UsdaFood {
  fdcId: number;
  description?: string;
  dataType?: string;
  gtinUpc?: string;
  brandName?: string;
  brandOwner?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: (FlatNutrient & DetailNutrient)[];
  labelNutrients?: Record<string, { value?: number } | undefined>;
  foodPortions?: UsdaPortion[];
}

export interface UsdaPortion {
  amount?: number;
  gramWeight?: number;
  modifier?: string;
  sequenceNumber?: number;
  measureUnit?: { name?: string };
}

function nutrientMap(list: UsdaFood['foodNutrients']): Map<number, number> {
  const m = new Map<number, number>();
  for (const n of list ?? []) {
    const id = n.nutrientId ?? n.nutrient?.id;
    const v = n.value ?? n.amount;
    if (id != null && typeof v === 'number') m.set(id, v);
  }
  return m;
}

/** "g"/"GRM" → g, "ml"/"MLT" → ml, anything else (oz, each…) → null. */
function weightUnit(u: string | undefined): 'g' | 'ml' | null {
  const x = (u ?? '').toLowerCase();
  if (x === 'g' || x === 'grm') return 'g';
  if (x === 'ml' || x === 'mlt') return 'ml';
  return null;
}

function portionLabel(p: UsdaPortion): string {
  const amount = p.amount && p.amount > 0 ? p.amount : 1;
  const unit = p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name.toLowerCase() : '';
  const mod = p.modifier?.trim();
  const head = unit ? `${amount} ${unit}` : mod ? `${amount} ${mod}` : `${amount}`;
  return unit && mod ? `${head} (${mod})` : head;
}

/** Foundation / SR portions → servings (grams per portion), most common first, at most 8. */
export function portionsToServings(portions: UsdaPortion[] | undefined): FoodServing[] {
  const seen = new Set<string>();
  const out: { label: string; amount: number; seq: number }[] = [];
  for (const p of portions ?? []) {
    if (!p.gramWeight || p.gramWeight <= 0 || p.measureUnit?.name === 'RACC') continue;
    const label = portionLabel(p);
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ label, amount: p.gramWeight, seq: p.sequenceNumber ?? 99 });
  }
  return out
    .sort((a, b) => a.seq - b.seq)
    .slice(0, 8)
    .map((s, i) => ({ id: legacyServingId(i), label: s.label, amount: s.amount }));
}

/** Converts one FDC food (search result or detail) to a food, or null when it has no usable calories. Pure. */
export function usdaToFood(f: UsdaFood): OnlineFood | null {
  const m = nutrientMap(f.foodNutrients);
  const branded = f.dataType === 'Branded';
  const name = f.description ? tidyCase(f.description) : '';
  if (!name) return null;
  const unit = weightUnit(f.servingSizeUnit);
  const size = num(f.servingSize);
  const household = f.householdServingFullText ? tidyCase(f.householdServingFullText) : '';

  let kcal: number | null;
  let protein: number;
  let carbs: number;
  let fat: number;
  let fiber: number | null;
  let base: OnlineFood['base'] = 'g';
  let servings: FoodServing[] = [];

  if (branded && (unit == null || size == null || size <= 0) && f.labelNutrients?.calories?.value != null) {
    // No weight or volume: the label's per-serving numbers are all there is.
    const l = f.labelNutrients;
    kcal = l.calories?.value ?? null;
    protein = l.protein?.value ?? 0;
    carbs = l.carbohydrates?.value ?? 0;
    fat = l.fat?.value ?? 0;
    fiber = l.fiber?.value ?? null;
    base = 'serving';
    servings = [{ id: legacyServingId(0), label: household || '1 serving', amount: 1 }];
    if (kcal == null || kcal < 0) return null;
  } else {
    kcal = m.get(1008) ?? m.get(2047) ?? m.get(2048) ?? null;
    if (kcal == null || kcal < 0 || kcal > MAX_KCAL_PER_100) return null;
    protein = m.get(1003) ?? 0;
    // Some Foundation foods only have carbs "by summation" (1050) or fat as "total lipid (NLEA)" (1085).
    carbs = m.get(1005) ?? m.get(1050) ?? 0;
    fat = m.get(1004) ?? m.get(1085) ?? 0;
    fiber = m.get(1079) ?? null;
    if (branded && unit && size && size > 0) {
      base = unit;
      const label = household ? (household.includes(`${size}`) ? household : `${household} (${size} ${unit})`) : `${size} ${unit}`;
      servings = [{ id: legacyServingId(0), label, amount: size }];
    } else if (!branded) {
      servings = portionsToServings(f.foodPortions);
    }
  }
  const barcode = branded && f.gtinUpc ? f.gtinUpc : null;
  const brandText = branded ? f.brandName || f.brandOwner : undefined;
  const brand = brandText ? tidyCase(brandText) : null;
  return {
    source: 'usda',
    source_id: String(f.fdcId),
    barcode,
    name,
    brand,
    base,
    kcal, protein, carbs, fat, fiber,
    servings,
    suspect: base === 'serving' ? false : looksWrong({ kcal, protein, carbs, fat }),
    needsDetails: !branded && servings.length === 0,
  };
}

const key = () => process.env.EXPO_PUBLIC_USDA_API_KEY?.trim() ?? '';
const BASE = 'https://api.nal.usda.gov/fdc/v1';

async function searchRaw(query: string, dataTypes: string, signal?: AbortSignal): Promise<UsdaFood[]> {
  const url = `${BASE}/foods/search?api_key=${key()}&query=${encodeURIComponent(query)}&dataType=${encodeURIComponent(dataTypes)}&pageSize=25`;
  const data = (await getJson(url, { signal })) as { foods?: UsdaFood[] } | null;
  return data?.foods ?? [];
}

/**
 * Whether generic foods (Foundation, SR Legacy) are searched offline by the bundled database. When
 * they are, live search asks for Branded only: no duplicates, and fewer calls against the hourly limit.
 * Set by the search hook; the default (no bundle) keeps all three types.
 */
let genericOffline: () => Promise<boolean> = async () => false;
export const setGenericOffline = (f: () => Promise<boolean>) => {
  genericOffline = f;
};

export const usdaSource: FoodSource = {
  id: 'usda',
  async search(query, signal) {
    if (!key()) return [];
    const types = (await genericOffline()) ? 'Branded' : 'Branded,Foundation,SR Legacy';
    const raw = await searchRaw(query, types, signal);
    return raw.map(usdaToFood).filter((f): f is OnlineFood => f != null);
  },
  async lookupBarcode(code, signal) {
    if (!key() || !isValidBarcode(code)) return null;
    const want = normaliseBarcode(code);
    const raw = await searchRaw(code, 'Branded', signal);
    const hit = raw.find((f) => normaliseBarcode(f.gtinUpc) === want);
    return hit ? usdaToFood(hit) : null;
  },
  async details(food, signal) {
    if (!key() || !food.needsDetails) return food;
    const d = (await getJson(`${BASE}/food/${encodeURIComponent(food.source_id)}?api_key=${key()}`, { signal })) as UsdaFood | null;
    const full = d ? usdaToFood(d) : null;
    return full ? { ...full, needsDetails: false } : { ...food, needsDetails: false };
  },
};

/** False in a build made without a key: USDA search is then off, with no message. */
export const usdaEnabled = () => key().length > 0;
