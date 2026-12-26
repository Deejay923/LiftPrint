/* Offline restaurant search: chain matching, ranking, conversion to foods, and the saved-food helpers. */
import { getFood, listRecentChains, upsertOnlineFood } from '@/db/foods';
import { migrateDb } from '@/db/schema';
import { aliasForms, writeRestaurants, type ChainSummary } from '@/lib/restaurants/build';
import type { Category, RestaurantRow } from '@/lib/restaurants/types';
import { createTestDb } from '@/test/nodeDb';

import { unitOptions } from '../../nutrition';
import { captionFor, chainMenu, chainOfSourceId, matchChain, monthYear, rankRestaurantRows, restaurantSuspect, searchRestaurants } from '../restaurants';
import { onlineKey } from '../types';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const { DatabaseSync } = require('node:sqlite');

const chain = (slug: string, name: string, aliases: string[], origin: 'official' | 'menustat' = 'menustat', retrieved = '2018'): ChainSummary => ({
  slug, name, aliases: [...new Set([name, ...aliases].flatMap(aliasForms))], origin, retrieved, items: 0,
});
const CHAINS = [
  chain('mcdonalds', "McDonald's", ['mcd', 'mcds']),
  chain('chick-fil-a', 'Chick-fil-A', ['cfa', 'chickfila'], 'official', '2026-12-14'),
  chain('starbucks', 'Starbucks', ['sbux']),
  chain('chipotle', 'Chipotle', []),
  chain('taco-bell', 'Taco Bell', ['tb']),
  chain('firehouse-subs', 'Firehouse Subs', ['firehouse']),
  chain('subway', 'Subway', ['subs']),
];
let n = 0;
const row = (chainSlug: string, name: string, category: Category, kcal = 300, extra: Partial<RestaurantRow> = {}): RestaurantRow => ({
  chain: chainSlug, id: `i${n++}`, name, category, serving: '', amount: null, unit: null, kcal, protein: 10, carbs: 30, fat: 10, fiber: null,
  origin: chainSlug === 'chick-fil-a' ? 'official' : 'menustat', ...extra,
});
const ROWS: RestaurantRow[] = [
  row('mcdonalds', 'Big Mac', 'burgers', 540, { serving: '1 burger', amount: 215, unit: 'g', protein: 25, carbs: 46, fat: 28 }),
  row('mcdonalds', 'Big Mac Sauce', 'sauces', 90),
  row('mcdonalds', 'Mac Snack Wrap', 'chicken', 330),
  row('mcdonalds', 'Chicken McNuggets, 10 pc', 'chicken', 440),
  row('mcdonalds', 'Big Breakfast', 'breakfast', 740),
  row('mcdonalds', 'Vanilla Shake', 'drinks', 530),
  row('mcdonalds', 'Fries, Medium', 'sides', 340),
  row('chick-fil-a', 'Chick-fil-A Nuggets, 8 ct', 'chicken', 260),
  row('chick-fil-a', 'Chick-fil-A Chicken Sandwich', 'sandwiches', 440),
  row('chick-fil-a', 'Chick-fil-A Sauce', 'sauces', 140),
  row('chick-fil-a', 'Nuggets Meal Fries', 'sides', 300),
  row('starbucks', 'Iced Caffè Latte, Grande', 'drinks', 130, { serving: 'Grande', amount: 473.2, unit: 'ml' }),
  row('starbucks', 'Caffè Latte, Tall', 'drinks', 150),
  row('starbucks', 'Caramel Frappuccino, Grande', 'drinks', 380),
  row('starbucks', 'Butter Croissant', 'breakfast', 260),
  row('chipotle', 'Chicken', 'components', 180),
  row('chipotle', 'Chicken Burrito', 'tacos-burritos', 1000),
  row('chipotle', 'Chipotle Honey Vinaigrette', 'sauces', 220),
  row('taco-bell', 'Crunchwrap Supreme', 'tacos-burritos', 530),
  row('taco-bell', 'Taco Bell Taco Salad', 'salads', 780),
  row('taco-bell', 'Soft Taco', 'tacos-burritos', 180),
  row('firehouse-subs', 'Hook & Ladder Sub', 'sandwiches', 700),
  row('subway', 'Turkey Sub', 'sandwiches', 280),
];

function bundle() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)');
  writeRestaurants(raw, { rows: ROWS, chains: CHAINS });
  return {
    getAllAsync: async (sql: string, ...p: unknown[]) => raw.prepare(sql).all(...((Array.isArray(p[0]) ? p[0] : p) as string[])).map((r: object) => ({ ...r })),
  } as unknown as Parameters<typeof searchRestaurants>[0];
}
const names = async (db: ReturnType<typeof bundle>, q: string) => (await searchRestaurants(db, q)).foods.map((f) => f.name);

