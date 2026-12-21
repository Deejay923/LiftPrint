import { MUSCLE_LABEL, seedAliases, type Muscle } from '@/data/exercises';
import { SEED_VIEW, type MovementView } from '@/lib/movementView';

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
      /** The movement's name ("Row"). */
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

/** Multi-word spellings folded to one word before splitting ("pull down" → "pulldown"). */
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

/** Lower case, punctuation to spaces, synonyms applied, plurals dropped. Same for both sides. */
function tokens(text: string): string[] {
  let t = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!t) return [];
  for (const [re, to] of PHRASES) t = t.replace(re, to);
  return t.split(' ').map((w) => WORD_SYNONYMS[w] ?? stem(w));
}

/**
 * One query word and the forms it may match as: itself, and joined to the word before it, so a
 * split word still being typed ("lat pull dow") keeps matching "pulldown" before PHRASES can
 * fold it. Every form is matched as the start of a word.
 */
type Term = readonly string[];
const termsOf = (words: readonly string[]): Term[] => words.map((w, i) => (i > 0 ? [w, words[i - 1] + w] : [w]));
const hits = (toks: readonly string[], term: Term) => term.some((q) => toks.some((t) => t.startsWith(q)));
/** True when every word of `toks` starts with some query form: the query names it. */
const covers = (toks: readonly string[], terms: readonly Term[]) => toks.length > 0 && toks.every((t) => terms.some((term) => term.some((q) => t.startsWith(q))));

interface AxisValue {
  axis: string;
  value: string;
  toks: string[];
}

interface Info {
  /** Lower-cased name, for sorting. */
  sortName: string;
  /** The whole query equal to one of these (name, an alias, the movement) is an exact match. */
  exact: Set<string>;
  nameToks: string[];
  moveToks: string[];
  aliasToks: string[];
  /** Whole words only ("ab" must not pull in Abductors by label). */
  muscleToks: string[];
  /** "Both arms" / "Both legs" left out: they add nothing. */
  values: AxisValue[];
  valueToks: string[];
  movement: string | null;
}

/**
 * Keyed on the movement view, then the row object: the picker's list keeps its objects between
 * keystrokes, a reloaded list (an edited custom exercise) brings new objects, and a join or leave
 * brings a new view, so nothing goes stale.
 */
const INFO = new WeakMap<MovementView, WeakMap<SearchExercise, Info>>();

function infoOf(e: SearchExercise, view: MovementView): Info {
  let perView = INFO.get(view);
  if (!perView) {
    perView = new WeakMap();
    INFO.set(view, perView);
  }
  const cached = perView.get(e);
  if (cached) return cached;
  const found = view.wayOf(e.id);
  const way = found ? { movement: found.movement.name, values: found.way.values } : null;
  const aliases = seedAliases(e.id);
  const values = Object.entries(way?.values ?? {})
    .filter(([, v]) => !/^both\b/i.test(v))
    .map(([axis, value]) => ({ axis, value, toks: tokens(value) }));
  const canon = (s: string) => tokens(s).join(' ');
  const info: Info = {
    sortName: e.name.toLowerCase(),
    exact: new Set([canon(e.name), ...aliases.map(canon), ...(way ? [canon(way.movement)] : [])]),
    nameToks: tokens(e.name),
    moveToks: way ? tokens(way.movement) : [],
    aliasToks: aliases.flatMap(tokens),
    muscleToks: [...MUSCLE_LABEL[e.primary_muscle].split(/\s+/), ...(MUSCLE_ALIASES[e.primary_muscle] ?? [])].flatMap(tokens),
    values,
    valueToks: values.flatMap((v) => v.toks),
    movement: way?.movement ?? null,
  };
  perView.set(e, info);
  return info;
}

interface Match<E> {
  e: E;
  info: Info;
  exact: boolean;
  moveMatched: number;
  covered: boolean;
  named: number;
  aliasOnly: boolean;
}

