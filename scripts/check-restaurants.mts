/**
 * Validates data/restaurants: chains.json, every <slug>.csv (columns, categories, 4/4/9 calories check,
 * duplicates, chain present in chains.json). The bundle build runs the same checks.
 *   npx tsx scripts/check-restaurants.mts
 */
import { assembleRestaurants } from '../src/lib/restaurants/build.ts';

import { loadChains, loadOfficial } from './restaurants/load.mts';

const chains = loadChains();
const official = loadOfficial();
const a = assembleRestaurants({ chains, official, menustat: [] });
for (const p of a.problems) console.error(p);
const counts = chains
  .filter((c) => c.status === 'official')
  .map((c) => `${c.slug}: ${a.rows.filter((r) => r.chain === c.slug).length}`);
console.log(`${chains.length} chains, ${official.size} CSV files${counts.length ? `\n${counts.join(', ')}` : ''}`);
if (a.problems.length > 0) {
  console.error(`${a.problems.length} problem(s)`);
  process.exit(1);
}
console.log('OK');
