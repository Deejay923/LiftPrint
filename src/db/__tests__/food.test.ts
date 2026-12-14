/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import {
  addFoodEntry, addQuickEntry, clearMeal, copyMeal, dayEntries, dayTotals, deleteEntry, getEntry,
  recentDaysWithMeal, updateEntry, updateQuickEntry,
} from '../diary';
import {
  createFood, deleteFood, entriesUsingFood, getFood, listMyFoods, listRecentFoods, reapplyFoodToEntries,
  searchLocalFoods, updateFood, upsertOnlineFood, type FoodInput,
} from '../foods';
import { migrateDb } from '../schema';
import {
  addSavedMealToDiary, deleteSavedMeal, listSavedMeals, loadSavedMeal, saveMealFromDiary, updateSavedMeal,
} from '../savedMeals';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

const OATS: FoodInput = {
  name: 'Oats', brand: 'Acme', base: 'g', kcal: 380, protein: 13, carbs: 67, fat: 7, fiber: 10,
  servings: [{ id: 'l0', label: '1 cup', amount: 40 }],
};
const SLICE: FoodInput = {
  name: 'Toast', brand: null, base: 'serving', kcal: 90, protein: 3, carbs: 17, fat: 1, fiber: null,
  servings: [{ id: 'l0', label: '1 slice', amount: 1 }],
};

async function food(db: Awaited<ReturnType<typeof freshDb>>, input: FoodInput) {
  return (await getFood(db, await createFood(db, input)))!;
}

describe('foods', () => {
  it('creates, edits, searches and lists', async () => {
    const db = await freshDb();
    const f = await food(db, OATS);
    expect(f.source).toBe('custom');
    expect(f.servings).toEqual([{ id: 'l0', label: '1 cup', amount: 40 }]);
    await updateFood(db, f.id, { ...OATS, name: 'Rolled oats' });
    expect((await getFood(db, f.id))!.name).toBe('Rolled oats');
    expect((await listMyFoods(db)).map((x) => x.name)).toEqual(['Rolled oats']);
    expect((await searchLocalFoods(db, 'acme rolled')).length).toBe(1);
    expect(await searchLocalFoods(db, 'banana')).toEqual([]);
    expect(await listRecentFoods(db)).toEqual([]);
  });

  it('delete keeps entries and their numbers', async () => {
    const db = await freshDb();
    const f = await food(db, OATS);
    const id = await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food: f, quantity: 50, unit: 'g' });
    await deleteFood(db, f.id);
    const e = (await getEntry(db, id))!;
    expect(e.food_id).toBeNull();
    expect(e.kcal).toBeCloseTo(190);
    await updateEntry(db, id, { quantity: 100 });
    expect((await getEntry(db, id))!.kcal).toBeCloseTo(380);
    await expect(updateEntry(db, id, { unit: 'oz' })).rejects.toThrow(/deleted/);
  });

  it('re-applies an edit to entries, skipping removed servings', async () => {
    const db = await freshDb();
    const f = await food(db, { ...OATS, servings: [{ id: 'l0', label: '1 cup', amount: 40 }, { id: 'l1', label: '1 scoop', amount: 30 }] });
    await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food: f, quantity: 50, unit: 'g' });
    await addFoodEntry(db, { date: '2026-02-02', meal: 'breakfast', food: f, quantity: 1, unit: 's:l1' });
    expect(await entriesUsingFood(db, f.id)).toEqual({ count: 2, from: '2026-02-01', to: '2026-02-02' });
    await updateFood(db, f.id, { ...OATS, kcal: 400 });
    expect(await reapplyFoodToEntries(db, f.id)).toEqual({ updated: 1, skipped: 1 });
    const day1 = (await dayEntries(db, '2026-02-01')).breakfast[0];
    expect(day1.kcal).toBeCloseTo(200);
    const day2 = (await dayEntries(db, '2026-02-02')).breakfast[0];
    expect(day2.kcal).toBeCloseTo(0.3 * 380 * 1); // kept: 30 g at the old 380 kcal/100 g
  });
});

