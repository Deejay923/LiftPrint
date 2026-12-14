/** Reads data/restaurants (chains.json + <slug>.csv files) for the build and the checker. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseRecords } from '../../src/lib/restaurants/csv.ts';
import type { ChainEntry } from '../../src/lib/restaurants/types.ts';

const DATA = fileURLToPath(new URL('../../data/restaurants/', import.meta.url));
const MENUSTAT_DIR = fileURLToPath(new URL('../.cache/restaurants/menustat/', import.meta.url));
const MENUSTAT_URL = 'https://data.cityofnewyork.us/api/v3/views/qgc5-ecnb/export.csv?accessType=DOWNLOAD';

export const loadChains = (): ChainEntry[] => JSON.parse(readFileSync(`${DATA}chains.json`, 'utf8')) as ChainEntry[];

/** slug → CSV text, for every data/restaurants/<slug>.csv. */
export function loadOfficial(): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of readdirSync(DATA)) if (f.endsWith('.csv')) out.set(f.replace(/\.csv$/, ''), readFileSync(`${DATA}${f}`, 'utf8'));
  return out;
}

/** The MenuStat CSV, downloaded once into the git-ignored cache. */
export async function loadMenustat(): Promise<Record<string, string>[]> {
  const file = `${MENUSTAT_DIR}menustat.csv`;
  if (!existsSync(file)) {
    mkdirSync(MENUSTAT_DIR, { recursive: true });
    const res = await fetch(MENUSTAT_URL);
    if (!res.ok) throw new Error(`MenuStat: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return parseRecords(readFileSync(file, 'utf8')).records;
}
