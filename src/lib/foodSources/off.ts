/**
 * Open Food Facts. Field names verified against live responses on 2026-12-13 (see __fixtures__):
 *  - product API  GET world.openfoodfacts.org/api/v2/product/{code}?fields=…  → { status: 1|0, product }.
 *    Not found: HTTP 200 (or 404) with { status: 0 }.
 *  - search       GET search.openfoodfacts.org/search?q=…  (Search-a-licious) → { hits: [product…] }.
 *    The legacy /cgi/search.pl now answers with an "account required" HTML page, so it isn't used.
 *  - nutriments: `energy-kcal_100g`, `energy-kj_100g`, `proteins_100g`, `carbohydrates_100g`,
 *    `fat_100g`, `fiber_100g` (all per 100 g or per 100 ml; OFF normalises).
 *  - there is no per-100-ml flag: a drink is recognised by `product_quantity_unit` = "ml" or an
 *    ml / cl / l / fl oz unit in `serving_size` / `quantity`.
 *  - `serving_size` is free text ("1 portion (330 ml)"), `serving_quantity` its weight/volume as a number.
 *  - `brands` is "A, B" in the product API and an array (sometimes "xx:Name") in search hits.
 * Limits: 10 searches/min and 15 product reads/min per IP; going over risks a ban.
 */
import Constants from 'expo-constants';

import { isValidBarcode } from '../barcode';
import { MAX_KCAL_PER_100, looksWrong } from '../foodQuality';
import { legacyServingId } from '../nutrition';

import { getJson } from './http';
import { createLimiter } from './limiter';
import { num } from './text';
import { FoodSourceError, SOURCE_LABEL, type FoodSource, type OnlineFood } from './types';

const OFF_USER_AGENT = `LiftPrint/${Constants.expoConfig?.version ?? '1.0'} (personal, non-commercial)`;
const HEADERS = { 'User-Agent': OFF_USER_AGENT };
const FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity,quantity,product_quantity_unit';

export interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string | string[];
  nutriments?: Record<string, unknown>;
  serving_size?: string;
  serving_quantity?: number | string;
  quantity?: string;
  product_quantity_unit?: string;
}

const LIQUID = /\d\s*(ml|cl|dl|l|fl\.?\s?oz)\b/i;

function firstBrand(b: OffProduct['brands']): string | null {
  const list = Array.isArray(b) ? b : (b ?? '').split(',');
  const name = list.map((x) => String(x).replace(/^[a-z]{2}:/, '').trim()).find(Boolean);
  return name ?? null;
}

/** Converts one OFF product to a food, or null when it has no usable calories. Pure. */
export function offToFood(p: OffProduct): OnlineFood | null {
  const n = p.nutriments ?? {};
  const kj = num(n['energy-kj_100g']);
  const kcal = num(n['energy-kcal_100g']) ?? (kj != null ? kj / 4.184 : null);
  const name = p.product_name?.trim();
  if (!name || !p.code || kcal == null || kcal < 0 || kcal > MAX_KCAL_PER_100) return null;
  const protein = num(n['proteins_100g']) ?? 0;
  const carbs = num(n['carbohydrates_100g']) ?? 0;
  const fat = num(n['fat_100g']) ?? 0;
  const fiber = num(n['fiber_100g']);

  const sizeText = p.serving_size?.trim() ?? '';
  const liquid =
    p.product_quantity_unit?.toLowerCase() === 'ml' || LIQUID.test(sizeText) || (!sizeText && LIQUID.test(p.quantity ?? ''));
  // "(36 g)" or "(330 ml)" in the serving text is a fallback for a missing serving_quantity.
  const inText = /(\d+(?:\.\d+)?)\s*(g|ml)\b/i.exec(sizeText);
  const grams = num(p.serving_quantity) ?? (inText ? Number(inText[1]) : null);
  const servings = sizeText && grams != null && grams > 0 ? [{ id: legacyServingId(0), label: sizeText, amount: grams }] : [];

  return {
    source: 'off',
    source_id: p.code,
    barcode: p.code,
    name,
    brand: firstBrand(p.brands),
    base: liquid ? 'ml' : 'g',
    kcal, protein, carbs, fat, fiber,
    servings,
    suspect: looksWrong({ kcal, protein, carbs, fat }),
  };
}

/** Two limiters, below OFF's 10/min and 15/min, so a burst never reaches a ban. */
const searchLimiter = createLimiter(8, 60_000);
const readLimiter = createLimiter(12, 60_000);

function guard(l: ReturnType<typeof createLimiter>) {
  const r = l.tryAcquire();
  if (!r.ok) throw new FoodSourceError('limit', `${SOURCE_LABEL.off} is rate limited`, r.retryInMs);
}

export const offSource: FoodSource = {
  id: 'off',
  async search(query, signal) {
    guard(searchLimiter);
    const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=25&fields=${FIELDS}`;
    const data = (await getJson(url, { signal, headers: HEADERS })) as { hits?: OffProduct[] } | null;
    return (data?.hits ?? []).map(offToFood).filter((f): f is OnlineFood => f != null);
  },
  async lookupBarcode(code, signal) {
    if (!isValidBarcode(code)) return null;
    guard(readLimiter);
    // OFF stores most codes as EAN-13: a 12-digit UPC-A is found under its zero-padded form.
    const padded = code.length === 12 ? `0${code}` : code;
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(padded)}?fields=${FIELDS}`;
    const data = (await getJson(url, { signal, headers: HEADERS, allow404: true })) as
      | { status?: number; product?: OffProduct }
      | null;
    if (!data || data.status !== 1 || !data.product) return null;
    return offToFood({ ...data.product, code: data.product.code ?? padded });
  },
};