describe('diary', () => {
  it('adds in order, groups by meal, touches the food', async () => {
    const db = await freshDb();
    const f = await food(db, OATS);
    await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food: f, quantity: 1.5, unit: 's:l0' });
    await addQuickEntry(db, { date: '2026-02-01', meal: 'breakfast', name: '', kcal: 300, protein: 10, carbs: 30, fat: 5 });
    await addQuickEntry(db, { date: '2026-02-01', meal: 'snacks', name: 'Bar', kcal: 200, protein: 5, carbs: 20, fat: 8 });
    const day = await dayEntries(db, '2026-02-01');
    expect(day.breakfast.map((e) => e.name)).toEqual(['Oats', 'Quick add']);
    expect(day.breakfast.map((e) => e.position)).toEqual([0, 1]);
    expect(day.breakfast[0]).toMatchObject({ quantity: 1.5, unit: 's:l0', unit_label: '1 cup', amount: 60 });
    expect(day.lunch).toEqual([]);
    const t = await dayTotals(db, '2026-02-01');
    expect(t.kcal).toBeCloseTo(0.6 * 380 + 500);
    const recent = await listRecentFoods(db);
    expect(recent[0]).toMatchObject({ last_quantity: 1.5, last_unit: 's:l0' });
  });

  it('edits the amount and moves between meals, appending at the end', async () => {
    const db = await freshDb();
    const f = await food(db, OATS);
    const a = await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food: f, quantity: 50, unit: 'g' });
    await addQuickEntry(db, { date: '2026-02-01', meal: 'lunch', name: 'X', kcal: 100, protein: 0, carbs: 0, fat: 0 });
    await updateEntry(db, a, { quantity: 100, meal: 'lunch' });
    const day = await dayEntries(db, '2026-02-01');
    expect(day.breakfast).toEqual([]);
    expect(day.lunch.map((e) => e.name)).toEqual(['X', 'Oats']);
    expect(day.lunch[1].kcal).toBeCloseTo(380);
    await updateEntry(db, a, { unit: 'oz' });
    const e = (await getEntry(db, a))!;
    expect(e.unit).toBe('oz');
    expect(e.amount).toBeCloseTo(28.349523125 * 100);
  });

  it('keeps the logged numbers when the amount changes after a "future only" food edit', async () => {
    const db = await freshDb();
    const f = await food(db, OATS);
    const a = await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food: f, quantity: 50, unit: 'g' });
    await updateFood(db, f.id, { ...OATS, kcal: 1000 });
    await updateEntry(db, a, { quantity: 100 });
    expect((await getEntry(db, a))!.kcal).toBeCloseTo(380);
  });

  it('edits a quick add and moves it to the end of another meal', async () => {
    const db = await freshDb();
    const f = await food(db, OATS);
    await addFoodEntry(db, { date: '2026-02-01', meal: 'dinner', food: f, quantity: 50, unit: 'g' });
    const q = await addQuickEntry(db, { date: '2026-02-01', meal: 'snacks', name: 'Cake', kcal: 300, protein: 4, carbs: 40, fat: 14 });
    await updateQuickEntry(db, q, { name: '  ', kcal: 350, protein: 5, carbs: 45, fat: 15, meal: 'dinner' });
    const day = await dayEntries(db, '2026-02-01');
    expect(day.snacks).toEqual([]);
    expect(day.dinner.map((e) => e.name)).toEqual(['Oats', 'Quick add']);
    expect(day.dinner[1]).toMatchObject({ kcal: 350, position: 1, unit: null, quantity: 1 });
    await expect(updateEntry(db, q, { quantity: 2 })).rejects.toThrow(/quick add/);
  });

  it('copies a meal as new rows, and clears and deletes', async () => {
    const db = await freshDb();
    const f = await food(db, SLICE);
    await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food: f, quantity: 2, unit: 's:l0' });
    await addQuickEntry(db, { date: '2026-02-01', meal: 'breakfast', name: 'Jam', kcal: 50, protein: 0, carbs: 12, fat: 0 });
    expect(await copyMeal(db, '2026-02-01', 'breakfast', '2026-02-02', 'breakfast')).toBe(2);
    expect(await copyMeal(db, '2026-02-01', 'lunch', '2026-02-02', 'lunch')).toBe(0);
    const day2 = await dayEntries(db, '2026-02-02');
    expect(day2.breakfast.map((e) => e.name)).toEqual(['Toast', 'Jam']);
    expect(day2.breakfast[0]).toMatchObject({ quantity: 2, kcal: 180, amount: null });
    expect(await recentDaysWithMeal(db, 'breakfast', '2026-02-03')).toEqual([
      { date: '2026-02-02', count: 2, kcal: 230 },
      { date: '2026-02-01', count: 2, kcal: 230 },
    ]);
    expect(await recentDaysWithMeal(db, 'breakfast', '2026-02-02')).toHaveLength(1);
    await deleteEntry(db, day2.breakfast[1].id);
    expect((await dayEntries(db, '2026-02-02')).breakfast).toHaveLength(1);
    await clearMeal(db, '2026-02-02', 'breakfast');
    expect((await dayEntries(db, '2026-02-02')).breakfast).toEqual([]);
    expect((await dayEntries(db, '2026-02-01')).breakfast).toHaveLength(2);
  });
});

