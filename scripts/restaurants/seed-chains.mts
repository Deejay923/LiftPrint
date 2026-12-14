/**
 * One-off: writes the first data/restaurants/chains.json (every MenuStat chain plus the plan's chains
 * that MenuStat lacks), all `menustat-only` or `unavailable`. After that, chains.json is edited by hand
 * (or by the per-chain scripts); rerunning this overwrites it, so it refuses if the file exists.
 *   npx tsx scripts/restaurants/seed-chains.mts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseRecords } from '../../src/lib/restaurants/csv.ts';
import { slugify } from '../../src/lib/restaurants/validate.ts';
import type { ChainEntry } from '../../src/lib/restaurants/types.ts';

const OUT = fileURLToPath(new URL('../../data/restaurants/chains.json', import.meta.url));
const CSV = fileURLToPath(new URL('../.cache/restaurants/menustat/menustat.csv', import.meta.url));
if (existsSync(OUT)) throw new Error(`${OUT} exists; edit it by hand`);

/** MenuStat name → display name (when it differs), aliases people type. */
const SHAPE: Record<string, { name?: string; aliases?: string[] }> = {
  "McDonald's": { aliases: ['mcd', 'mcds', 'mickey d', 'mickey ds', 'maccas'] },
  'Chick-Fil-A': { name: 'Chick-fil-A', aliases: ['cfa', 'chickfila', 'chick fil a'] },
  'Taco Bell': { aliases: ['tb', 'tbell'] },
  'Burger King': { aliases: ['bk'] },
  Sonic: { aliases: ['sonic drive in'] },
  Starbucks: { aliases: ['sbux', 'bucks'] },
  "Checker's Drive-In/Rallys": { name: "Checkers", aliases: ['checkers', 'rallys', "rally's", 'checkers rallys'] },
  'Panda Express': { aliases: ['panda'] },
  Chipotle: { aliases: ['chipotle mexican grill'] },
  Qdoba: { aliases: ['qdoba mexican eats'] },
  Subway: { aliases: ['subs'] },
  Dominos: { name: "Domino's", aliases: ['dominos'] },
  'Pizza Hut': { aliases: ['ph'] },
  'Panera Bread': { name: 'Panera Bread', aliases: ['panera'] },
  "Chili's": { aliases: ['chilis'] },
  "TGI Friday's": { aliases: ['fridays', 'tgi fridays', 'tgif'] },
  'Outback Steakhouse': { name: 'Outback Steakhouse', aliases: ['outback'] },
  'LongHorn Steakhouse': { aliases: ['longhorn'] },
  "Wendy's": { aliases: ['wendys'] },
  "Dunkin' Donuts": { name: "Dunkin'", aliases: ['dunkin', 'dunkin donuts', 'dd'] },
  "Popeyes": { aliases: ["popeye's"] },
  KFC: { aliases: ['kentucky fried chicken'] },
  "Arby's": { aliases: ['arbys'] },
  'Jack in the Box': { aliases: ['jitb'] },
  Whataburger: { aliases: ['whata'] },
  'Dairy Queen': { aliases: ['dq'] },
  'Five Guys': { aliases: ['5 guys'] },
  Wingstop: {},
  "Jersey Mike's Subs": { name: "Jersey Mike's", aliases: ['jersey mikes', 'jm'] },
  "Jimmy John's": { aliases: ['jimmy johns', 'jj'] },
  'Little Caesars': { aliases: ['little caesar', 'lc'] },
  "Papa John's": { aliases: ['papa johns'] },
  "Culver's": { aliases: ['culvers'] },
  "Zaxby's": { aliases: ['zaxbys'] },
  'In-N-Out Burger': { name: 'In-N-Out', aliases: ['in n out', 'innout'] },
  'Tim Hortons': { aliases: ['timmys', 'tims'] },
  'Krispy Kreme': { aliases: ['kk'] },
  'Olive Garden': { aliases: ['og'] },
  "Applebee's": { aliases: ['applebees'] },
  "IHOP": {},
  "Denny's": { aliases: ['dennys'] },
  'Red Robin': {},
  "Moe's Southwest Grill": { name: "Moe's Southwest Grill", aliases: ['moes'] },
  'Del Taco': {},
  Bojangles: { aliases: ["bojangles'", 'bo'] },
  'Firehouse Subs': { aliases: ['firehouse'] },
  'Carl\'s Jr.': { name: "Carl's Jr.", aliases: ['carls jr', 'carls'] },
  "Hardee's": { aliases: ['hardees'] },
  "BJ's Restaurant & Brewhouse": { name: "BJ's Restaurant & Brewhouse", aliases: ['bjs'] },
  'Casey\'s General Store': { name: "Casey's", aliases: ['caseys'] },
  "Steak 'N Shake": { name: "Steak 'n Shake", aliases: ['steak n shake', 'steak and shake'] },
  'Jamba Juice': { aliases: ['jamba'] },
  "McAlister's Deli": { name: "McAlister's Deli", aliases: ['mcalisters'] },
  'PF Chang\'s': { name: "PF Chang's", aliases: ['pf changs', 'pfchangs', 'pf chang'] },
  'Einstein Bros': { aliases: ['einstein bagels', 'einstein'] },
  "Marco's Pizza": { aliases: ['marcos'] },
  'Round Table Pizza': { aliases: ['round table'] },
  "Papa Murphy's": { aliases: ['papa murphys'] },
  'Boston Market': { aliases: ['boston chicken'] },
  "Church's Chicken": { aliases: ['churchs'] },
  "Famous Dave's": { aliases: ['famous daves'] },
  "Dickey's Barbeque Pit": { aliases: ['dickeys'] },
  "Carrabba's Italian Grill": { aliases: ['carrabbas'] },
  "O'Charley's": { aliases: ['ocharleys'] },
  "Joe's Crab Shack": { aliases: ['joes crab shack'] },
  "Jason's Deli": { aliases: ['jasons deli'] },
  "Auntie Anne's": { aliases: ['auntie annes'] },
  "Captain D's": { aliases: ['captain ds'] },
  "Long John Silver's": { aliases: ['long john silvers', 'ljs'] },
  'White Castle': {},
  "Ci Ci's Pizza": { aliases: ['cicis'] },
  "Friendly's": { aliases: ['friendlys'] },
  "Frisch's Big Boy": { aliases: ['frischs', 'big boy'] },
  'Romano\'s Macaroni Grill': { aliases: ['macaroni grill'] },
  'Chuck E. Cheese': { aliases: ['chuck e cheese', 'chuckecheese'] },
  'Baskin Robbins': { aliases: ['baskin', 'br'] },
  '7 Eleven': { name: '7-Eleven', aliases: ['7 eleven', 'seven eleven', '7 11', '7-11'] },
};

