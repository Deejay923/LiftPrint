/**
 * Offline restaurant menus: the `restaurant_chains` and `restaurant_foods` tables of the bundled
 * database (built by scripts/build-food-db.mts from data/restaurants + MenuStat 2018).
 * Results are OnlineFoods with source 'restaurant' and source_id `<chain>/<item>`, so saving one
 * makes an ordinary `foods` row and the bundle itself is only ever read.
 *
 * Search: if the query names a chain ("mcd big mac", "cfa nuggets", "starbucks"), that chain's menu is
 * searched with the rest of the words; otherwise every chain is, matching the chain name too.
 * Ranking: an item named exactly what you typed ("chipotle chicken" → the Chicken), then entrées before
 * sides/desserts/drinks before sauces/components (unless the query names that kind of thing: "sauce",
 * "latte"), then the best name match, then the shorter name.
 */
import type { Db } from '@/db/types';
import { CATEGORIES, CATEGORY_TIER, isCategory, type Category } from '@/lib/restaurants/types';

import { looksWrong } from '../foodQuality';
import { kcalFromMacros, legacyServingId, type FoodServing } from '../nutrition';

import { normaliseForSearch, searchWords } from './text';
import type { OnlineFood } from './types';

export type RestaurantDb = Pick<Db, 'getAllAsync'>;

export interface ChainInfo {
  slug: string;
  name: string;
  /** Normalised: the name and every alias. */
  aliases: string[];
  origin: 'official' | 'menustat';
  /** ISO date for official data, the MenuStat year otherwise. */
  retrieved: string;
  items: number;
}

/** A menu item as a food, plus what the rows and the menu screen show. */
export type RestaurantFood = OnlineFood & {
  source: 'restaurant';
  chainSlug: string;
  category: Category;
  /** "Taco Bell · official menu, Dec 2026" or "Sonic · 2018 menu": where the numbers came from and how old they are. */
  caption: string;
};

interface FoodRow {
  chain: string;
  id: string;
  name: string;
  category: string;
  serving: string;
  amount: number | null;
  unit: 'g' | 'ml' | null;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
  search?: string;
}

export const RESTAURANT_MIN_CHARS = 2;
const CANDIDATES = 300;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-14" → "Dec 2026". */
export function monthYear(iso: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  return m && MONTHS[Number(m[2]) - 1] ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : iso;
}

export const captionFor = (c: Pick<ChainInfo, 'name' | 'origin' | 'retrieved'>): string =>
  `${c.name} · ${c.origin === 'official' ? `official menu, ${monthYear(c.retrieved)}` : `${c.retrieved} menu`}`;

const chainCache = new WeakMap<object, Promise<ChainInfo[]>>();

/** Every chain in the bundle (read once per database handle). */
export function loadChains(db: RestaurantDb): Promise<ChainInfo[]> {
  let p = chainCache.get(db);
  if (!p) {
    p = db
      .getAllAsync<{ slug: string; name: string; aliases: string; origin: string; retrieved: string; item_count: number }>(
        `SELECT slug, name, aliases, origin, retrieved, item_count FROM restaurant_chains ORDER BY name COLLATE NOCASE`,
      )
      .then((rows) =>
        rows.map((r): ChainInfo => {
          let aliases: string[] = [];
          try {
            aliases = JSON.parse(r.aliases) as string[];
          } catch {
            // the name alone still works
          }
          return {
            slug: r.slug, name: r.name, aliases: aliases.length ? aliases : [normaliseForSearch(r.name)],
            origin: r.origin === 'official' ? 'official' : 'menustat', retrieved: r.retrieved, items: r.item_count,
          };
        }),
      );
    p.catch(() => chainCache.delete(db));
    chainCache.set(db, p);
  }
  return p;
}

/**
 * The chain a query names and the words left over: "mcd big mac" → McDonald's + ["big", "mac"]. The
 * longest alias wins ("firehouse subs" over "subs"); the alias must be whole words of the query.
 */
