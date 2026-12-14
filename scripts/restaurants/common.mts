/** Helpers shared by the per-chain scripts in scripts/restaurants (cache, CSV writing, name cleaning). */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { csvField } from '../../src/lib/restaurants/csv.ts';
import { OFFICIAL_COLUMNS } from '../../src/lib/restaurants/types.ts';
import type { Category } from '../../src/lib/restaurants/types.ts';

const CACHE = fileURLToPath(new URL('../.cache/restaurants/', import.meta.url));
const DATA = fileURLToPath(new URL('../../data/restaurants/', import.meta.url));

/** One official-menu row, before CSV. Numbers are per the serving as the chain publishes it. */
export interface Item {
  item: string;
  category: Category;
  serving?: string;
  serving_g?: number | null;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number | null;
  /** Why the calories may not match 4/4/9 (alcohol, sugar alcohols). */
  note?: string;
}

/** The downloaded page, fetched once into the git-ignored cache: a rerun reuses it (delete the file to refresh). */
export async function cached(slug: string, file: string, url: string, headers: Record<string, string> = {}): Promise<string> {
  const path = `${CACHE}${slug}/${file}`;
  if (!existsSync(path)) {
    mkdirSync(`${CACHE}${slug}`, { recursive: true });
    const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; personal-nutrition-data-script)', ...headers } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(path, 'utf8');
}

/** Trademark signs, stray asterisks and double spaces out of an item name. */
export const cleanName = (s: string): string =>
  s.replace(/[®™©℠]/g, '').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&reg;|&trade;/g, '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim();

/** Writes data/restaurants/<slug>.csv, items sorted by category order then name; run check-restaurants afterwards. */
export function writeChainCsv(slug: string, items: readonly Item[]): void {
  const header = [...OFFICIAL_COLUMNS, 'note'];
  const lines = [header.join(',')];
  for (const i of items) {
    lines.push(
      [i.item, i.category, i.serving ?? '', i.serving_g ?? '', i.kcal, i.protein, i.carbs, i.fat, i.fiber ?? '', i.note ?? ''].map(csvField).join(','),
    );
  }
  writeFileSync(`${DATA}${slug}.csv`, `${lines.join('\n')}\n`);
  console.log(`${slug}: ${items.length} items → data/restaurants/${slug}.csv`);
}
