/**
 * Builds assets/foods-usda-<release>.db: USDA Foundation + SR Legacy foods for offline search.
 *   npx tsx scripts/build-food-db.mts [foundationZipUrl] [srZipUrl]
 * Downloads the FoodData Central bulk JSON into scripts/.cache (git-ignored), converts every food
 * with the app's own converter (usdaToFood) and writes the database with node:sqlite. Commit the
 * .db. When USDA publishes a new Foundation release, change FOUNDATION below and rerun; delete the
 * old .db (the app removes stale copies from the phone by itself).
 * Field names verified in src/lib/foodSources/bundleBuild.ts.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import { writeBundle } from '../src/lib/foodSources/bundleBuild.ts';
import type { UsdaFood } from '../src/lib/foodSources/usda.ts';

const BASE = 'https://fdc.nal.usda.gov/fdc-datasets/';
const FOUNDATION = process.argv[2] ?? 'FoodData_Central_foundation_food_json_2026-10-29.zip';
const SR_LEGACY = process.argv[3] ?? 'FoodData_Central_sr_legacy_food_json_2018-04.zip';
const CACHE = fileURLToPath(new URL('./.cache/', import.meta.url));
const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));

async function load(zip: string, key: string): Promise<UsdaFood[]> {
  mkdirSync(CACHE, { recursive: true });
  const dir = `${CACHE}x_${zip.replace(/\.zip$/, '')}`;
  if (!existsSync(dir)) {
    const res = await fetch(BASE + zip);
    if (!res.ok) throw new Error(`${zip}: HTTP ${res.status}`);
    const file = `${CACHE}${zip}`;
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    mkdirSync(dir, { recursive: true });
    // bsdtar (Windows 10+, macOS, most Linux) reads zips
    execFileSync('tar', ['-xf', file, '-C', dir]);
  }
  const json = readdirSync(dir).find((f) => f.endsWith('.json'));
  if (!json) throw new Error(`no .json in ${dir}`);
  const data = JSON.parse(readFileSync(`${dir}/${json}`, 'utf8')) as Record<string, UsdaFood[]>;
  const foods = data[key];
  if (!Array.isArray(foods)) throw new Error(`${zip}: no "${key}" array (found ${Object.keys(data).join(', ')})`);
  return foods;
}

const release = FOUNDATION.match(/(\d{4}-\d{2})-\d{2}\.zip$/)?.[1] ?? 'unknown';
const foods = [...(await load(FOUNDATION, 'FoundationFoods')), ...(await load(SR_LEGACY, 'SRLegacyFoods'))];

for (const f of readdirSync(ASSETS)) {
  if (/^foods-usda-.*\.db$/.test(f)) rmSync(`${ASSETS}${f}`);
}
const out = `${ASSETS}foods-usda-${release}.db`;
const db = new DatabaseSync(out);
const { written, dropped } = writeBundle(db, foods, { release });
db.exec('VACUUM');
db.close();
console.log(`${out}\n${foods.length} foods read, ${written} written, ${dropped} dropped (no usable kcal), ${(statSync(out).size / 1e6).toFixed(2)} MB`);