/** Ranking rules 1-6 of the spec, in order. */
function byRank<E>(a: Match<E>, b: Match<E>): number {
  return (
    Number(b.exact) - Number(a.exact) ||
    b.moveMatched - a.moveMatched ||
    Number(b.covered) - Number(a.covered) ||
    b.named - a.named ||
    Number(a.aliasOnly) - Number(b.aliasOnly) ||
    a.info.sortName.localeCompare(b.info.sortName)
  );
}

function match<E extends SearchExercise>(e: E, words: readonly string[], terms: readonly Term[], view: MovementView): Match<E> | null {
  const info = infoOf(e, view);
  let aliasOnly = false;
  for (let i = 0; i < terms.length; i++) {
    const term = terms[i];
    if (hits(info.nameToks, term) || hits(info.moveToks, term) || hits(info.valueToks, term) || info.muscleToks.includes(words[i])) continue;
    if (!hits(info.aliasToks, term)) return null;
    aliasOnly = true;
  }
  return {
    e,
    info,
    exact: info.exact.has(words.join(' ')),
    moveMatched: terms.filter((term) => hits(info.moveToks, term)).length,
    covered: covers(info.moveToks, terms),
    named: info.values.filter((v) => covers(v.toks, terms)).length,
    aliasOnly,
  };
}

function ranked<E extends SearchExercise>(all: readonly E[], words: readonly string[], view: MovementView): Match<E>[] {
  const terms = termsOf(words);
  const out: Match<E>[] = [];
  for (const e of all) {
    const m = match(e, words, terms, view);
    if (m) out.push(m);
  }
  return out.sort(byRank);
}

/**
 * Every exercise in `all` that the query matches, best first (see the spec in
 * __tests__/exerciseSearchSpec.test.ts for matching and ranking). An empty query matches nothing.
 * `view` says which movement each exercise is a way of (built-ins only by default; screens pass
 * the view with joined custom exercises).
 */
export function rankExercises<E extends SearchExercise>(all: readonly E[], query: string, view: MovementView = SEED_VIEW): E[] {
  const words = tokens(query);
  return words.length ? ranked(all, words, view).map((m) => m.e) : [];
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
 * `view`: as in rankExercises.
 */
export function exerciseListRows<E extends SearchExercise>(
  all: readonly E[],
  query: string,
  lastDone: ReadonlyMap<string, number> = new Map(),
  view: MovementView = SEED_VIEW,
): ExerciseListRow<E>[] {
  const words = tokens(query);
  const terms = termsOf(words);
  const searching = words.length > 0;
  const items: { e: E; info: Info }[] = searching ? ranked(all, words, view) : all.map((e) => ({ e, info: infoOf(e, view) }));

  const waysInAll = new Map<string, number>();
  for (const e of all) {
    const m = infoOf(e, view).movement;
    if (m) waysInAll.set(m, (waysInAll.get(m) ?? 0) + 1);
  }
  const byMovement = new Map<string, { e: E; info: Info }[]>();
  for (const it of items) {
    const m = it.info.movement;
    if (!m) continue;
    const group = byMovement.get(m);
    if (group) group.push(it);
    else byMovement.set(m, [it]);
  }

  const rows: { shown: string; row: ExerciseListRow<E> }[] = [];
  for (const it of items) {
    const m = it.info.movement;
    const group = m ? byMovement.get(m) : undefined;
    if (!m || !group || group.length < 2) {
      rows.push({ shown: it.info.sortName, row: { kind: 'exercise', exercise: it.e } });
      continue;
    }
    if (group[0] !== it) continue; // the movement row sits at its best (first) way
    const preset: Record<string, string> = {};
    for (const v of it.info.values) {
      const shared = group.every((g) => g.info.values.some((x) => x.axis === v.axis && x.value === v.value));
      if (shared && covers(v.toks, terms)) preset[v.axis] = v.value;
    }
    const ways = group.map((g) => g.e);
    rows.push({
      shown: m.toLowerCase(),
      row: { kind: 'movement', name: m, ways, scoped: group.length < waysInAll.get(m)!, preset, last: lastOf(ways, lastDone) },
    });
  }
  if (!searching) rows.sort((a, b) => a.shown.localeCompare(b.shown));
  return rows.map((r) => r.row);
}