/** Chains the plan lists that MenuStat doesn't cover. */
const EXTRA: { name: string; aliases?: string[]; notes?: string }[] = [
  { name: "Texas Roadhouse", aliases: ['roadhouse'] },
  { name: "Raising Cane's", aliases: ['canes', 'raising canes'] },
  { name: 'Shake Shack', aliases: ['shack'] },
  { name: 'Cava' },
  { name: 'Sweetgreen', aliases: ['sg'] },
  { name: 'Dutch Bros', aliases: ['dutch bros coffee', 'dutch'] },
  { name: 'Cracker Barrel' },
  { name: 'The Cheesecake Factory', aliases: ['cheesecake factory'] },
  { name: 'Buffalo Wild Wings', aliases: ['bww', 'bdubs', 'b dubs'] },
  { name: 'Tropical Smoothie Cafe', aliases: ['tropical smoothie'] },
  { name: 'honeygrow', aliases: ['honey grow'] },
  { name: "Bubbakoo's Burritos", aliases: ['bubbakoos', 'bubbakoo'] },
  { name: "Naz's Halal", aliases: ['nazs halal', 'naz halal', 'nazs'] },
];

const { records } = parseRecords(readFileSync(CSV, 'utf8'));
const names = [...new Set(records.filter((r) => r.Year === '2018').map((r) => r.restaurant))].sort();
const chains: ChainEntry[] = names.map((ms) => {
  const shape = SHAPE[ms] ?? {};
  const name = shape.name ?? ms;
  return { slug: slugify(name), name, aliases: shape.aliases ?? [], menustat: ms, status: 'menustat-only' };
});
for (const x of EXTRA) {
  chains.push({
    slug: slugify(x.name), name: x.name, aliases: x.aliases ?? [], menustat: null, status: 'unavailable',
    notes: 'Not in MenuStat 2018; official data not collected yet.',
  });
}
chains.sort((a, b) => a.slug.localeCompare(b.slug));
writeFileSync(OUT, JSON.stringify(chains, null, 2) + '\n');
console.log(`${chains.length} chains → ${OUT}`);
