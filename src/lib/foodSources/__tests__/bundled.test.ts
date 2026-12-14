/* The bundled USDA database: text helpers, the bulk-JSON converter, and search over a small fixture bundle. */
import { getFood } from '@/db/foods';
import { migrateDb } from '@/db/schema';
import { createTestDb } from '@/test/nodeDb';

import { writeBundle } from '../bundleBuild';
import { normaliseForSearch, rankBundleRows, shortName } from '../bundleText';
import { searchBundled } from '../bundled';
import { saveOnlineFood } from '../index';
import { mergeOnline } from '../merge';
import { onlineKey } from '../types';
import { usdaToFood, type UsdaFood } from '../usda';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const bulk = require('../__fixtures__/usda-bulk.json') as Record<'srBananas' | 'foundationApple' | 'noKcalSalt', UsdaFood>;
const names = require('../__fixtures__/usda-names.json') as string[];

describe('normaliseForSearch', () => {
  it('lowercases, drops punctuation and collapses spaces', () => {
    expect(normaliseForSearch('Chicken, broilers (or fryers) — Breast!')).toBe('chicken broilers or fryers breast');
    expect(normaliseForSearch('  Beef,  top-sirloin ')).toBe('beef top sirloin');
    expect(normaliseForSearch('')).toBe('');
  });
});

describe('shortName', () => {
  it.each([
    ['Chicken, broilers or fryers, breast, meat only, cooked, roasted', 'Chicken breast, roasted'],
    ['Onions, raw', 'Onions, raw'],
    ['Hummus, commercial', 'Hummus, commercial'],
    ['Squash, Indian, raw (Navajo)', 'Squash, Indian, raw'],
    ['Beef, round, knuckle, tip side, steak, separable lean and fat , trimmed to 0" fat, select, raw', 'Beef round, knuckle, tip side, raw'],
    ['Beans, yellow, mature seeds, cooked, boiled, without salt', 'Beans, yellow, boiled'],
    ['Pulled pork in barbecue sauce', 'Pulled pork in barbecue sauce'],
  ])('%s → %s', (raw, short) => {
    expect(shortName(raw)).toBe(short);
  });

  it('never returns an empty or longer name, on 30 real USDA descriptions', () => {
    expect(names).toHaveLength(30);
    for (const n of names) {
      const s = shortName(n);
      expect(s.length).toBeGreaterThan(0);
      expect(s.length).toBeLessThanOrEqual(n.length);
      expect(s).not.toMatch(/trimmed to|all grades|separable lean/);
    }
  });
});

describe('rankBundleRows', () => {
  const row = (name: string) => ({ name, short_name: name, search: normaliseForSearch(name) });
  it('puts whole words over prefixes, mid-word hits last, then shorter names', () => {
    const rows = [row('Chickpeas, raw'), row('Peanut butter'), row('Peas, green, raw, boiled'), row('Peas, raw')];
    expect(rankBundleRows(rows, 'pea').map((r) => r.name)).toEqual(['Peas, raw', 'Peas, green, raw, boiled', 'Peanut butter', 'Chickpeas, raw']);
  });
  it('prefers a name that starts with the first word', () => {
    const rows = [row('Bananas, dehydrated, or banana powder'), row('Chips, banana'), row('Bananas, raw')];
    expect(rankBundleRows(rows, 'banana').map((r) => r.name)[0]).toBe('Bananas, raw');
  });
});

describe('bulk JSON → usdaToFood', () => {
  it('SR Legacy: per 100 g with household portions', () => {
    const f = usdaToFood(bulk.srBananas)!;
    expect(f).toMatchObject({ source: 'usda', source_id: '173944', name: 'Bananas, raw', base: 'g', kcal: 89, protein: 1.09, carbs: 22.8, fat: 0.33, fiber: 2.6 });
    expect(f.servings.length).toBeGreaterThan(0);
    expect(f.servings.every((s) => s.amount > 0)).toBe(true);
    expect(f.needsDetails).toBe(false);
  });
  it('Foundation with only Atwater energy (2047/2048) still gets calories', () => {
    const f = usdaToFood(bulk.foundationApple)!;
    expect(f.kcal).toBeGreaterThan(30);
    expect(f.kcal).toBeLessThan(90);
  });
  it('drops a food with no calories at all', () => {
    expect(usdaToFood(bulk.noKcalSalt)).toBeNull();
  });
});

