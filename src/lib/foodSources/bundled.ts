/**
 * Offline USDA generic foods: a read-only SQLite file bundled in the app (assets/foods-usda-<release>.db,
 * built by scripts/build-food-db.mts). Separate from the main database, so backups don't carry it.
 * Results are OnlineFoods with source 'usda', so saving one makes the same `usda:<fdcId>` row a live
 * search would, and the two never duplicate. The bundle is only read: history never depends on it.
 */
import { Directory } from 'expo-file-system';
import { defaultDatabaseDirectory, deleteDatabaseAsync, importDatabaseFromAssetAsync, openDatabaseAsync } from 'expo-sqlite';

import type { Db } from '@/db/types';

import { looksWrong } from '../foodQuality';
import type { FoodServing } from '../nutrition';

import { normaliseForSearch, rankBundleRows } from './bundleText';
import type { OnlineFood } from './types';

/** Bump with the asset: the file name carries the release, so a new release is a new file on the phone. */
const BUNDLE_FILE = 'foods-usda-2026-10.db';
const FILE_PATTERN = /^foods-usda-.*\.db$/;
/** SQL pulls this many candidates per search; JS then ranks them and keeps `limit`. */
const CANDIDATES = 300;
export const BUNDLE_MIN_CHARS = 2;

type BundleDb = Pick<Db, 'getAllAsync'>;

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
export async function searchBundled(db: BundleDb, query: string, limit = 20): Promise<BundledFood[]> {
  const words = normaliseForSearch(query).split(' ').filter(Boolean);
  if (words.length === 0 || normaliseForSearch(query).length < BUNDLE_MIN_CHARS) return [];
  // normaliseForSearch leaves only [a-z0-9 ], so a word can't contain LIKE wildcards.
  const rows = await db.getAllAsync<BundleRow>(
    `SELECT fdc_id, name, short_name, search, kcal, protein, carbs, fat, fiber, servings FROM foods
     WHERE ${words.map(() => 'search LIKE ?').join(' AND ')} ORDER BY length(name) LIMIT ${CANDIDATES}`,
    words.map((w) => `%${w}%`),
  );
  return rankBundleRows(rows, query).slice(0, limit).map(toFood);
}

let opening: Promise<Pick<Db, 'getAllAsync'> | null> | null = null;
let current: Pick<Db, 'getAllAsync'> | null = null;

/** True once the bundle has opened: live USDA search then leaves generic foods to it. */
export const bundleOpen = () => current != null;

async function open(): Promise<Pick<Db, 'getAllAsync'>> {
  // A static require, so Metro bundles the asset; lazy, so tests and the first screens never load it.
  const assetId = require('../../../assets/foods-usda-2026-10.db') as number;
  await importDatabaseFromAssetAsync(BUNDLE_FILE, { assetId }); // copies once; later launches find the file
  const db = await openDatabaseAsync(BUNDLE_FILE);
  await removeOldBundles();
  return db;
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

/**
 * Opens the bundle on first use (not at launch) and returns it, or null if it can't be opened.
 * A failure is logged once and remembered, so every search doesn't retry.
 */
export function openBundle(): Promise<Pick<Db, 'getAllAsync'> | null> {
  opening ??= open().then(
    (db) => (current = db),
    (e) => {
      console.warn('USDA bundle unavailable, falling back to online search', e);
      return null;
    },
  );
  return opening;
}

/** Test hook: forget the opened bundle. */
export function resetBundle() {
  opening = null;
  current = null;
}