describe('saved meals', () => {
  it('saves from the diary, edits, adds back, and survives a deleted food', async () => {
    const db = await freshDb();
    const f = await food(db, OATS);
    await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food: f, quantity: 50, unit: 'g' });
    await addQuickEntry(db, { date: '2026-02-01', meal: 'breakfast', name: 'Jam', kcal: 50, protein: 0, carbs: 12, fat: 0 });
    const id = await saveMealFromDiary(db, ' Usual ', '2026-02-01', 'breakfast');
    expect(await listSavedMeals(db)).toEqual([{ id, name: 'Usual', count: 2, kcal: 240 }]);

    await deleteFood(db, f.id);
    expect(await addSavedMealToDiary(db, id, '2026-02-05', 'dinner')).toBe(2);
    expect((await dayEntries(db, '2026-02-05')).dinner.map((e) => e.name)).toEqual(['Oats', 'Jam']);

    const draft = (await loadSavedMeal(db, id))!;
    await updateSavedMeal(db, { ...draft, name: 'Weekday', items: draft.items.slice(0, 1) });
    expect(await listSavedMeals(db)).toEqual([{ id, name: 'Weekday', count: 1, kcal: 190 }]);

    await deleteSavedMeal(db, id);
    expect(await listSavedMeals(db)).toEqual([]);
    expect((await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM saved_meal_items`))!.n).toBe(0);
    expect((await dayEntries(db, '2026-02-05')).dinner).toHaveLength(2);
  });

  it('adding a saved meal marks the foods as recent', async () => {
    const db = await freshDb();
    const f = await food(db, OATS);
    await addFoodEntry(db, { date: '2026-02-01', meal: 'breakfast', food: f, quantity: 50, unit: 'g' });
    const id = await saveMealFromDiary(db, 'M', '2026-02-01', 'breakfast');
    await db.runAsync(`UPDATE foods SET last_used_at = NULL, last_quantity = NULL, last_unit = NULL`);
    await addSavedMealToDiary(db, id, '2026-02-02', 'lunch');
    expect((await listRecentFoods(db))[0]).toMatchObject({ last_quantity: 50, last_unit: 'g' });
  });
});

describe('diary rows of restaurant foods', () => {
  it('carry the chain, and other foods do not', async () => {
    const db = await freshDb();
    const id = await upsertOnlineFood(db, {
      source: 'restaurant', source_id: 'mcdonalds/ms-1', barcode: null, name: 'Big Mac', brand: "McDonald's", base: 'serving',
      kcal: 540, protein: 25, carbs: 45, fat: 28, fiber: null, servings: [{ id: 'l0', label: '1 serving', amount: 1 }], suspect: false,
    });
    const big = (await getFood(db, id))!;
    await addFoodEntry(db, { date: '2026-02-03', meal: 'lunch', food: big, quantity: 1, unit: 's:l0' });
    await addFoodEntry(db, { date: '2026-02-03', meal: 'lunch', food: await food(db, OATS), quantity: 50, unit: 'g' });
    const day = await dayEntries(db, '2026-02-03');
    expect(day.lunch.map((e) => [e.name, e.chain ?? null])).toEqual([['Big Mac', "McDonald's"], ['Oats', null]]);
  });
});