describe('fixture bundle', () => {
  const { DatabaseSync } = require('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const foods: UsdaFood[] = [
    bulk.srBananas,
    bulk.foundationApple,
    bulk.noKcalSalt,
    ...['Chicken, broilers or fryers, breast, meat only, cooked, roasted', 'Chicken, breast, boneless, skinless, raw', 'Peanut butter, smooth', 'Peas, green, raw', 'Pears, raw'].map(
      (description, i): UsdaFood => ({
        fdcId: 900 + i,
        description,
        dataType: 'SR Legacy',
        foodNutrients: [
          { nutrient: { id: 1008 }, amount: 100 + i },
          { nutrient: { id: 1003 }, amount: 5 },
          { nutrient: { id: 1005 }, amount: 10 },
          { nutrient: { id: 1004 }, amount: 2 },
        ],
      }),
    ),
    // 30 more bananas so the limit has something to cut
    ...Array.from({ length: 30 }, (_, i): UsdaFood => ({
      fdcId: 5000 + i,
      description: `Banana bread, variety ${i}`,
      dataType: 'SR Legacy',
      foodNutrients: [{ nutrient: { id: 1008 }, amount: 300 }],
    })),
  ];
  const result = writeBundle(raw, foods, { release: '2026-10' });
  // The same shape expo-sqlite's database has, for the one method the search uses.
  const db = {
    getAllAsync: async (sql: string, ...p: unknown[]) => raw.prepare(sql).all(...((Array.isArray(p[0]) ? p[0] : p) as string[])).map((r: object) => ({ ...r })),
  } as unknown as Parameters<typeof searchBundled>[0];

  it('writes foods with calories and counts the rest as dropped', () => {
    expect(result).toEqual({ written: foods.length - 1, dropped: 1 });
    expect(raw.prepare(`SELECT value FROM meta WHERE key = 'release'`).get()).toEqual({ value: '2026-10' });
  });

  it('finds a partial multi-word query, ignoring case and punctuation', async () => {
    const hits = await searchBundled(db, 'CHICK bre');
    expect(hits.map((h) => h.source_id).sort()).toEqual(['900', '901']);
    expect(hits[0]).toMatchObject({ source: 'usda', base: 'g', brand: null, needsDetails: false });
    expect(hits.find((h) => h.source_id === '900')!.shortName).toBe('Chicken breast, roasted');
    expect((await searchBundled(db, 'chicken, breast!')).length).toBe(2);
  });

  it('ranks the whole word first and respects the limit', async () => {
    expect((await searchBundled(db, 'peas')).map((h) => h.name)).toEqual(['Peas, green, raw']);
    expect(await searchBundled(db, 'banana', 5)).toHaveLength(5);
    expect((await searchBundled(db, 'banana'))[0].name).toBe('Bananas, raw');
  });

  it('needs two characters and matches nothing for gibberish', async () => {
    expect(await searchBundled(db, 'b')).toEqual([]);
    expect(await searchBundled(db, '  ')).toEqual([]);
    expect(await searchBundled(db, 'zzzqq')).toEqual([]);
  });

  it('saving a result makes one usda:<fdcId> food, reused by a second save and by a live-cached copy', async () => {
    const mine = createTestDb();
    await migrateDb(mine);
    const hit = (await searchBundled(db, 'bananas raw'))[0];
    const id = await saveOnlineFood(mine, hit);
    expect(await saveOnlineFood(mine, hit)).toBe(id);
    const saved = await getFood(mine, id);
    expect(saved).toMatchObject({ source: 'usda', source_id: '173944', name: 'Bananas, raw', base: 'g' });
    // The same food arriving from a live search (as 6a cached it) is the same row.
    const live = usdaToFood(bulk.srBananas)!;
    expect(await saveOnlineFood(mine, live)).toBe(id);
    expect((await mine.getAllAsync(`SELECT id FROM foods WHERE source = 'usda'`)).length).toBe(1);
  });

  it('online results skip what the generic section already lists', async () => {
    const generic = await searchBundled(db, 'bananas raw');
    const liveCopy = usdaToFood(bulk.srBananas)!;
    const other = { ...liveCopy, source_id: '777', name: 'Bananas, SuperBrand' };
    const seen = new Set(generic.map(onlineKey));
    expect(mergeOnline([[liveCopy, other]], 'banana', seen).map((f) => f.source_id)).toEqual(['777']);
  });
});

describe('live USDA search types (D4)', () => {
  const { usdaSource, setGenericOffline } = require('../usda') as typeof import('../usda');
  const OLD_KEY = process.env.EXPO_PUBLIC_USDA_API_KEY;
  let urls: string[];
  beforeEach(() => {
    process.env.EXPO_PUBLIC_USDA_API_KEY = 'test';
    urls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (u: unknown) => {
      urls.push(String(u));
      return new Response(JSON.stringify({ foods: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    setGenericOffline(async () => false);
    if (OLD_KEY === undefined) delete process.env.EXPO_PUBLIC_USDA_API_KEY;
    else process.env.EXPO_PUBLIC_USDA_API_KEY = OLD_KEY;
  });

  it('asks for Branded only while the bundle answers generic foods', async () => {
    setGenericOffline(async () => true);
    await usdaSource.search('yogurt');
    expect(decodeURIComponent(urls[0])).toContain('dataType=Branded&');
  });

  it('asks for all three types when the bundle could not open', async () => {
    setGenericOffline(async () => false);
    await usdaSource.search('yogurt');
    expect(decodeURIComponent(urls[0])).toContain('dataType=Branded,Foundation,SR Legacy');
  });
});
