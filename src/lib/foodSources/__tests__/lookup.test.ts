/**
 * @jest-environment node
 */
import { createFood } from '@/db/foods';
import { migrateDb } from '@/db/schema';
import { createTestDb } from '@/test/nodeDb';

import { SOURCES } from '../index';
import { lookupBarcode } from '../lookup';
import { FoodSourceError, type OnlineFood } from '../types';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const food = (source: 'off' | 'usda'): OnlineFood => ({
  source, source_id: '9', barcode: '3017620422003', name: 'Nutella', brand: null, base: 'g', kcal: 539, protein: 6, carbs: 57, fat: 31,
  fiber: null, servings: [], suspect: false,
});

async function setup() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

afterEach(() => jest.restoreAllMocks());

describe('barcode lookup order', () => {
  it('your own foods first, without touching the network', async () => {
    const db = await setup();
    const id = await createFood(db, { name: 'Mine', brand: null, base: 'g', kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: null, servings: [], barcode: '3017620422003' });
    const off = jest.spyOn(SOURCES.off, 'lookupBarcode');
    expect(await lookupBarcode(db, '3017620422003')).toEqual({ kind: 'found', foodId: id, from: 'local' });
    expect(off).not.toHaveBeenCalled();
  });

  it('Open Food Facts, saved once, then found locally next time', async () => {
    const db = await setup();
    jest.spyOn(SOURCES.off, 'lookupBarcode').mockResolvedValue(food('off'));
    const usda = jest.spyOn(SOURCES.usda, 'lookupBarcode');
    const first = await lookupBarcode(db, '3017620422003');
    expect(first).toMatchObject({ kind: 'found', from: 'off' });
    expect(usda).not.toHaveBeenCalled();
    expect(await lookupBarcode(db, '3017620422003')).toMatchObject({ kind: 'found', from: 'local' });
  });

  it('falls through to USDA, then to not found', async () => {
    const db = await setup();
    jest.spyOn(SOURCES.off, 'lookupBarcode').mockResolvedValue(null);
    const usda = jest.spyOn(SOURCES.usda, 'lookupBarcode').mockResolvedValueOnce(food('usda')).mockResolvedValueOnce(null);
    expect(await lookupBarcode(db, '3017620422003')).toMatchObject({ kind: 'found', from: 'usda' });
    await db.runAsync(`DELETE FROM foods`);
    expect(await lookupBarcode(db, '3017620422003')).toEqual({ kind: 'notfound' });
    expect(usda).toHaveBeenCalledTimes(2);
  });

  it('a failing source is reported, not mistaken for "not found"', async () => {
    const db = await setup();
    jest.spyOn(SOURCES.off, 'lookupBarcode').mockRejectedValue(new FoodSourceError('offline', 'x'));
    jest.spyOn(SOURCES.usda, 'lookupBarcode').mockResolvedValue(null);
    const r = await lookupBarcode(db, '3017620422003');
    expect(r.kind).toBe('error');
    expect(r.kind === 'error' && r.message).toMatch(/Open Food Facts/);
  });
});
