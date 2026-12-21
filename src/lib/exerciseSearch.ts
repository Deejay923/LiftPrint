import { MOVEMENTS, MUSCLE_LABEL, seedAliases, seedExerciseId, type Muscle } from '@/data/exercises';
import { matchesSearch } from '@/lib/search';

/** Extra words that mean a muscle, on top of its label ("core" finds both abs and obliques). */
const MUSCLE_ALIASES: Partial<Record<Muscle, string[]>> = {
  abs: ['ab', 'abs', 'abdominal', 'core'],
  obliques: ['oblique', 'core'],
};

/** What the search needs from an exercise row (ExerciseRow has it; tests pass bare objects). */
export interface SearchExercise {
  id: string;
  name: string;
  primary_muscle: Muscle;
}

/**
 * One row of the picker / library list. A movement row stands for several ways of one movement
 * ("Row · 23 ways"); its ways are never also listed as exercise rows.
 */
export type ExerciseListRow<E extends SearchExercise> =
  | { kind: 'exercise'; exercise: E }
  | {
      kind: 'movement';
      /** The movement's name, as in MOVEMENTS ("Row"). */
      name: string;
      /** The movement's ways in `all` that the query matched (every way in `all` with no query). */
      ways: E[];
      /** True when the query left out some of the movement's ways that are in `all`. */
      scoped: boolean;
      /** Axis values the query named that every way in `ways` has: the chooser opens with them set. */
      preset: Readonly<Record<string, string>>;
      /** The most recently done of `ways` (from lastDone), for the quick-add +; null if none done. */
      last: E | null;
    };

// ───────── Search engine (spec: __tests__/exerciseSearchSpec.test.ts) ─────────

const PHRASES: [RegExp, string][] = [
  [/\bpull down\b/g, 'pulldown'],
  [/\b(?:push down|press down|pressdown)\b/g, 'pushdown'],
  [/\be z\b/g, 'ez'],
  [/\brdl\b/g, 'romanian deadlift'],
  [/\bohp\b/g, 'overhead press'],
];
const WORD_SYNONYMS: Record<string, string> = {
  single: 'one',
  '1': 'one',
  unilateral: 'one',
  db: 'dumbbell',
  bb: 'barbell',
  flye: 'fly',
  flyes: 'fly',
  flies: 'fly',
};