export function matchChain(chains: readonly ChainInfo[], words: readonly string[]): { chain: ChainInfo; rest: string[] } | null {
  let best: { chain: ChainInfo; at: number; len: number; chars: number } | null = null;
  for (const chain of chains) {
    for (const alias of chain.aliases) {
      const a = alias.split(' ');
      for (let at = 0; at + a.length <= words.length; at++) {
        if (a.every((w, i) => words[at + i] === w) && (!best || a.length > best.len || (a.length === best.len && alias.length > best.chars))) {
          best = { chain, at, len: a.length, chars: alias.length };
        }
      }
    }
  }
  return best ? { chain: best.chain, rest: [...words.slice(0, best.at), ...words.slice(best.at + best.len)] } : null;
}

/** Words that mean "I'm after this kind of item", so it isn't pushed down the list. */
const CATEGORY_WORDS: Partial<Record<Category, string[]>> = {
  sauces: ['sauce', 'sauces', 'dressing', 'dressings', 'dip', 'dips'],
  drinks: ['drink', 'drinks', 'beverage', 'latte', 'coffee', 'tea', 'soda', 'shake', 'smoothie', 'juice', 'milk', 'cola', 'lemonade', 'frappuccino', 'macchiato', 'mocha', 'espresso', 'cappuccino', 'americano', 'refresher', 'cocoa'],
  sides: ['side', 'sides', 'fries', 'soup'],
  desserts: ['dessert', 'desserts', 'cookie', 'cake', 'pie', 'brownie', 'sundae', 'donut', 'donuts'],
  breakfast: ['breakfast'],
  components: ['topping', 'toppings'],
};

function namedCategories(words: readonly string[]): Set<Category> {
  const out = new Set<Category>();
  for (const [cat, list] of Object.entries(CATEGORY_WORDS)) {
    if (list.some((w) => words.includes(w)) && isCategory(cat)) out.add(cat);
  }
  return out;
}

const tierOf = (category: string, named: ReadonlySet<Category>): number =>
  isCategory(category) ? (named.has(category) ? -1 : CATEGORY_TIER[category]) : 2;

/** 2 for a whole word of the name, 1 for a word that starts with it, 0 for a hit inside a word. */
function nameScore(nameWords: readonly string[], words: readonly string[]): number {
  let s = 0;
  for (const w of words) s += nameWords.includes(w) ? 2 : nameWords.some((n) => n.startsWith(w)) ? 1 : 0;
  return s;
}

/** Rows that already match, best first (see the file header). Pure. */
export function rankRestaurantRows<T extends { name: string; category: string }>(rows: readonly T[], itemWords: readonly string[], named: ReadonlySet<Category>): T[] {
  return rows
    .map((r, i) => {
      const nameWords = searchWords(r.name);
      const exact = itemWords.length > 0 && nameWords.length === itemWords.length && nameWords.every((w, k) => w === itemWords[k]);
      return { r, i, exact: exact ? 0 : 1, tier: tierOf(r.category, named), score: nameScore(nameWords, itemWords), len: r.name.length };
    })
    .sort((a, b) => a.exact - b.exact || a.tier - b.tier || b.score - a.score || a.len - b.len || a.i - b.i)
    .map((x) => x.r);
}

/**
 * MenuStat 2018 has typos (368 g of fat in a breakfast sandwich, a 380 kcal Diet Dr Pepper), so its
 * rows get the same "check the label" flag as crowd-sourced foods. Drinks with more calories than
 * their macros are left alone: that gap is alcohol. Official menus were checked when the bundle was built.
 */
export function restaurantSuspect(r: Pick<FoodRow, 'kcal' | 'protein' | 'carbs' | 'fat' | 'category'>, origin: ChainInfo['origin']): boolean {
  if (origin !== 'menustat' || !looksWrong(r)) return false;
  return !(r.category === 'drinks' && r.kcal > kcalFromMacros(r.protein, r.carbs, r.fat));
}

function toFood(r: FoodRow, chain: ChainInfo): RestaurantFood {
  const sized = r.amount != null && r.amount > 0 && r.unit != null;
  const k = sized ? 100 / (r.amount as number) : 1;
  const label = r.serving || '1 serving';
  const servings: FoodServing[] = [
    { id: legacyServingId(0), label: sized ? `${label} (${r.amount} ${r.unit})` : label, amount: sized ? (r.amount as number) : 1 },
  ];
  return {
    source: 'restaurant',
    source_id: `${r.chain}/${r.id}`,
    barcode: null,
    name: r.name,
    brand: chain.name,
    base: sized ? (r.unit as 'g' | 'ml') : 'serving',
    kcal: r.kcal * k,
    protein: r.protein * k,
    carbs: r.carbs * k,
    fat: r.fat * k,
    fiber: r.fiber == null ? null : r.fiber * k,
    servings,
    suspect: restaurantSuspect(r, chain.origin),
    needsDetails: false,
    chainSlug: r.chain,
    category: isCategory(r.category) ? r.category : 'entrees',
    caption: captionFor(chain),
  };
}

