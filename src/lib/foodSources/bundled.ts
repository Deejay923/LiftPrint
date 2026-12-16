/**
 * Offline USDA generic foods and restaurant menus: a read-only SQLite file bundled in the app (assets/foods-<built date>.db,
 * built by scripts/build-food-db.mts). Separate from the main database, so backups don't carry it.
 * Results are OnlineFoods with source 'usda', so saving one makes the same `usda:<fdcId>` row a live
 * search would, and the two never duplicate. The bundle is only read: history never depends on it.
 */
import { Directory } from 'expo-file-system';
import { defaultDatabaseDirectory, deleteDatabaseAsync, importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { Db } from '@/db/types';

import { looksWrong } from '../foodQuality';
import type { FoodServing } from '../nutrition';

import { BUNDLE_BUILT_AT, BUNDLE_FILE, bundleAssetId } from './bundleAsset';
import { rankBundleRows } from './bundleText';
import { searchWords } from './text';
import type { OnlineFood } from './types';
import { logError } from '@/lib/errorLog';

export { BUNDLE_FILE };

/** Every bundle name there has been: foods-usda-<release>.db (6b-1), foods-<built date>.db (6b-2). */
const FILE_PATTERN = /^foods-.*\.db$/;
/** SQL pulls this many candidates per search; JS then ranks them and keeps `limit`. */
const CANDIDATES = 300;
export const BUNDLE_MIN_CHARS = 2;

export type BundleDb = Pick<Db, 'getAllAsync' | 'getFirstAsync'>;

interface BundleRow {
  fdc_id: string;
  name: string;
  short_name: string;
  search: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number | null;
  servings: string;
}

/** A search result from the bundle: an OnlineFood plus the cleaned one-line name for the row. */
export type BundledFood = OnlineFood & { shortName: string };

function toFood(r: BundleRow): BundledFood {
  let servings: FoodServing[] = [];
  try {
    servings = JSON.parse(r.servings) as FoodServing[];
  } catch {
    // a damaged row still works per 100 g
  }
  const n = { kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat };
  return {
    source: 'usda',
    source_id: r.fdc_id,
    barcode: null,
    name: r.name,
    shortName: r.short_name,
    brand: null,
    base: 'g',
    ...n,
    fiber: r.fiber,
    servings,
    suspect: looksWrong(n),
    needsDetails: false,
  };
}

/** Foods whose name contains every word of the query, best first. Pure SQL + ranking: testable with any Db. */
export async function searchBundled(db: Pick<BundleDb, 'getAllAsync'>, query: string, limit = 20): Promise<BundledFood[]> {
  const words = searchWords(query);
  if (words.join(' ').length < BUNDLE_MIN_CHARS) return [];
  // searchWords leaves only [a-z0-9], so a word can't contain LIKE wildcards. Names that start with
  // the first word go first, so a common word ("beef", 1,000+ rows) can't push them past the cut.
  const rows = await db.getAllAsync<BundleRow>(
    `SELECT fdc_id, name, short_name, search, kcal, protein, carbs, fat, fiber, servings FROM foods
     WHERE ${words.map(() => 'search LIKE ?').join(' AND ')}
     ORDER BY search LIKE ? DESC, length(name) LIMIT ${CANDIDATES}`,
    [...words.map((w) => `%${w}%`), `${words[0]}%`],
  );
  return rankBundleRows(rows, query).slice(0, limit).map(toFood);
}

/**
 * True if the copy on the phone is this build's bundle, whole: the stamp matches and both tables (USDA foods,
 * restaurant foods) have the row counts the build recorded. The asset is copied only when no file
 * of that name exists, and not atomically, so the copy can be a rebuild behind (same release name)
 * or truncated by an app killed mid-copy. Either still opens.
 */
export async function bundleIsCurrent(db: Pick<BundleDb, 'getFirstAsync'>, builtAt = BUNDLE_BUILT_AT): Promise<boolean> {
  try {
    const stamp = await db.getFirstAsync<{ value: string }>(`SELECT value FROM meta WHERE key = 'built_at'`);
    const count = await db.getFirstAsync<{ value: string }>(`SELECT value FROM meta WHERE key = 'row_count'`);
    const rows = await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM foods`);
    const rCount = await db.getFirstAsync<{ value: string }>(`SELECT value FROM meta WHERE key = 'restaurant_row_count'`);
    const rRows = await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM restaurant_foods`);
    return (
      stamp?.value === builtAt &&
      rows != null && rows.n > 0 && Number(count?.value) === rows.n &&
      rRows != null && rCount != null && Number(rCount.value) === rRows.n
    );
  } catch {
    return false;
  }
}

async function open(): Promise<BundleDb> {
  const assetId = bundleAssetId();
  let db: SQLiteDatabase | null = null;
  for (const forceOverwrite of [false, true]) {
    await db?.closeAsync();
    await importDatabaseFromAssetAsync(BUNDLE_FILE, { assetId, forceOverwrite }); // copies once; later launches find the file
    db = await openDatabaseAsync(BUNDLE_FILE);
    if (await bundleIsCurrent(db)) {
      await removeOldBundles();
      return db;
    }
  }
  await db?.closeAsync();
  throw new Error(`${BUNDLE_FILE} is damaged or out of date even after copying it again`);
}

/** Deletes bundles from earlier app versions (other release names). Failure is harmless. */
async function removeOldBundles() {
  try {
    const dir = defaultDatabaseDirectory as string;
    const names = new Directory(dir.startsWith('file:') ? dir : `file://${dir}`).list().map((e) => e.name);
    for (const n of names) if (FILE_PATTERN.test(n) && n !== BUNDLE_FILE) await deleteDatabaseAsync(n);
  } catch {
    // leaves a few MB behind at worst
  }
}

let opening: Promise<BundleDb | null> | null = null;

/**
 * Opens the bundle on first use (not at launch) and returns it, or null if it can't be opened. A
 * failure is logged once and remembered, so every search doesn't retry; live USDA search then
 * covers generic foods again (see setGenericOffline in useOnlineSearch).
 */
export function openBundle(): Promise<BundleDb | null> {
  opening ??= open().catch((e: unknown) => {
    console.warn('USDA bundle unavailable, falling back to online search', e);
    logError('food database', e);
    return null;
  });
  return opening;
}

/** Test hook: forget the opened bundle. */
export function resetBundle() {
  opening = null;
}
