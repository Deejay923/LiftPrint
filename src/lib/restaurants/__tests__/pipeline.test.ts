/* Restaurant data pipeline: CSV reading, the validator, MenuStat conversion, official-over-MenuStat, the bundle tables. */
import { assembleRestaurants, writeRestaurants } from '../build';
import { csvField, parseCsv, parseRecords } from '../csv';
import { menustatRows } from '../menustat';
import type { ChainEntry } from '../types';
import { macrosAgree, parseOfficialCsv, validateChains } from '../validate';

/* eslint-disable @typescript-eslint/no-require-imports */
const { readFileSync, readdirSync } = require('node:fs') as { readFileSync: (p: string, e: 'utf8') => string; readdirSync: (p: string) => string[] };
const { DatabaseSync } = require('node:sqlite');

const chain = (o: Partial<ChainEntry> & { slug: string }): ChainEntry => ({
  name: o.slug, aliases: [], menustat: null, status: 'menustat-only', ...o,
});
const official = (slug: string, extra: Partial<ChainEntry> = {}): ChainEntry =>
  chain({ slug, status: 'official', source_url: 'https://example.com', retrieved: '2026-12-14', method: 'json', spot_checked: ['a', 'b', 'c', 'd', 'e'], ...extra });

const HEADER = 'item,category,serving,serving_g,kcal,protein,carbs,fat,fiber';

describe('csv', () => {
  it('reads quotes, escaped quotes, commas, CRLF and a BOM', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
  });
  it('keys records by the header and skips blank lines', () => {
    expect(parseRecords('a,b\n1,2\n\n3,4\n').records).toEqual([{ a: '1', b: '2' }, { a: '3', b: '4' }]);
  });
  it('writes a field quoted only when needed', () => {
    expect(csvField('a')).toBe('a');
    expect(csvField('a,"b"')).toBe('"a,""b"""');
    expect(csvField(null)).toBe('');
  });
});

describe('validator', () => {
  const chains = [official('acme')];
  const parse = (body: string, c = chains) => parseOfficialCsv('acme', `${HEADER}\n${body}`, c);

  it('accepts a good row and keeps its numbers', () => {
    const r = parse('Big Burger,burgers,1 burger,220,540,25,40,30,2');
    expect(r.problems).toEqual([]);
    expect(r.rows[0]).toMatchObject({ chain: 'acme', id: 'big-burger', name: 'Big Burger', amount: 220, unit: 'g', kcal: 540, fiber: 2, origin: 'official' });
  });
  it('leaves serving_g and fiber empty when unknown', () => {
    expect(parse('Fries,sides,1 medium,,320,4,43,15,').rows[0]).toMatchObject({ amount: null, unit: null, fiber: null });
  });
  it('catches a shifted column: calories that do not match protein, carbs and fat', () => {
    const r = parse('Big Burger,burgers,1 burger,220,25,540,40,30,2');
    expect(r.rows).toEqual([]);
    expect(r.problems[0]).toMatch(/acme\.csv line 2: "Big Burger": 25 kcal vs 2590/);
  });
  it('lets a noted row through the calories check (alcohol, sugar alcohols)', () => {
    const r = parseOfficialCsv('acme', `${HEADER},note\nBeer,drinks,1 bottle,,150,1,13,0,,alcohol calories`, chains);
    expect(r.problems).toEqual([]);
    expect(r.rows).toHaveLength(1);
  });
  it('catches duplicates, negatives, bad categories, missing numbers and missing columns', () => {
    const dup = parse('A,sides,,,100,0,25,0,\nA,sides,,,100,0,25,0,');
    expect(dup.problems.some((p) => p.includes('duplicate item "A"'))).toBe(true);
    // Same id after slugify: would silently drop a row from the bundle.
    expect(parse("Joe's Fries,sides,,,100,0,25,0,\nJoes Fries,sides,,,100,0,25,0,").problems.join()).toMatch(/duplicate item "Joes Fries"/);
    expect(parse('A,sides,,,-5,0,0,0,').problems.join()).toMatch(/negative/);
    expect(parse('A,snacks,,,100,0,25,0,').problems.join()).toMatch(/unknown category "snacks"/);
    expect(parse('A,sides,,,,0,25,0,').problems.join()).toMatch(/all required numbers/);
    expect(parseOfficialCsv('acme', 'item,kcal\nA,1', chains).problems.join()).toMatch(/missing column "category"/);
  });
  it('catches a chain that is not in chains.json, or not marked official', () => {
    expect(parse('A,sides,,,100,0,25,0,', []).problems.join()).toMatch(/not in chains\.json/);
    expect(parse('A,sides,,,100,0,25,0,', [chain({ slug: 'acme' })]).problems.join()).toMatch(/says status "menustat-only"/);
  });
  it('4/4/9 is looser of 15% or 25 kcal', () => {
    expect(macrosAgree(100, 0, 25, 0)).toBe(true);
    expect(macrosAgree(10, 0, 0, 0)).toBe(true); // within 25 kcal
    expect(macrosAgree(500, 0, 0, 0)).toBe(false);
  });
});