const COLUMNS = `chain, id, name, category, serving, amount, unit, kcal, protein, carbs, fat, fiber`;

export interface RestaurantResults {
  /** The chain the query named, if any. */
  chain: ChainInfo | null;
  foods: RestaurantFood[];
}

const EMPTY: RestaurantResults = { chain: null, foods: [] };

/** Menu items for a query (see the file header), best first. Pure SQL + ranking: testable with any Db. */
export async function searchRestaurants(db: RestaurantDb, query: string, limit = 20): Promise<RestaurantResults> {
  const words = searchWords(query);
  if (words.join(' ').length < RESTAURANT_MIN_CHARS) return EMPTY;
  const chains = await loadChains(db);
  const bySlug = new Map(chains.map((c) => [c.slug, c]));
  const hit = matchChain(chains, words);
  const named = namedCategories(words);

  if (hit) {
    // A whole menu is at most about 1,300 rows: read it all and filter by the item's own name, so the
    // chain's name ("taco" in "Taco Bell") can't match every item.
    const rows = await db.getAllAsync<FoodRow>(`SELECT ${COLUMNS} FROM restaurant_foods WHERE chain = ?`, [hit.chain.slug]);
    const matching = rows.filter((r) => {
      const n = normaliseForSearch(r.name);
      return hit.rest.every((w) => n.includes(w));
    });
    // "cfa turkey" finds nothing: an honest empty list beats other chains' turkey sandwiches.
    return { chain: hit.chain, foods: rankRestaurantRows(matching, hit.rest, named).slice(0, limit).map((r) => toFood(r, hit.chain)) };
  }
  const rows = await db.getAllAsync<FoodRow>(
    `SELECT ${COLUMNS} FROM restaurant_foods
     WHERE ${words.map(() => 'search LIKE ?').join(' AND ')}
     ORDER BY lower(name) LIKE ? DESC, length(name) LIMIT ${CANDIDATES}`,
    [...words.map((w) => `%${w}%`), `%${words[0]}%`],
  );
  const foods = rankRestaurantRows(rows, words, named)
    .slice(0, limit)
    .flatMap((r) => (bySlug.has(r.chain) ? [toFood(r, bySlug.get(r.chain) as ChainInfo)] : []));
  return { chain: null, foods };
}

/** A chain's whole menu: entrées first, then sides, desserts and drinks, then sauces and components; by name within a category. */
export async function chainMenu(db: RestaurantDb, slug: string): Promise<{ chain: ChainInfo; foods: RestaurantFood[] } | null> {
  const chain = (await loadChains(db)).find((c) => c.slug === slug);
  if (!chain) return null;
  const rows = await db.getAllAsync<FoodRow>(`SELECT ${COLUMNS} FROM restaurant_foods WHERE chain = ?`, [slug]);
  const order = (c: string) => CATEGORIES.indexOf(c as Category);
  const sorted = [...rows].sort((a, b) => order(a.category) - order(b.category) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }));
  return { chain, foods: sorted.map((r) => toFood(r, chain)) };
}

export const CATEGORY_LABEL: Record<Category, string> = {
  burgers: 'Burgers', sandwiches: 'Sandwiches', chicken: 'Chicken', 'tacos-burritos': 'Tacos & burritos', bowls: 'Bowls',
  pizza: 'Pizza', entrees: 'Entrées', salads: 'Salads', breakfast: 'Breakfast', sides: 'Sides', desserts: 'Desserts',
  drinks: 'Drinks', sauces: 'Sauces', components: 'Toppings & ingredients',
};

/** The chain slug of a saved restaurant food's source_id ("taco-bell/crunchwrap" → "taco-bell"), or null. */
export const chainOfSourceId = (sourceId: string | null): string | null => (sourceId && sourceId.includes('/') ? sourceId.slice(0, sourceId.indexOf('/')) : null);