describe('matchChain', () => {
  const chains = CHAINS.map((c) => ({ ...c, items: 1 }));
  it('finds a chain by name or alias and returns the other words', () => {
    expect(matchChain(chains, ['mcd', 'big', 'mac'])).toMatchObject({ chain: { slug: 'mcdonalds' }, rest: ['big', 'mac'] });
    expect(matchChain(chains, ['nuggets', 'cfa'])).toMatchObject({ chain: { slug: 'chick-fil-a' }, rest: ['nuggets'] });
    expect(matchChain(chains, ['mcdonalds'])).toMatchObject({ chain: { slug: 'mcdonalds' }, rest: [] });
    expect(matchChain(chains, ['chick', 'fil', 'a', 'sauce'])).toMatchObject({ chain: { slug: 'chick-fil-a' }, rest: ['sauce'] });
  });
  it('prefers the longest alias and needs whole words', () => {
    expect(matchChain(chains, ['firehouse', 'subs'])?.chain.slug).toBe('firehouse-subs');
    expect(matchChain(chains, ['mcdon'])).toBeNull();
    expect(matchChain(chains, ['big', 'mac'])).toBeNull();
  });
});

describe('searchRestaurants', () => {
  const db = bundle();
  it('"mcd big mac": the Big Mac first, the sauce after it', async () => {
    const r = await searchRestaurants(db, 'mcd big mac');
    expect(r.chain?.slug).toBe('mcdonalds');
    expect(r.foods.map((f) => f.name).slice(0, 2)).toEqual(['Big Mac', 'Big Mac Sauce']);
  });
  it('"big mac" without a chain still finds it', async () => {
    const r = await searchRestaurants(db, 'big mac');
    expect(r.chain).toBeNull();
    expect((await names(db, 'big mac'))[0]).toBe('Big Mac');
  });
  it('"cfa nuggets": that chain only, nuggets before a side that mentions them', async () => {
    const found = await names(db, 'cfa nuggets');
    expect(found[0]).toBe('Chick-fil-A Nuggets, 8 ct');
    expect(found).not.toContain('Chicken McNuggets, 10 pc');
  });
  it('a chain name alone lists that chain, entrées first and sauces last', async () => {
    const found = await names(db, 'cfa');
    expect(found.slice(0, 2).sort()).toEqual(['Chick-fil-A Chicken Sandwich', 'Chick-fil-A Nuggets, 8 ct']);
    expect(found[found.length - 1]).toBe('Chick-fil-A Sauce');
  });
  it('"starbucks latte": lattes only, and the croissant is not a drink match', async () => {
    const found = await names(db, 'starbucks latte');
    expect(found).toEqual(['Caffè Latte, Tall', 'Iced Caffè Latte, Grande']);
  });
  it('"chipotle chicken": the Chicken component first (an exact name), then the burrito, not the vinaigrette', async () => {
    const found = await names(db, 'chipotle chicken');
    expect(found).toEqual(['Chicken', 'Chicken Burrito']);
  });
  it('a sauce is only ranked first when the query asks for one', async () => {
    expect((await names(db, 'mcd mac'))[0]).toBe('Big Mac');
    expect((await names(db, 'mcd mac sauce'))[0]).toBe('Big Mac Sauce');
    expect((await names(db, 'chick fil a sauce'))[0]).toBe('Chick-fil-A Sauce');
  });
  it('the chain name in a query does not match every item ("taco bell taco")', async () => {
    const found = await names(db, 'taco bell taco');
    expect(found).toEqual(['Soft Taco', 'Taco Bell Taco Salad']);
  });
  it('a query that names a chain but no item there finds nothing, not other chains\' items', async () => {
    const r = await searchRestaurants(db, 'cfa turkey');
    expect(r.chain?.slug).toBe('chick-fil-a');
    expect(r.foods).toEqual([]);
  });
  it('matches a chain by a partial name too (typing as you go)', async () => {
    expect((await names(db, 'starb latte')).length).toBeGreaterThan(0);
  });
  it('is empty under 2 characters and for nonsense', async () => {
    expect((await searchRestaurants(db, 'a')).foods).toEqual([]);
    expect((await searchRestaurants(db, 'zzzz')).foods).toEqual([]);
  });
  it('limits the list', async () => {
    expect((await searchRestaurants(db, 'mcd', 3)).foods).toHaveLength(3);
  });
});