/** Drop a plural s / es ("raises" → "raise", "crunches" → "crunch"); short words and "press" stay. */
function stem(w: string): string {
  if (w.length <= 3 || !w.endsWith('s') || w.endsWith('ss') || w.endsWith('us')) return w;
  if (/(?:ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
  return w.slice(0, -1);
}

/** Lower case, punctuation to spaces, phrase and word synonyms applied, plurals dropped. */
function tokens(text: string): string[] {
  let t = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  for (const [re, to] of PHRASES) t = t.replace(re, to);
  return t
    .split(' ')
    .filter(Boolean)
    .map((w) => WORD_SYNONYMS[w] ?? stem(WORD_SYNONYMS[w] ?? w));
}

const canon = (text: string) => tokens(text).join(' ');

const WAY_OF = new Map<string, { movement: string; values: Record<string, string> }>();
const MOVEMENT_SIZE = new Map<string, number>();
for (const m of MOVEMENTS) {
  MOVEMENT_SIZE.set(m.name, m.options.length);
  for (const o of m.options) WAY_OF.set(seedExerciseId(o.slug), { movement: m.name, values: o.values });
}

interface Info {
  name: string;
  canonName: string;
  canonAliases: string[];
  canonMovement: string;
  nameToks: string[];
  moveToks: string[];
  aliasToks: string[];
  muscleToks: string[];
  values: { axis: string; value: string; toks: string[] }[];
  movement: string | null;
}

const INFO = new Map<string, Info>();

function infoOf(e: SearchExercise): Info {
  const key = `${e.id}|${e.name}|${e.primary_muscle}`;
  const cached = INFO.get(key);
  if (cached) return cached;
  const way = WAY_OF.get(e.id);
  const aliases = seedAliases(e.id);
  const values = way
    ? Object.entries(way.values)
        .filter(([, v]) => !/^both\b/i.test(v))
        .map(([axis, value]) => ({ axis, value, toks: tokens(value) }))
    : [];
  const info: Info = {
    name: e.name,
    canonName: canon(e.name),
    canonAliases: aliases.map(canon),
    canonMovement: way ? canon(way.movement) : '',
    nameToks: tokens(e.name),
    moveToks: way ? tokens(way.movement) : [],
    aliasToks: aliases.flatMap(tokens),
    muscleToks: [...MUSCLE_LABEL[e.primary_muscle].split(/\s+/), ...(MUSCLE_ALIASES[e.primary_muscle] ?? [])].flatMap(tokens),
    values,
    movement: way?.movement ?? null,
  };
  INFO.set(key, info);
  return info;
}

const starts = (toks: readonly string[], q: string) => toks.some((t) => t.startsWith(q));

interface Ranked<E> {
  e: E;
  info: Info;
  exact: boolean;
  moveMatched: number;
  covered: boolean;
  named: number;
  aliasOnly: boolean;
}

function rankWith<E extends SearchExercise>(all: readonly E[], query: string): Ranked<E>[] {
  const words = tokens(query);
  if (!words.length) return [];
  const q = words.join(' ');
  const out: Ranked<E>[] = [];
  for (const e of all) {
    const info = infoOf(e);
    const valueToks = info.values.flatMap((v) => v.toks);
    let matched = true;
    let needsAlias = false;
    for (const w of words) {
      const plain = starts(info.nameToks, w) || starts(info.moveToks, w) || starts(valueToks, w) || info.muscleToks.includes(w);
      if (plain) continue;
      if (starts(info.aliasToks, w)) needsAlias = true;
      else {
        matched = false;
        break;
      }
    }
    if (!matched) continue;
    out.push({
      e,
      info,
      exact: q === info.canonName || q === info.canonMovement || info.canonAliases.includes(q),
      moveMatched: words.filter((w) => starts(info.moveToks, w)).length,
      covered: info.moveToks.length > 0 && info.moveToks.every((t) => words.some((w) => t.startsWith(w))),
      named: info.values.filter((v) => v.toks.every((t) => words.some((w) => t.startsWith(w)))).length,
      aliasOnly: needsAlias,
    });
  }
  return out.sort(
    (a, b) =>
      Number(b.exact) - Number(a.exact) ||
      b.moveMatched - a.moveMatched ||
      Number(b.covered) - Number(a.covered) ||
      b.named - a.named ||
      Number(a.aliasOnly) - Number(b.aliasOnly) ||
      a.info.name.toLowerCase().localeCompare(b.info.name.toLowerCase()),
  );
}

/**
 * Every exercise in `all` that the query matches, best first (see the spec in
 * __tests__/exerciseSearchSpec.test.ts for matching and ranking). An empty query matches nothing.
 */
export function rankExercises<E extends SearchExercise>(all: readonly E[], query: string): E[] {
  return rankWith(all, query).map((r) => r.e);
}

function lastOf<E extends SearchExercise>(ways: readonly E[], lastDone: ReadonlyMap<string, number>): E | null {
  let best: E | null = null;
  let at = -Infinity;
  for (const w of ways) {
    const t = lastDone.get(w.id);
    if (t !== undefined && t > at) {
      best = w;
      at = t;
    }
  }
  return best;
}

/**
 * The list rows for the picker and library. `all` is already narrowed by the muscle-group chip.
 * No query: every exercise, a movement with 2+ ways in `all` as one full movement row, sorted by
 * the row's shown name. With a query: the matches in rankExercises order, grouped per movement
 * (one way left → that exercise alone; more → a movement row at its best way's place).
 * `lastDone` maps exercise id → when it was last done (any increasing number, e.g. ms).
 */
export function exerciseListRows<E extends SearchExercise>(
  all: readonly E[],
  query: string,
  lastDone: ReadonlyMap<string, number> = new Map(),
): ExerciseListRow<E>[] {
  const searching = tokens(query).length > 0;
  const ranked: Ranked<E>[] = searching
    ? rankWith(all, query)
    : all.map((e) => ({ e, info: infoOf(e), exact: false, moveMatched: 0, covered: false, named: 0, aliasOnly: false }));

  const byMovement = new Map<string, Ranked<E>[]>();
  for (const r of ranked) if (r.info.movement) byMovement.set(r.info.movement, [...(byMovement.get(r.info.movement) ?? []), r]);

  const words = tokens(query);
  const rows: { shown: string; row: ExerciseListRow<E> }[] = [];
  const done = new Set<string>();
  for (const r of ranked) {
    const m = r.info.movement;
    const group = m ? byMovement.get(m)! : null;
    if (!m || !group || group.length < 2) {
      rows.push({ shown: r.e.name, row: { kind: 'exercise', exercise: r.e } });
      continue;
    }
    if (done.has(m)) continue;
    done.add(m);
    const ways = group.map((g) => g.e);
    const inAll = all.filter((e) => infoOf(e).movement === m).length;
    const preset: Record<string, string> = {};
    if (searching) {
      for (const v of r.info.values) {
        const named = v.toks.every((t) => words.some((w) => t.startsWith(w)));
        if (named && group.every((g) => g.info.values.some((x) => x.axis === v.axis && x.value === v.value))) preset[v.axis] = v.value;
      }
    }
    rows.push({ shown: m, row: { kind: 'movement', name: m, ways, scoped: group.length < inAll, preset, last: lastOf(ways, lastDone) } });
  }
  return searching ? rows.map((x) => x.row) : rows.sort((a, b) => a.shown.toLowerCase().localeCompare(b.shown.toLowerCase())).map((x) => x.row);
}

/**
 * Exercise search: each word matches the name (as in matchesSearch, which stays name-only for
 * foods too) or the primary muscle. The muscle side is whole words only, so "ab" means abs and
 * doesn't also pull in every Abductors move through its label. A seed's aliases count as part of its
 * name ("hyperextension" finds Back Extension).
 */
export function matchesExercise(name: string, muscle: Muscle, query: string, aliases: readonly string[] = []): boolean {
  const named = aliases.length ? `${name} ${aliases.join(' ')}` : name;
  const words = [...MUSCLE_LABEL[muscle].toLowerCase().split(/\s+/), ...(MUSCLE_ALIASES[muscle] ?? [])];
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => words.includes(w) || matchesSearch(named, w));
}
