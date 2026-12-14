import { createLimiter } from '../limiter';
import { dedupeByBarcode, mergeOnline, rankOnline } from '../merge';
import { tidyCase } from '../text';
import type { OnlineFood } from '../types';

const food = (o: Partial<OnlineFood>): OnlineFood => ({
  source: 'off', source_id: '1', barcode: null, name: 'X', brand: null, base: 'g', kcal: 100, protein: 1, carbs: 1, fat: 1,
  fiber: null, servings: [], suspect: false, ...o,
});

describe('dedupeByBarcode', () => {
  it('merges UPC-A with EAN-13 and prefers USDA at equal completeness', () => {
    const off = food({ source: 'off', source_id: 'a', barcode: '0094395000172', name: 'Cheddar' });
    const usda = food({ source: 'usda', source_id: 'b', barcode: '094395000172', name: 'Cheddar Cheese' });
    const r = dedupeByBarcode([off, usda]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ source: 'usda', alsoOn: ['off'] });
  });
  it('prefers the fuller copy', () => {
    const off = food({ source: 'off', barcode: '5', fiber: 2, servings: [{ id: 'l0', label: 'a', amount: 1 }] });
    const usda = food({ source: 'usda', barcode: '5' });
    expect(dedupeByBarcode([usda, off])[0]).toMatchObject({ source: 'off', alsoOn: ['usda'] });
  });
  it('never merges by name', () => {
    expect(dedupeByBarcode([food({ source: 'off', name: 'Milk' }), food({ source: 'usda', name: 'Milk' })])).toHaveLength(2);
  });
});

describe('ranking and merging', () => {
  it('better name matches first, then fuller data, keeping source order on ties', () => {
    const a = food({ source_id: 'a', name: 'Peanut cookies' });
    const b = food({ source_id: 'b', name: 'Peanut butter' });
    const c = food({ source_id: 'c', name: 'Peanut butter', fiber: 1 });
    expect(rankOnline([a, b, c], 'peanut butter').map((f) => f.source_id)).toEqual(['c', 'b', 'a']);
  });
  it('leaves out foods you already have saved', () => {
    const r = mergeOnline([[food({ source_id: 'a' }), food({ source_id: 'b' })]], 'x', new Set(['off:a']));
    expect(r.map((f) => f.source_id)).toEqual(['b']);
  });
});

describe('limiter', () => {
  it('allows max per window and says when there is room again', () => {
    let t = 0;
    const l = createLimiter(2, 1000, () => t);
    expect(l.tryAcquire().ok).toBe(true);
    t = 100;
    expect(l.tryAcquire().ok).toBe(true);
    t = 200;
    expect(l.tryAcquire()).toEqual({ ok: false, retryInMs: 800 });
    t = 1001;
    expect(l.tryAcquire().ok).toBe(true);
  });
});

describe('tidyCase', () => {
  it('title-cases shouting, leaves normal text', () => {
    expect(tidyCase('CHEDDAR CHEESE')).toBe('Cheddar Cheese');
    expect(tidyCase('Chicken breast, roll')).toBe('Chicken breast, roll');
    expect(tidyCase('12 FL OZ (360 ML)')).toBe('12 Fl Oz (360 Ml)');
  });
});