describe('restaurant foods', () => {
  const db = bundle();
  it('a weighed item is per 100 g/ml with its serving; the numbers scale back to the published ones', async () => {
    const bigMac = (await searchRestaurants(db, 'mcd big mac')).foods[0];
    expect(bigMac).toMatchObject({ source: 'restaurant', brand: "McDonald's", base: 'g', barcode: null, suspect: false, chainSlug: 'mcdonalds', category: 'burgers' });
    expect(bigMac.kcal).toBeCloseTo((540 / 215) * 100, 6);
    expect(bigMac.servings).toEqual([{ id: 'l0', label: '1 burger (215 g)', amount: 215 }]);
    const latte = (await searchRestaurants(db, 'iced latte')).foods[0];
    expect(latte).toMatchObject({ base: 'ml' });
    expect(latte.servings[0]).toMatchObject({ label: 'Grande (473.2 ml)', amount: 473.2 });
  });
  it('an item without a weight is per serving', async () => {
    const wrap = (await searchRestaurants(db, 'crunchwrap')).foods[0];
    expect(wrap).toMatchObject({ base: 'serving', kcal: 530, servings: [{ id: 'l0', label: '1 serving', amount: 1 }] });
    expect(unitOptions(wrap).map((o) => o.label)).toEqual(['1 serving']);
  });
  it('source_id is <chain>/<item>, and the caption says where the data is from and how old', async () => {
    const f = (await searchRestaurants(db, 'cfa nuggets')).foods[0];
    expect(f.source_id).toMatch(/^chick-fil-a\/i\d+$/);
    expect(onlineKey(f)).toBe(`restaurant:${f.source_id}`);
    expect(f.caption).toBe('Chick-fil-A · official menu, Dec 2026');
    expect((await searchRestaurants(db, 'crunchwrap')).foods[0].caption).toBe('Taco Bell · 2018 menu');
  });
  it('captions and months', () => {
    expect(monthYear('2026-12-14')).toBe('Dec 2026');
    expect(captionFor({ name: 'Sonic', origin: 'menustat', retrieved: '2018' })).toBe('Sonic · 2018 menu');
  });
  it('chainOfSourceId reads the chain from a saved source_id', () => {
    expect(chainOfSourceId('taco-bell/crunchwrap-supreme')).toBe('taco-bell');
    expect(chainOfSourceId('12345')).toBeNull();
    expect(chainOfSourceId(null)).toBeNull();
  });
});

describe('chainMenu', () => {
  const db = bundle();
  it('lists a chain by category order, then name', async () => {
    const m = await chainMenu(db, 'mcdonalds');
    expect(m?.chain.name).toBe("McDonald's");
    expect(m?.foods.map((f) => f.name)).toEqual(['Big Mac', 'Chicken McNuggets, 10 pc', 'Mac Snack Wrap', 'Big Breakfast', 'Fries, Medium', 'Vanilla Shake', 'Big Mac Sauce']);
  });
  it('is null for a chain that is not in the bundle', async () => {
    expect(await chainMenu(db, 'nowhere')).toBeNull();
  });
});

describe('rankRestaurantRows', () => {
  it('is stable for equal rows and puts a named category first', () => {
    const rows = [{ name: 'Ranch Sauce', category: 'sauces' }, { name: 'Ranch Burger', category: 'burgers' }];
    expect(rankRestaurantRows(rows, ['ranch'], new Set()).map((r) => r.name)).toEqual(['Ranch Burger', 'Ranch Sauce']);
    expect(rankRestaurantRows(rows, ['ranch'], new Set<Category>(['sauces'])).map((r) => r.name)).toEqual(['Ranch Sauce', 'Ranch Burger']);
  });
});

describe('saved restaurant foods', () => {
  it('saving makes a normal food row; recent chains come from what you logged', async () => {
    const bundleDb = bundle();
    const db = await createTestDb();
    await migrateDb(db);
    const wrap = (await searchRestaurants(bundleDb, 'crunchwrap')).foods[0];
    const burger = (await searchRestaurants(bundleDb, 'big mac')).foods[0];
    const id1 = await upsertOnlineFood(db, wrap);
    const id2 = await upsertOnlineFood(db, burger);
    expect(await upsertOnlineFood(db, wrap)).toBe(id1); // never duplicated
    expect(await getFood(db, id1)).toMatchObject({ source: 'restaurant', brand: 'Taco Bell', base: 'serving', name: 'Crunchwrap Supreme' });
    expect(await listRecentChains(db)).toEqual([]); // saved but never used
    await db.runAsync(`UPDATE foods SET last_used_at = '2026-12-01T10:00:00Z' WHERE id = ?`, id1);
    await db.runAsync(`UPDATE foods SET last_used_at = '2026-12-02T10:00:00Z' WHERE id = ?`, id2);
    expect(await listRecentChains(db)).toEqual([{ slug: 'mcdonalds', name: "McDonald's" }, { slug: 'taco-bell', name: 'Taco Bell' }]);
  });
});

