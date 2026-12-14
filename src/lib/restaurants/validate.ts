/**
 * Checks for the hand-collected restaurant CSVs and chains.json. Pure: the build script and the
 * Jest tests both call these, and `scripts/check-restaurants.mts` prints the result.
 * Numbers come from PDFs and web pages by hand, so the guard is arithmetic: calories must roughly
 * equal 4·protein + 4·carbs + 9·fat, which catches a shifted PDF column.
 */
import { normaliseForSearch } from '../foodSources/text';

import { parseRecords } from './csv';
import { OFFICIAL_COLUMNS, isCategory, type ChainEntry, type RestaurantRow } from './types';

/** kcal may differ from 4/4/9 by 15% or 25 kcal, whichever is looser. */
export function macrosAgree(kcal: number, protein: number, carbs: number, fat: number): boolean {
  const atwater = 4 * protein + 4 * carbs + 9 * fat;
  return Math.abs(kcal - atwater) <= Math.max(25, 0.15 * Math.max(kcal, atwater));
}

/** "McDonald's Big Mac" → "mcdonalds-big-mac". */
export const slugify = (s: string): string => normaliseForSearch(s.replace(/['\u2019]/g, '')).replace(/ /g, '-');

const STATUSES = ['official', 'menustat-only', 'unavailable'];

/** Problems in chains.json: bad fields, duplicate slugs, an alias that points at two chains. */
export function validateChains(chains: readonly ChainEntry[]): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const owner = new Map<string, string>();
  const menustat = new Set<string>();
  for (const c of chains) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug)) problems.push(`${c.slug}: slug must be lowercase letters, digits and hyphens`);
    if (slugs.has(c.slug)) problems.push(`${c.slug}: duplicate slug`);
    slugs.add(c.slug);
    if (!c.name.trim()) problems.push(`${c.slug}: empty name`);
    if (!STATUSES.includes(c.status)) problems.push(`${c.slug}: bad status "${c.status}"`);
    if (c.menustat) {
      if (menustat.has(c.menustat)) problems.push(`${c.slug}: MenuStat name "${c.menustat}" is used by another chain`);
      menustat.add(c.menustat);
    }
    if (c.status === 'official') {
      if (!c.source_url || !c.retrieved || !c.method) problems.push(`${c.slug}: official needs source_url, retrieved and method`);
      if ((c.spot_checked?.length ?? 0) < 5) problems.push(`${c.slug}: official needs 5 spot_checked items`);
    }
    if (c.status === 'unavailable' && !c.notes) problems.push(`${c.slug}: unavailable needs a note on what was tried`);
    for (const a of new Set([c.name, ...c.aliases].flatMap((x) => [normaliseForSearch(x), normaliseForSearch(x.replace(/['\u2019]/g, ''))]))) {
      if (!a) problems.push(`${c.slug}: empty alias`);
      const had = owner.get(a);
      if (had && had !== c.slug) problems.push(`alias "${a}" belongs to both ${had} and ${c.slug}`);
      owner.set(a, c.slug);
    }
  }
  return problems;
}

const toNumber = (s: string): number | null => {
  const t = s.trim().replace(/,/g, '');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

export interface ParsedChain {
  rows: RestaurantRow[];
  problems: string[];
}

/**
 * Reads data/restaurants/<slug>.csv. Columns: item, category, serving, serving_g, kcal, protein,
 * carbs, fat, fiber, and an optional `note` (a non-empty note excuses a row from the 4/4/9 check:
 * alcohol, sugar alcohols). Rows with problems are left out of `rows`.
 */
export function parseOfficialCsv(slug: string, text: string, chains: readonly ChainEntry[]): ParsedChain {
  const problems: string[] = [];
  const at = (line: number, msg: string) => problems.push(`${slug}.csv line ${line}: ${msg}`);
  const chain = chains.find((c) => c.slug === slug);
  if (!chain) problems.push(`${slug}.csv: ${slug} is not in chains.json`);
  else if (chain.status !== 'official') problems.push(`${slug}.csv exists but chains.json says status "${chain.status}"`);

  const { header, records } = parseRecords(text);
  for (const col of OFFICIAL_COLUMNS) if (!header.includes(col)) problems.push(`${slug}.csv: missing column "${col}"`);
  if (problems.some((p) => p.includes('missing column'))) return { rows: [], problems };

  const rows: RestaurantRow[] = [];
  const seen = new Set<string>();
  records.forEach((r, i) => {
    const line = i + 2;
    const before = problems.length;
    const name = r.item.trim();
    if (!name) return at(line, 'empty item name');
    // The row id is slugify(name), so names that differ only by an apostrophe ("Chili's Fries" vs
    // "Chilis Fries") would share an id: INSERT OR REPLACE would drop one and the bundle's row count
    // would never match, which turns the whole offline bundle off on the phone.
    const key = slugify(name);
    if (seen.has(key)) at(line, `duplicate item "${name}"`);
    seen.add(key);
    const category = r.category.trim();
    if (!isCategory(category)) at(line, `"${name}": unknown category "${category}"`);
    const kcal = toNumber(r.kcal);
    const protein = toNumber(r.protein);
    const carbs = toNumber(r.carbs);
    const fat = toNumber(r.fat);
    if (kcal == null || protein == null || carbs == null || fat == null) return at(line, `"${name}": kcal, protein, carbs and fat are all required numbers`);
    const fiber = toNumber(r.fiber);
    const grams = toNumber(r.serving_g);
    for (const [label, v] of [['kcal', kcal], ['protein', protein], ['carbs', carbs], ['fat', fat], ['fiber', fiber], ['serving_g', grams]] as const) {
      if (v != null && v < 0) at(line, `"${name}": ${label} is negative`);
    }
    if (grams != null && grams <= 0) at(line, `"${name}": serving_g must be above 0`);
    if (!r.note?.trim() && !macrosAgree(kcal, protein, carbs, fat)) {
      at(line, `"${name}": ${kcal} kcal vs ${Math.round(4 * protein + 4 * carbs + 9 * fat)} from protein/carbs/fat (shifted column? add a note if it is right)`);
    }
    if (problems.length > before || !isCategory(category)) return;
    rows.push({
      chain: slug,
      id: slugify(name),
      name,
      category,
      serving: r.serving.trim(),
      amount: grams,
      unit: grams != null ? 'g' : null,
      kcal, protein, carbs, fat, fiber,
      origin: 'official',
    });
  });
  if (chain?.status === 'official' && rows.length === 0 && problems.length === 0) problems.push(`${slug}.csv has no items`);
  return { rows, problems };
}
