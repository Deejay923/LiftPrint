/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';
import type { OnlineFood } from '@/lib/foodSources/types';

import { createFood, findByBarcode, getFood, searchLocalFoods, updateFood, upsertOnlineFood } from '../foods';
import { migrateDb } from '../schema';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const off: OnlineFood = {
  source: 'off', source_id: '3017620422003', barcode: '3017620422003', name: 'Nutella', brand: 'Ferrero', base: 'g',
  kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: 0, servings: [{ id: 'l0', label: '1 tbsp (15 g)', amount: 15 }], suspect: false,
};

async function fresh() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

describe('online foods', () => {
  it('upsert saves once and finds it again', async () => {
    const db = await fresh();
    const a = await upsertOnlineFood(db, off);
    const b = await upsertOnlineFood(db, { ...off, kcal: 540 });
    expect(b).toBe(a);
    expect(await db.getFirstAsync(`SELECT COUNT(*) AS n FROM foods`)).toEqual({ n: 1 });
    expect((await getFood(db, a))!).toMatchObject({ source: 'off', kcal: 540, barcode_norm: '3017620422003', edited: 0 });
  });

  it('a food you edited is not overwritten by a refresh', async () => {
    const db = await fresh();
    const id = await upsertOnlineFood(db, off);
    const f = (await getFood(db, id))!;
    await updateFood(db, id, { ...f, kcal: 500 });
    expect((await getFood(db, id))!.edited).toBe(1);
    await upsertOnlineFood(db, { ...off, kcal: 540 });
    expect((await getFood(db, id))!.kcal).toBe(500);
  });

  it('editing a custom food does not mark it edited', async () => {
    const db = await fresh();
    const id = await createFood(db, { name: 'Mine', brand: null, base: 'g', kcal: 100, protein: 0, carbs: 0, fat: 0, fiber: null, servings: [] });
    await updateFood(db, id, { ...(await getFood(db, id))! });
    expect((await getFood(db, id))!.edited).toBe(0);
  });

  it('finds a food by any form of its barcode, most recently used first', async () => {
    const db = await fresh();
    const a = await createFood(db, { name: 'Old', brand: null, base: 'g', kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: null, servings: [], barcode: '036000291452' });
    const b = await createFood(db, { name: 'New', brand: null, base: 'g', kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: null, servings: [], barcode: '0036000291452' });
    await db.runAsync(`UPDATE foods SET last_used_at = '2026-01-02T00:00:00.000Z' WHERE id = ?`, b);
    expect((await findByBarcode(db, '00036000291452'))!.id).toBe(b);
    expect((await findByBarcode(db, '036000291452'))!.id).toBe(b);
    expect(a).not.toBe(b);
    expect(await findByBarcode(db, '123')).toBeNull();
  });

  it('cached online foods show up in local search', async () => {
    const db = await fresh();
    await upsertOnlineFood(db, off);
    expect((await searchLocalFoods(db, 'nutella')).map((f) => f.name)).toEqual(['Nutella']);
  });

  it('updateFood keeps the barcode when none is given, and sets it when it is', async () => {
    const db = await fresh();
    const id = await createFood(db, { name: 'A', brand: null, base: 'g', kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: null, servings: [], barcode: '036000291452' });
    const f = (await getFood(db, id))!;
    await updateFood(db, id, { ...f, barcode: undefined });
    expect((await getFood(db, id))!.barcode_norm).toBe('36000291452');
    await updateFood(db, id, { ...f, barcode: null });
    expect((await getFood(db, id))!.barcode_norm).toBeNull();
  });
});