describe('chains.json checks', () => {
  it('flags an alias that points at two chains, duplicate slugs and thin official entries', () => {
    const problems = validateChains([
      chain({ slug: 'a', name: 'Alpha', aliases: ['x'] }),
      chain({ slug: 'b', name: 'Beta', aliases: ['x'] }),
      chain({ slug: 'a', name: 'Again' }),
      chain({ slug: 'c', status: 'official' }),
      chain({ slug: 'd', status: 'unavailable' }),
    ]);
    expect(problems.join('\n')).toMatch(/alias "x" belongs to both a and b/);
    expect(problems.join('\n')).toMatch(/a: duplicate slug/);
    expect(problems.join('\n')).toMatch(/c: official needs source_url/);
    expect(problems.join('\n')).toMatch(/c: official needs 5 spot_checked/);
    expect(problems.join('\n')).toMatch(/d: unavailable needs a note/);
  });
  it("treats \"McDonald's\" and \"mcdonalds\" as one alias", () => {
    const problems = validateChains([chain({ slug: 'a', name: "McDonald's" }), chain({ slug: 'b', name: 'McDonalds' })]);
    expect(problems.join()).toMatch(/belongs to both/);
  });
});

describe('the committed data', () => {
  const dir = `${process.cwd()}/data/restaurants/`;
  const chains = JSON.parse(readFileSync(`${dir}chains.json`, 'utf8')) as ChainEntry[];
  it('chains.json is valid, and every alias maps to exactly one chain', () => {
    expect(validateChains(chains)).toEqual([]);
  });
  it('every CSV passes the validator', () => {
    const files = readdirSync(dir).filter((f) => f.endsWith('.csv'));
    const problems = files.flatMap((f) => parseOfficialCsv(f.replace(/\.csv$/, ''), readFileSync(`${dir}${f}`, 'utf8'), chains).problems);
    expect(problems).toEqual([]);
  });
});

const MS_HEADER = 'Menu_Item_ID,Year,restaurant,Item_Name,Food_Category,Serving_Size,Serving_Size_Unit,Serving_Size_household,Calories,Total_Fat,Carbohydrates,Protein,Dietary_Fiber,Limited_Time_Offer';
const ms = (...lines: string[]) => parseRecords([MS_HEADER, ...lines].join('\n')).records;
const msChains = [chain({ slug: 'mcdonalds', name: "McDonald's", menustat: "McDonald's" })];

