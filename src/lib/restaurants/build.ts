/**
 * Puts the restaurant layers together and writes them into the bundle (used by scripts/build-food-db.mts
 * and by tests): official menus replace a chain's MenuStat rows completely (D3 of the 6b-2 plan).
 */
import { restaurantSchema } from '../foodSources/bundleSchema';
import { normaliseForSearch } from '../foodSources/text';
import type { SqlWriter } from '../foodSources/bundleBuild';

import { menustatRows } from './menustat';

import type { ChainEntry, RestaurantRow } from './types';
import { parseOfficialCsv, validateChains } from './validate';

/** "McDonald's" is searched as "mcdonald s" and as "mcdonalds". */
export const aliasForms = (s: string): string[] => [...new Set([normaliseForSearch(s), normaliseForSearch(s.replace(/['\u2019]/g, ''))])];

export interface ChainSummary {
  slug: string;
  name: string;
  /** Normalised: the chain's name and every alias. */
  aliases: string[];
  origin: 'official' | 'menustat';
  /** ISO date (official) or the MenuStat year. */
  retrieved: string;
  items: number;
}

export interface Assembled {
  rows: RestaurantRow[];
  chains: ChainSummary[];
  /** Anything here stops the build. */
  problems: string[];
  /** Chains named in MenuStat but missing from chains.json (reported, not fatal). */
  unmapped: string[];
}

export function assembleRestaurants(input: {
  chains: readonly ChainEntry[];
  /** slug â†’ CSV text, for every chain that has a data file. */
  official: ReadonlyMap<string, string>;
  menustat: readonly Record<string, string>[];
}): Assembled {
  const problems = validateChains(input.chains);
  const rows: RestaurantRow[] = [];
  const known = new Set(input.chains.map((c) => c.slug));
  for (const slug of input.official.keys()) if (!known.has(slug)) problems.push(`${slug}.csv: ${slug} is not in chains.json`);

  const officialSlugs = new Set<string>();
  for (const chain of input.chains) {
    const text = input.official.get(chain.slug);
    if (chain.status === 'official' && text == null) problems.push(`${chain.slug}: status official but data/restaurants/${chain.slug}.csv is missing`);
    if (text == null) continue;
    const parsed = parseOfficialCsv(chain.slug, text, input.chains);
    problems.push(...parsed.problems);
    if (chain.status === 'official') {
      officialSlugs.add(chain.slug);
      rows.push(...parsed.rows);
    }
  }
  const ms = menustatRows(input.menustat, input.chains);
  rows.push(...ms.rows.filter((r) => !officialSlugs.has(r.chain)));

  const chains: ChainSummary[] = [];
  for (const c of input.chains) {
    const items = rows.filter((r) => r.chain === c.slug).length;
    if (items === 0) continue;
    const official = officialSlugs.has(c.slug);
    chains.push({
      slug: c.slug,
      name: c.name,
      aliases: [...new Set([c.name, ...c.aliases].flatMap(aliasForms))],
      origin: official ? 'official' : 'menustat',
      retrieved: official ? (c.retrieved ?? '') : '2018',
      items,
    });
  }
  return { rows, chains, problems, unmapped: ms.unmapped };
}

/** Writes both restaurant tables and meta.restaurant_row_count (checked by bundleIsCurrent). */
export function writeRestaurants(db: SqlWriter, a: Pick<Assembled, 'rows' | 'chains'>): void {
  db.exec(restaurantSchema);
  const names = new Map(a.chains.map((c) => [c.slug, c]));
  const insertChain = db.prepare(`INSERT OR REPLACE INTO restaurant_chains (slug, name, aliases, origin, retrieved, item_count) VALUES (?, ?, ?, ?, ?, ?)`);
  const insertFood = db.prepare(
    `INSERT OR REPLACE INTO restaurant_foods (chain, id, name, category, serving, amount, unit, kcal, protein, carbs, fat, fiber, search, origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const setMeta = db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`);
  db.exec('BEGIN');
  for (const c of a.chains) insertChain.run(c.slug, c.name, JSON.stringify(c.aliases), c.origin, c.retrieved, c.items);
  for (const r of a.rows) {
    const chain = names.get(r.chain);
    if (!chain) continue;
    insertFood.run(
      r.chain, r.id, r.name, r.category, r.serving, r.amount, r.unit, r.kcal, r.protein, r.carbs, r.fat, r.fiber,
      normaliseForSearch(`${chain.name} ${r.name}`), r.origin,
    );
  }
  setMeta.run('restaurant_row_count', String(a.rows.filter((r) => names.has(r.chain)).length));
  db.exec('COMMIT');
}