describe('restaurantSuspect', () => {
  const row = (kcal: number, protein: number, carbs: number, fat: number, category = 'sandwiches') => ({ kcal, protein, carbs, fat, category });
  it('flags MenuStat typos in either direction', () => {
    expect(restaurantSuspect(row(900, 45, 89, 368), 'menustat')).toBe(true); // fat typo
    expect(restaurantSuspect(row(119, 13, 29, 8), 'menustat')).toBe(true); // calories typo
    expect(restaurantSuspect(row(100, 0, 226, 0, 'drinks'), 'menustat')).toBe(true); // more carbs than calories
  });
  it('leaves alcohol, consistent rows and official menus alone', () => {
    expect(restaurantSuspect(row(310, 0, 41, 0, 'drinks'), 'menustat')).toBe(false); // margarita
    expect(restaurantSuspect(row(550, 25, 45, 30), 'menustat')).toBe(false);
    expect(restaurantSuspect(row(900, 45, 89, 368), 'official')).toBe(false);
  });
});

describe('bundled restaurant search', () => {
  const { join } = require('node:path') as { join: (...p: string[]) => string };
  const { BUNDLE_FILE } = require('../bundleAsset') as { BUNDLE_FILE: string };
  const raw = new DatabaseSync(join(process.cwd(), 'assets', BUNDLE_FILE), { readOnly: true });
  const db = {
    getAllAsync: async (sql: string, ...p: unknown[]) =>
      raw.prepare(sql).all(...((Array.isArray(p[0]) ? p[0] : p) as string[])).map((r: object) => ({ ...r })),
  } as unknown as Parameters<typeof searchRestaurants>[0];

  afterAll(() => raw.close());

  it('"wendys baconator" returns Baconator first', async () => {
    const r = await searchRestaurants(db, 'wendys baconator');
    expect(r.chain?.slug).toBe('wendys');
    expect(r.foods[0]?.name).toBe('Baconator');
  });

  it('"popeyes chicken sandwich" returns a Chicken Sandwich first', async () => {
    const r = await searchRestaurants(db, 'popeyes chicken sandwich');
    expect(r.chain?.slug).toBe('popeyes');
    expect(r.foods[0]?.name).toMatch(/^Chicken Sandwich/i);
  });

  it('"dutch" does not match dutch-bros', async () => {
    const r = await searchRestaurants(db, 'dutch');
    expect(r.chain).toBeNull();
  });

  it('"arbys sweet tea" returns Brewed Sweet Tea, Large', async () => {
    const r = await searchRestaurants(db, 'arbys sweet tea');
    expect(r.chain?.slug).toBe('arbys');
    expect(r.foods.some((f) => f.name === 'Brewed Sweet Tea, Large')).toBe(true);
  });

  it('"culvers butterburger" returns a ButterBurger first', async () => {
    const r = await searchRestaurants(db, 'culvers butterburger');
    expect(r.chain?.slug).toBe('culvers');
    expect(r.foods[0]?.name).toMatch(/^ButterBurger/i);
  });

  it('"in n out double double" returns Double-Double with Onion first', async () => {
    const r = await searchRestaurants(db, 'in n out double double');
    expect(r.chain?.slug).toBe('in-n-out');
    expect(r.foods[0]?.name).toMatch(/^Double-Double/i);
  });

  it('"olive garden chicken alfredo" returns Chicken Alfredo in top 3', async () => {
    const r = await searchRestaurants(db, 'olive garden chicken alfredo');
    expect(r.chain?.slug).toBe('olive-garden');
    expect(r.foods.slice(0, 3).some((f) => /^Chicken Alfredo \(/i.test(f.name) && !/, Add /i.test(f.name))).toBe(true);
  });

  it('"firehouse subs hook ladder" returns Hook & Ladder first', async () => {
    const r = await searchRestaurants(db, 'firehouse subs hook ladder');
    expect(r.chain?.slug).toBe('firehouse-subs');
    expect(r.foods[0]?.name).toMatch(/^Hook & Ladder/i);
  });

  it('has no garbled regex capture tokens in official restaurant names', () => {
    const bad = raw
      .prepare(
        "SELECT f.name FROM restaurant_foods f JOIN restaurant_chains c ON c.slug = f.chain WHERE c.origin = 'official' AND f.name GLOB '*$[0-9]*'",
      )
      .all() as { name: string }[];
    expect(bad).toEqual([]);
  });
});
