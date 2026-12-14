import {
  amountLabel,
  defaultPortion,
  formatGrams,
  formatKcal,
  isServingKey,
  newServingId,
  parseServings,
  servingIdOf,
  kcalFromMacros,
  nutrientsFor,
  per100FromLabel,
  remaining,
  scaleEntry,
  sumNutrients,
  unitOptions,
  type FoodLike,
} from '../nutrition';
import { G_PER_OZ, ML_PER_FLOZ } from '../units';

const oats: FoodLike = {
  base: 'g',
  kcal: 380,
  protein: 13,
  carbs: 67,
  fat: 7,
  fiber: 10,
  servings: [{ id: 'l0', label: '1 cup', amount: 40 }],
};
const slice: FoodLike = { base: 'serving', kcal: 90, protein: 3, carbs: 17, fat: 1, fiber: null, servings: [{ id: 'l0', label: '1 slice', amount: 1 }] };
const milk: FoodLike = { base: 'ml', kcal: 50, protein: 3.4, carbs: 5, fat: 2, fiber: null, servings: [] };

describe('per100FromLabel', () => {
  it('scales a per-serving label to per 100 g', () => {
    const r = per100FromLabel({ kcal: 190, protein: 10, carbs: 20, fat: 8, fiber: 2 }, 50);
    expect(r).toEqual({ kcal: 380, protein: 20, carbs: 40, fat: 16, fiber: 4 });
  });
  it('keeps missing fibre missing', () => {
    expect(per100FromLabel({ kcal: 100, protein: 0, carbs: 0, fat: 0, fiber: null }, 25).fiber).toBeNull();
  });
});

describe('unitOptions', () => {
  it('lists servings first, then g and oz', () => {
    expect(unitOptions(oats).map((o) => o.key)).toEqual(['s:l0', 'g', 'oz']);
  });
  it('offers fl oz only for ml foods', () => {
    expect(unitOptions(milk).map((o) => o.key)).toEqual(['ml', 'floz']);
  });
  it('offers only servings for a serving-only food', () => {
    expect(unitOptions(slice).map((o) => o.key)).toEqual(['s:l0']);
  });
});

describe('nutrientsFor', () => {
  it('computes grams', () => {
    const n = nutrientsFor(oats, 50, 'g');
    expect(n.kcal).toBeCloseTo(190);
    expect(n.amount).toBe(50);
  });
  it('converts oz and fl oz round trip', () => {
    expect(nutrientsFor(oats, 2, 'oz').amount).toBeCloseTo(2 * G_PER_OZ);
    expect(nutrientsFor(milk, 8, 'floz').amount).toBeCloseTo(8 * ML_PER_FLOZ);
    expect(nutrientsFor(oats, 2, 'oz').kcal).toBeCloseTo(nutrientsFor(oats, 2 * G_PER_OZ, 'g').kcal);
  });
  it('uses the serving weight', () => {
    const n = nutrientsFor(oats, 1.5, 's:l0');
    expect(n.amount).toBeCloseTo(60);
    expect(n.kcal).toBeCloseTo(228);
  });
  it('multiplies a serving-only food and has no amount', () => {
    const n = nutrientsFor(slice, 2, 's:l0');
    expect(n.kcal).toBe(180);
    expect(n.amount).toBeNull();
  });
  it('throws on a unit the food does not offer', () => {
    expect(() => nutrientsFor(slice, 1, 'g')).toThrow();
  });
});

describe('scaleEntry', () => {
  it('scales totals without the food', () => {
    const e = { quantity: 2, amount: 100, kcal: 200, protein: 10, carbs: 20, fat: 4, fiber: 1 };
    expect(scaleEntry(e, 3)).toEqual({ quantity: 3, amount: 150, kcal: 300, protein: 15, carbs: 30, fat: 6, fiber: 1.5 });
  });
  it('keeps null amount and fibre', () => {
    const e = { quantity: 1, amount: null, kcal: 90, protein: 3, carbs: 17, fat: 1, fiber: null };
    expect(scaleEntry(e, 2)).toMatchObject({ amount: null, fiber: null, kcal: 180 });
  });
});