describe('MenuStat conversion', () => {
  it('keeps 2018 rows with all four numbers, as ms-<id>, with comma thousands parsed', () => {
    const { rows } = menustatRows(ms(`1208,2018,McDonald's,10 Chicken McNuggets,Entrees,,,10 McNuggets,440,26,26,23,1,0`, `175032,2018,McDonald's,Tenders,Entrees,,,"10 Pieces","1,210",80,60,70,,0`), msChains);
    expect(rows.map((r) => [r.id, r.kcal])).toEqual([['ms-1208', 440], ['ms-175032', 1210]]);
    expect(rows[0]).toMatchObject({ chain: 'mcdonalds', category: 'entrees', serving: '10 McNuggets', amount: null, unit: null, origin: 'menustat', fiber: 1 });
    expect(rows[1].fiber).toBeNull();
  });
  it('drops other years, incomplete rows, limited-time items and chains it cannot map', () => {
    const r = menustatRows(ms(
      `1,2017,McDonald's,Old,Entrees,,,,100,1,1,1,,0`,
      `2,2018,McDonald's,No fat,Entrees,,,,100,,1,1,,0`,
      `3,2018,McDonald's,Seasonal,Entrees,,,,100,1,1,1,,1`,
      `4,2018,Nowhere Grill,Thing,Entrees,,,,100,1,1,1,,0`,
      `5,2018,McDonald's,Fries,Fried Potatoes,,,,100,1,1,1,,0`,
    ), msChains);
    expect(r.rows.map((x) => x.id)).toEqual(['ms-5']);
    expect(r.skipped).toEqual({ year: 1, incomplete: 1, limitedTime: 1 });
    expect(r.unmapped).toEqual(['Nowhere Grill']);
  });
  it('maps categories and converts weights: g stays, oz → g, fl oz → ml', () => {
    const { rows } = menustatRows(ms(
      `1,2018,McDonald's,A,Beverages,355,ml,,100,0,25,0,,0`,
      `2,2018,McDonald's,B,Burgers,100,g,1 burger,300,10,30,15,,0`,
      `3,2018,McDonald's,C,Toppings & Ingredients,2,oz,,50,1,5,2,,0`,
      `4,2018,McDonald's,D,Beverages,16,fl oz,,200,0,50,0,,0`,
    ), msChains);
    expect(rows.map((r) => [r.category, r.amount, r.unit])).toEqual([
      ['drinks', 355, 'ml'], ['burgers', 100, 'g'], ['components', 56.7, 'g'], ['drinks', 473.2, 'ml'],
    ]);
  });
  it('tells same-named items apart by serving, then calories', () => {
    const { rows } = menustatRows(ms(
      `1,2018,McDonald's,Shake,Beverages,,,Small,300,5,50,8,,0`,
      `2,2018,McDonald's,Shake,Beverages,,,Large,600,10,100,16,,0`,
      `3,2018,McDonald's,Cone,Desserts,,,,200,5,30,4,,0`,
      `4,2018,McDonald's,Cone,Desserts,,,,210,5,30,4,,0`,
    ), msChains);
    expect(rows.map((r) => r.name)).toEqual(['Shake (Small)', 'Shake (Large)', 'Cone (200 kcal)', 'Cone (210 kcal)']);
  });
});

describe('assembling and writing', () => {
  const chains = [official('acme', { menustat: 'Acme' }), chain({ slug: 'bolt', name: "Bolt's", menustat: 'Bolt', aliases: ['bz'] }), chain({ slug: 'gone', status: 'unavailable', notes: 'nothing' })];
  const menustat = ms(
    `1,2018,Acme,Old Burger,Burgers,,,,999,1,1,1,,0`,
    `2,2018,Bolt,Fries,Fried Potatoes,,,,300,15,40,4,3,0`,
  );
  const csvs = new Map([['acme', `${HEADER}\nBig Burger,burgers,1 burger,220,540,25,40,30,2`]]);
  const a = assembleRestaurants({ chains, official: csvs, menustat });

  it("an official chain's MenuStat rows are replaced completely", () => {
    expect(a.problems).toEqual([]);
    expect(a.rows.filter((r) => r.chain === 'acme').map((r) => r.name)).toEqual(['Big Burger']);
    expect(a.rows.filter((r) => r.chain === 'bolt').map((r) => r.id)).toEqual(['ms-2']);
  });
  it('lists only chains that have items, with origin, age and normalised aliases', () => {
    expect(a.chains).toEqual([
      { slug: 'acme', name: 'acme', aliases: ['acme'], origin: 'official', retrieved: '2026-12-14', items: 1 },
      { slug: 'bolt', name: "Bolt's", aliases: ['bolt s', 'bolts', 'bz'], origin: 'menustat', retrieved: '2018', items: 1 },
    ]);
  });
  it('reports a missing data file for an official chain and a CSV for an unknown chain', () => {
    const bad = assembleRestaurants({ chains, official: new Map([['zzz', 'x']]), menustat: [] });
    expect(bad.problems.join()).toMatch(/acme: status official but data\/restaurants\/acme\.csv is missing/);
    expect(bad.problems.join()).toMatch(/zzz\.csv: zzz is not in chains\.json/);
  });
  it('writes both tables, the search text (chain name + item) and the row count the app checks', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)');
    writeRestaurants(db as unknown as Parameters<typeof writeRestaurants>[0], a);
    expect(db.prepare(`SELECT value FROM meta WHERE key = 'restaurant_row_count'`).get()).toEqual({ value: '2' });
    expect(db.prepare(`SELECT search FROM restaurant_foods WHERE chain = 'bolt'`).get()).toEqual({ search: 'bolt s fries' });
    expect(db.prepare(`SELECT count(*) AS n FROM restaurant_chains`).get()).toEqual({ n: 2 });
  });
});
