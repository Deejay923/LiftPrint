/**
 * Name cleaning and ranking for the bundled USDA database. Shared by the build script
 * (scripts/build-food-db.mts) and the app. Pure.
 */
import { searchWords } from './text';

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

/** Drops a trailing note: "Oats (Includes foods for USDA's Food Distribution Program)" → "Oats". */
function withoutTrailingNote(s: string): string {
  return s.replace(/\s*\([^)]*\)\s*$/, '').trim() || s.trim();
}

/**
 * "Chicken, broilers or fryers, breast, meat only, cooked, roasted" → "Chicken breast, roasted".
 * Drops filler parts, keeps the first `maxParts` meaningful parts and the cooking state. Never
 * returns an empty string. Two foods can shorten to the same line: use distinctShortNames for a list.
 */
export function shortName(description: string, maxParts = MAX_BODY_PARTS): string {
  const base = withoutTrailingNote(description);
  const parts = topLevelParts(base);
  if (parts.length <= 1) return base;
  const kept = parts.filter((p) => !NOISE.some((re) => re.test(p.toLowerCase())));
  if (kept.length === 0) return base;

  const states = kept.slice(1).filter((p) => STATE.test(p.toLowerCase()));
  const body = [kept[0], ...kept.slice(1).filter((p) => !STATE.test(p.toLowerCase()))];
  // Of the cooking words ("cooked", "roasted"), the last is the most specific.
  const state = states.length > 0 ? states[states.length - 1] : null;

  const [head, second, ...rest] = body.slice(0, maxParts);
  let name = head;
  if (second) name = JOIN_HEADS.has(head.toLowerCase()) ? `${head} ${second}` : `${head}, ${second}`;
  for (const p of rest) name += `, ${p}`;
  if (state) name += `, ${state}`;
  return capitalise(name);
}

/**
 * Short names for a whole list, so that two different foods never share a first line. A name that
 * collides first keeps all its meaningful parts; if it still collides it shows the full description
 * ("choice" vs "select" cuts differ only in words the cleaner drops).
 */
export function distinctShortNames(descriptions: readonly string[]): string[] {
  const collisions = (names: readonly string[]) => {
    const count = new Map<string, number>();
    for (const n of names) count.set(n.toLowerCase(), (count.get(n.toLowerCase()) ?? 0) + 1);
    return (n: string) => (count.get(n.toLowerCase()) ?? 0) > 1;
  };
  const first = descriptions.map((d) => shortName(d));
  const clash1 = collisions(first);
  const second = first.map((n, i) => (clash1(n) ? shortName(descriptions[i], Infinity) : n));
  const clash2 = collisions(second);
  return second.map((n, i) => (clash2(n) ? descriptions[i].trim() : n));
}

/** "banana" and "bananas", "tomato" and "tomatoes", "berry" and "berries" are the same word here. */
function sameWord(word: string, t: string): boolean {
  if (word === t) return true;
  const [long, short] = word.length > t.length ? [word, t] : [t, word];
  return long === `${short}s` || long === `${short}es` || (short.endsWith('y') && long === `${short.slice(0, -1)}ies`);
}

export interface BundleRow {
  name: string;
  search: string;
  short_name: string;
}

/**
 * Orders rows that already contain every query word, best first:
 * 1. the food itself, not something made from it. USDA names read "Category, qualifiers", so a
 *    one-word category that is a query word ranks highest ("rice" lists "Rice, white, …" before
 *    "Rice crackers"; "chicken breast" lists "Chicken, …, breast, …" before the deli "Chicken breast,
 *    roll"; "ground beef" lists "Beef, ground, …" before "Fast foods, nachos, … ground beef"), then a
 *    category that is the whole query ("Sweet potato, baked" before "Sweet potato leaves");
 * 2. names that start with the first word ("Bananas, raw" before "Chips, banana");
 * 3. whole word over prefix over mid-word hits ("peas" before "peanut" before "chickpeas" for "pea");
 * 4. shorter names.
 */
export function rankBundleRows<T extends BundleRow>(rows: readonly T[], query: string): T[] {
  const q = searchWords(query);
  const head = (r: T) => {
    const h = searchWords(r.name.split(',')[0]);
    if (h.length === 1 && q.some((t) => sameWord(h[0], t))) return 2;
    return h.length === q.length && h.every((w, i) => sameWord(w, q[i])) ? 1 : 0;
  };
  const score = (r: T) => {
    const words = r.search.split(' ');
    let s = 0;
    for (const t of q) s += words.some((w) => sameWord(w, t)) ? 2 : words.some((w) => w.startsWith(t)) ? 1 : 0;
    return s;
  };
  if (q.length === 0) return [...rows];
  return rows
    .map((r, i) => ({ r, i, h: head(r), first: r.search.startsWith(q[0]) ? 1 : 0, s: score(r) }))
    .sort((a, b) => b.h - a.h || b.first - a.first || b.s - a.s || a.r.short_name.length - b.r.short_name.length || a.i - b.i)
    .map((x) => x.r);
}
