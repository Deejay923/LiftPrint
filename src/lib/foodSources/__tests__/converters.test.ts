/* Converters run against responses captured live on 2026-12-13 (see __fixtures__). */
import { offToFood, type OffProduct } from '../off';
import { portionsToServings, usdaToFood, type UsdaFood } from '../usda';

/* eslint-disable @typescript-eslint/no-require-imports */
const fx = (name: string) => require(`../__fixtures__/${name}.json`);

describe('Open Food Facts converter', () => {
  it('per 100 g food with no serving', () => {
    const f = offToFood(fx('off-nutella').product)!;
    expect(f).toMatchObject({
      source: 'off', source_id: '3017620422003', barcode: '3017620422003', name: 'Nutella', brand: 'Ferrero',
      base: 'g', kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: 0, servings: [], suspect: false,
    });
  });
  it('a drink is per 100 ml, with its serving', () => {
    const f = offToFood(fx('off-cola-ml').product)!;
    expect(f).toMatchObject({ base: 'ml', kcal: 44, servings: [{ id: 'l0', label: '1 portion (330 ml)', amount: 330 }] });
  });
  it('search hits: brand arrays and serving text', () => {
    const hits = fx('off-sal').hits as OffProduct[];
    const peanut = offToFood(hits[0])!;
    expect(peanut).toMatchObject({ name: 'Peanut Proud Peanut Butter', brand: 'Peanut Proud', kcal: 562.5, servings: [] });
    const cookie = offToFood(hits[1])!;
    expect(cookie.servings).toEqual([{ id: 'l0', label: '1 COOKIE (36 g)', amount: 36 }]);
  });
  it('takes the serving weight from the text when serving_quantity is missing', () => {
    const f = offToFood({ code: '1', product_name: 'X', nutriments: { 'energy-kcal_100g': 100 }, serving_size: '3 Pieces (34 g)' })!;
    expect(f.servings[0].amount).toBe(34);
  });
  it('falls back to kJ', () => {
    expect(offToFood({ code: '1', product_name: 'X', nutriments: { 'energy-kj_100g': 418.4 } })!.kcal).toBeCloseTo(100);
  });
  it('drops products with no calories or impossible ones, and nameless ones', () => {
    expect(offToFood({ code: '1', product_name: 'X', nutriments: {} })).toBeNull();
    expect(offToFood({ code: '1', product_name: 'X', nutriments: { 'energy-kcal_100g': 4000 } })).toBeNull();
    expect(offToFood({ code: '1', nutriments: { 'energy-kcal_100g': 100 } })).toBeNull();
  });
  it('flags numbers that disagree', () => {
    const f = offToFood({ code: '1', product_name: 'X', nutriments: { 'energy-kcal_100g': 100, 'proteins_100g': 250 } })!;
    expect(f.suspect).toBe(true);
  });
});

describe('USDA converter', () => {
  it('branded with a gram serving', () => {
    const f = usdaToFood(fx('usda-gtin-search').foods[0])!;
    expect(f).toMatchObject({
      source: 'usda', source_id: '2057648', barcode: '094395000172', name: 'Cheddar Cheese', brand: 'Grafton Village',
      base: 'g', kcal: 393, protein: 21.4, carbs: 3.57, fat: 28.6, fiber: 0,
      servings: [{ id: 'l0', label: '1 Onz (28 g)', amount: 28 }],
    });
  });
  it('branded with an ml serving → base ml', () => {
    const foods = (fx('usda-branded-ml-search').foods as UsdaFood[]).map(usdaToFood);
    const pepsi = foods.find((f) => f?.source_id === '2560240')!;
    expect(pepsi).toMatchObject({ base: 'ml', kcal: 42 });
    expect(pepsi.servings).toEqual([{ id: 'l0', label: '12 fl oz (360 mL)', amount: 360 }]);
    expect(foods.find((f) => f?.source_id === '2398061')!.servings[0]).toMatchObject({ label: '1 Can (355 ml)', amount: 355 });
  });
  it('branded with no weight uses the label per serving (synthetic: weight removed, labelNutrients added)', () => {
    const raw = { ...fx('usda-gtin-search').foods[0], servingSize: undefined, servingSizeUnit: undefined, householdServingFullText: '1 BAR',
      labelNutrients: { calories: { value: 110 }, protein: { value: 6 }, carbohydrates: { value: 12 }, fat: { value: 4 } } };
    expect(usdaToFood(raw)).toMatchObject({ base: 'serving', kcal: 110, protein: 6, servings: [{ id: 'l0', label: '1 Bar', amount: 1 }] });
  });
  it('Foundation: per 100 g from the search result, servings wait for details', () => {
    const f = usdaToFood(fx('usda-foundation-search').foods[0])!;
    expect(f).toMatchObject({ source_id: '1105073', brand: null, barcode: null, base: 'g', kcal: 85, needsDetails: true, servings: [] });
  });
  it('Foundation detail: nutrients in the detail shape, portions as servings', () => {
    const f = usdaToFood(fx('usda-foundation-detail'))!;
    expect(f.kcal).toBe(85);
    expect(f.needsDetails).toBe(false);
    expect(f.servings[0]).toEqual({ id: 'l0', label: '1 banana (Peeled)', amount: 110 });
  });
  it('SR Legacy detail: modifier-only portions, ordered', () => {
    const f = usdaToFood(fx('usda-sr-detail'))!;
    expect(f.servings.length).toBeGreaterThan(2);
    expect(f.servings.some((s) => s.label.startsWith('1 cup, sliced') && s.amount === 150)).toBe(true);
    expect(new Set(f.servings.map((s) => s.label)).size).toBe(f.servings.length);
  });
  it('SR search result', () => {
    expect(usdaToFood(fx('usda-sr-search').foods[0])).toMatchObject({ base: 'g', kcal: 346, name: 'Bananas, dehydrated, or banana powder' });
  });
  it('portions skip RACC and zero weights', () => {
    expect(portionsToServings([{ amount: 1, gramWeight: 140, measureUnit: { name: 'RACC' } }, { amount: 1, gramWeight: 0, modifier: 'x' }])).toEqual([]);
  });
  it('drops a food with no kcal and one above 900', () => {
    expect(usdaToFood({ fdcId: 1, description: 'X', dataType: 'SR Legacy', foodNutrients: [{ nutrientId: 1003, value: 5 }] })).toBeNull();
    expect(usdaToFood({ fdcId: 1, description: 'X', dataType: 'SR Legacy', foodNutrients: [{ nutrientId: 1008, value: 950 }] })).toBeNull();
  });
  it('uses Atwater energy when 1008 is missing', () => {
    expect(usdaToFood({ fdcId: 1, description: 'X', dataType: 'Foundation', foodNutrients: [{ nutrientId: 2047, value: 120 }] })!.kcal).toBe(120);
  });
  it('falls back to carbs by summation and NLEA fat, preferring the usual ids', () => {
    const only = usdaToFood({
      fdcId: 1,
      description: 'X',
      dataType: 'Foundation',
      foodNutrients: [{ nutrientId: 1008, value: 120 }, { nutrientId: 1050, value: 20 }, { nutrientId: 1085, value: 3 }],
    })!;
    expect(only).toMatchObject({ carbs: 20, fat: 3 });
    const both = usdaToFood({
      fdcId: 1,
      description: 'X',
      dataType: 'Foundation',
      foodNutrients: [{ nutrientId: 1008, value: 120 }, { nutrientId: 1005, value: 22 }, { nutrientId: 1050, value: 20 }],
    })!;
    expect(both.carbs).toBe(22);
  });
});
