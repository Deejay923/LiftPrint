/**
 * Text helpers for the bundled USDA database. Shared by the build script (scripts/build-food-db.mts)
 * and the app, so the stored search text and the query are normalised the same way. Pure.
 */

/** Lowercase, punctuation → spaces, single-spaced: "Chicken, breast (raw)" → "chicken breast raw". */
export function normaliseForSearch(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Parts of the description that say nothing a person searching or logging cares about. */
const NOISE: RegExp[] = [
  /^all (classes|grades|commercial varieties|types)$/,
  /^(choice|select|prime)$/,
  /^trimmed to .*$/,
  /^separable lean (only|and fat)$/,
  /^broilers? or fryers?$/,
  /^broilers?$/,
  /^meat only$/,
  /^(boneless|skinless)$/,
  /^without salt$/,
  /^not (further )?specified$/,
  /^(usda )?commodity$/,
  /^includes .*$/,
  /^(mature seeds|fluid|fresh|solids and liquids)$/,
];

/** Cooking / form words that go last: "Chicken breast, roasted". */
const STATE =
  /^(raw|cooked|roasted|baked|boiled|braised|broiled|grilled|fried|pan-fried|stewed|steamed|microwaved|canned|frozen|dried|dry|dehydrated|toasted|drained|unprepared|prepared|fast fried|stir-fried|smoked|cured)\b/;

/** Meats read better as one phrase ("Beef round", "Chicken breast") than as a comma list. */
const JOIN_HEADS = new Set(['beef', 'pork', 'lamb', 'veal', 'chicken', 'turkey', 'duck', 'goose', 'fish', 'game meat', 'bison']);

/** Splits on commas that aren't inside parentheses. */
function topLevelParts(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((p) => p.trim()).filter(Boolean);
}

const MAX_BODY_PARTS = 4;

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * "Chicken, broilers or fryers, breast, meat only, cooked, roasted" → "Chicken breast, roasted".
 * Drops filler parts, keeps the first two meaningful parts and the cooking state. Never returns an
 * empty string: with nothing left it returns the original.
 */
export function shortName(description: string): string {
  const parts = topLevelParts(description.replace(/\s*\([^)]*\)\s*$/, '')); // trailing "(Includes foods for USDA's …)"
  if (parts.length <= 1) return description.trim();
  const kept = parts.filter((p) => !NOISE.some((re) => re.test(p.toLowerCase())));
  if (kept.length === 0) return description.trim();

  const states = kept.slice(1).filter((p) => STATE.test(p.toLowerCase()));
  const body = [kept[0], ...kept.slice(1).filter((p) => !STATE.test(p.toLowerCase()))];
  // Of the cooking words ("cooked", "roasted"), the last is the most specific.
  const state = states.length > 0 ? states[states.length - 1] : null;

  // Keep enough parts that two different cuts or products don't collapse into the same line.
  const [head, second, ...rest] = body.slice(0, MAX_BODY_PARTS);
  let name = head;
  if (second) name = JOIN_HEADS.has(head.toLowerCase()) ? `${head} ${second}` : `${head}, ${second}`;
  for (const p of rest) name += `, ${p}`;
  if (state) name += `, ${state}`;
  return capitalise(name);
}

export interface BundleRow {
  name: string;
  search: string;
  short_name: string;
}

/**
 * Orders rows that already contain every query word: names that start with the first word come
 * first (so "banana" lists "Bananas, raw" before "Chips, banana", and "Bananas, dehydrated, or
 * banana powder" isn't promoted for its second "banana"), then whole-word over prefix over
 * mid-word hits ("peas" before "peanut" before "chickpeas" for "pea"), then shorter names.
 */
export function rankBundleRows<T extends BundleRow>(rows: readonly T[], query: string): T[] {
  const q = normaliseForSearch(query).split(' ').filter(Boolean);
  const score = (r: T) => {
    const words = r.search.split(' ');
    let s = 0;
    // USDA names are plural ("Bananas, raw"): "banana" counts as a whole word there.
    for (const t of q) s += words.some((w) => w === t || w === `${t}s` || w === `${t}es`) ? 2 : words.some((w) => w.startsWith(t)) ? 1 : 0;
    return s;
  };
  return rows
    .map((r, i) => ({ r, i, s: score(r), first: q.length > 0 && r.search.startsWith(q[0]) ? 1 : 0 }))
    .sort((a, b) => b.first - a.first || b.s - a.s || a.r.short_name.length - b.r.short_name.length || a.i - b.i)
    .map((x) => x.r);
}