describe('totals and formatting', () => {
  it('kcalFromMacros is 4/4/9', () => expect(kcalFromMacros(10, 20, 5)).toBe(165));
  it('sums unrounded, rounds at display', () => {
    const rows = Array.from({ length: 3 }, () => ({ kcal: 100.4, protein: 0, carbs: 0, fat: 0, fiber: null }));
    expect(formatKcal(sumNutrients(rows).kcal)).toBe('301');
    expect(rows.map((r) => Math.round(r.kcal)).reduce((a, b) => a + b)).toBe(300);
  });
  it('formats', () => {
    expect(formatKcal(1450)).toBe('1,450');
    expect(formatGrams(4.26)).toBe('4.3');
    expect(formatGrams(42.6)).toBe('43');
  });
  it('remaining reports left or over', () => {
    expect(remaining(2200, 1450)).toEqual({ left: 750 });
    expect(remaining(2000, 2120)).toEqual({ over: 120 });
    expect(remaining(2000, 2000)).toEqual({ left: 0 });
  });
});

describe('defaultPortion and amountLabel', () => {
  it('defaults to 1 serving, else 100 g', () => {
    expect(defaultPortion(oats)).toEqual({ quantity: 1, unit: 's:l0' });
    expect(defaultPortion(milk)).toEqual({ quantity: 100, unit: 'ml' });
  });
  it('uses the last amount if its unit still exists', () => {
    expect(defaultPortion({ ...oats, last_quantity: 60, last_unit: 'g' })).toEqual({ quantity: 60, unit: 'g' });
    expect(defaultPortion({ ...oats, last_quantity: 2, last_unit: 's:l3' })).toEqual({ quantity: 1, unit: 's:l0' });
  });
  it('labels amounts', () => {
    expect(amountLabel({ quantity: 1.5, unit: 's:l0', unit_label: '1 bar' })).toBe('1.5 × 1 bar');
    expect(amountLabel({ quantity: 1, unit: 's:l0', unit_label: '1 bar' })).toBe('1 bar');
    expect(amountLabel({ quantity: 150, unit: 'g', unit_label: null })).toBe('150 g');
    expect(amountLabel({ quantity: 5, unit: 'floz', unit_label: null })).toBe('5 fl oz');
    expect(amountLabel({ quantity: 1, unit: null, unit_label: null })).toBe('');
  });
});

describe('stable serving ids', () => {
  const two: FoodLike = { ...oats, servings: [{ id: 'a', label: '1 cup', amount: 40 }, { id: 'b', label: '1 bowl', amount: 80 }] };
  it('keys follow the id, not the position', () => {
    expect(unitOptions(two).map((o) => o.key)).toEqual(['s:a', 's:b', 'g', 'oz']);
    const reordered: FoodLike = { ...two, servings: [two.servings[1], two.servings[0]] };
    expect(nutrientsFor(reordered, 1, 's:b').amount).toBe(80);
  });
  it('serving-only foods look the serving up by id', () => {
    const f: FoodLike = { ...slice, servings: [{ id: 'a', label: 'half', amount: 0.5 }, { id: 'b', label: 'whole', amount: 1 }] };
    expect(nutrientsFor(f, 1, 's:a').kcal).toBe(45);
  });
  it('isServingKey / servingIdOf', () => {
    expect(isServingKey('s:abc')).toBe(true);
    expect(isServingKey('g')).toBe(false);
    expect(servingIdOf('s:abc')).toBe('abc');
  });
  it('parseServings gives id-less servings their legacy id by position', () => {
    expect(parseServings('[{"label":"a","amount":1},{"label":"b","amount":2}]').map((s) => s.id)).toEqual(['l0', 'l1']);
  });
  it('newServingId starts with a letter', () => {
    expect(newServingId()).toMatch(/^[a-z][a-z0-9]+$/);
  });
});
