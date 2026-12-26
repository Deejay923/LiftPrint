import { MUSCLE_LABEL, seedAliases, type Muscle } from '@/data/exercises';
import { SEED_VIEW, type MovementView } from '@/lib/movementView';
import { mostRecent } from '@/lib/wayChooser';

/** Extra words that mean a muscle, on top of its label ("core" finds both abs and obliques). */
const MUSCLE_ALIASES: Partial<Record<Muscle, string[]>> = {
  abs: ['ab', 'abs', 'abdominal', 'core'],
  obliques: ['oblique', 'core'],
  shoulders: ['delt', 'deltoid'],
  chest: ['pec'],
  lats: ['back', 'lat'],
  traps: ['back', 'trap'],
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
      /** The movement's permanent id ("row"): the row's key. */
      id: string;
      /** The movement's name ("Row"). */
      name: string;
      /** The movement's ways in `all` that the query matched (every way in `all` with no query). */
      ways: E[];
      /** Total ways of this movement in `all` (for "10 of 23 ways" on preset-less scoped rows). */
      total: number;
      /** True when the query left out some of the movement's ways that are in `all`. */
      scoped: boolean;
      /** Axis values named by the query that every non-alias-only matching way shares: the chooser opens with them set. */
      preset: Readonly<Record<string, string>>;
      /** The most recently done of `ways` (from lastDone), for the quick-add +; null if none done. */
      last: E | null;
    };

// ───────── Search engine (spec: __tests__/exerciseSearchSpec.test.ts) ─────────

/** Multi-word spellings folded before splitting ("pull down" → "pulldown"). Runs after stemming, so patterns must use stemmed words. */
const PHRASES: [RegExp, string][] = [
  [/\bpull down\b/g, 'pulldown'],
  [/\btriceps? pulldown\b/g, 'tricep pushdown'],
  [/\b(?:push down|press down|pressdown)\b/g, 'pushdown'],
  [/\be z\b/g, 'ez'],
  [/\brdl\b/g, 'romanian deadlift'],
  [/\bohp\b/g, 'overhead press'],
  [/\boh\b/g, 'overhead'],
  [/\bbss\b/g, 'bulgarian split squat'],
  [/\bcgbp\b/g, 'close grip bench press'],
  [/\bside delt\b/g, 'lateral raise'],
  [/\bhammer strength\b/g, 'plate loaded'],
  [/\barsenal\b/g, 'plate loaded'],
];

const WORD_SYNONYMS: Record<string, string> = {
  single: 'one',
  '1': 'one',
  unilateral: 'one',
  sa: 'one',
  db: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  dl: 'deadlift',
  dumbell: 'dumbbell',
  flye: 'fly',
  flyes: 'fly',
  flies: 'fly',
};

const IRREGULAR_STEMS: Record<string, string> = {
  ups: 'up',
  calves: 'calf',
  dls: 'dl',
  kbs: 'kb',
  dbs: 'db',
  bbs: 'bb',
};

/** Axis-value filler words that don't need to be typed to name a multi-word value ("smith" → "Smith machine"). */
const FILLER = new Set(['machine', 'bar', 'loaded', 'arm', 'leg']);

/** Drop a plural s / es ("raises" → "raise", "crunches" → "crunch"); irregular plurals handled first. */
function stem(w: string): string {
  if (IRREGULAR_STEMS[w]) return IRREGULAR_STEMS[w];
  if (w.length <= 3 || !w.endsWith('s') || w.endsWith('ss') || w.endsWith('us')) return w;
  if (/(?:ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
  return w.slice(0, -1);
}

function rawWords(text: string): string[] {
  const t = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return t ? t.split(' ') : [];
}

/** Lower case, punctuation to spaces, plurals dropped, phrases folded, synonyms applied. Same for both sides. */
function tokens(text: string): string[] {
  const raw = rawWords(text);
  if (!raw.length) return [];
  let s = raw.map((w) => (WORD_SYNONYMS[w] ? w : stem(w))).join(' ');
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  return s.split(' ').map((w) => WORD_SYNONYMS[w] ?? stem(w));
}

function unique(list: readonly string[]): string[] {
  return [...new Set(list)];
}

/** Exercise-side search tokens for one field: canonical tokens, pre-synonym raw/stemmed words, and adjacent canonical pairs joined. */
function fieldIndex(text: string): { toks: string[]; idx: string[] } {
  const raw = rawWords(text);
  const toks = tokens(text);
  const out = [...toks];
  for (const w of raw) {
    out.push(w);
    const st = stem(w);
    if (st !== w) out.push(st);
  }
  for (let i = 0; i < toks.length - 1; i++) out.push(toks[i] + toks[i + 1]);
  return { toks, idx: unique(out) };
}

/** Order-independent canonical token key for exact matches. */
const exactKey = (toks: readonly string[]): string => [...toks].sort().join(' ');

interface Term {
  /** Primary forms (canonical, plus raw when word count didn't change). */
  forms: readonly string[];
  /** Adjacent query words joined ("lat pull dow" → "pulldow", "t bar" → "tbar"). */
  joined: readonly string[];
  /** True for a 1-letter non-final query word: must match a whole word (or be consumed by the next term's joined form). */
  whole: boolean;
}

function queryTerms(query: string): { words: string[]; terms: Term[] } {
  const words = tokens(query);
  const raws = rawWords(query);
  const aligned = raws.length === words.length;
  const terms: Term[] = words.map((w, i) => {
    const raw = aligned ? raws[i] : undefined;
    const forms = raw ? unique([w, raw, stem(raw)]) : [w];
    const joined: string[] = [];
    if (i > 0) {
      joined.push(words[i - 1] + w);
      if (aligned && raws[i - 1] + raws[i] !== words[i - 1] + w) joined.push(raws[i - 1] + raws[i]);
    }
    return { forms, joined, whole: w.length === 1 && i < words.length - 1 };
  });
  return { words, terms };
}

/** Whether `toks` matches `q` (exact when `whole` or a 1-char non-final raw form, else prefix). */
function formHits(toks: readonly string[], q: string, whole: boolean): boolean {
  return whole ? toks.includes(q) : toks.some((t) => t.startsWith(q));
}

function hitsJoined(toks: readonly string[], term: Term): boolean {
  return term.joined.some((q) => toks.some((t) => t.startsWith(q)));
}

function hits(toks: readonly string[], term: Term, next?: Term): boolean {
  if (term.forms.some((q) => formHits(toks, q, term.whole || (q.length === 1 && next != null)))) return true;
  if (hitsJoined(toks, term)) return true;
  // A 1-letter non-final word ("t" in "t ba") can also be satisfied when the next word hits via its joined form ("tba").
  if (term.whole && next && hitsJoined(toks, next)) return true;
  return false;
}

function hitsWhole(toks: readonly string[], term: Term): boolean {
  return term.forms.some((q) => toks.includes(q)) || term.joined.some((q) => toks.includes(q));
}

/** True when every word of `toks` starts with some query form (or joined form): the query names it. */
const covers = (toks: readonly string[], terms: readonly Term[]) =>
  toks.length > 0 && toks.every((t) => terms.some((term) => term.forms.some((q) => t.startsWith(q)) || term.joined.some((q) => t.startsWith(q))));

/** True when the query covers every non-filler token of an axis value (or all tokens if all are filler). */
function namesValue(toks: readonly string[], terms: readonly Term[]): boolean {
  const core = toks.filter((t) => !FILLER.has(t));
  return covers(core.length ? core : toks, terms);
}

interface AxisValue {
  axis: string;
  value: string;
  toks: string[];
  idx: string[];
}

interface Info {
  /** Lower-cased name, for sorting. */
  sortName: string;
  /** Canonical multiset keys that count as an exact match (name, bare name without "(...)", aliases, movement). */
  exact: Set<string>;
  nameToks: string[];
  nameIdx: string[];
  moveToks: string[];
  moveIdx: string[];
  aliasIdx: string[];
  /** Whole words only ("ab" must not pull in Abductors by label). */
  muscleToks: string[];
  /** "Both arms" / "Both legs" left out: they add nothing. */
  values: AxisValue[];
  valueToks: string[];
  valueIdx: string[];
  movement: { id: string; name: string } | null;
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
  const movement = found ? { id: found.movement.id, name: found.movement.name } : null;
  const aliases = seedAliases(e.id);
  const nameF = fieldIndex(e.name);
  const bareName = e.name.replace(/\s*\([^)]*\)\s*$/, '').trim();
  const bareToks = bareName && bareName !== e.name ? tokens(bareName) : [];
  const moveF = movement ? fieldIndex(movement.name) : { toks: [], idx: [] };
  const aliasFields = aliases.map(fieldIndex);
  const values: AxisValue[] = Object.entries(found?.way.values ?? {})
    .filter(([, v]) => !/^both\b/i.test(v))
    .map(([axis, value]) => {
      const f = fieldIndex(value);
      return { axis, value, toks: f.toks, idx: f.idx };
    });

  const exact = new Set<string>();
  if (nameF.toks.length) exact.add(exactKey(nameF.toks));
  if (bareToks.length) exact.add(exactKey(bareToks));
  for (const af of aliasFields) if (af.toks.length) exact.add(exactKey(af.toks));
  if (moveF.toks.length) exact.add(exactKey(moveF.toks));

  const info: Info = {
    sortName: e.name.toLowerCase(),
    exact,
    nameToks: nameF.toks,
    nameIdx: nameF.idx,
    moveToks: moveF.toks,
    moveIdx: moveF.idx,
    aliasIdx: unique(aliasFields.flatMap((af) => af.idx)),
    muscleToks: unique([...MUSCLE_LABEL[e.primary_muscle].split(/\s+/), ...(MUSCLE_ALIASES[e.primary_muscle] ?? [])].flatMap(tokens)),
    values,
    valueToks: unique(values.flatMap((v) => v.toks)),
    valueIdx: unique(values.flatMap((v) => v.idx)),
    movement,
  };
  perView.set(e, info);
  return info;
}

interface RankKey {
  exact: boolean;
  wholeHit: number;
  moveWhole: number;
  moveMatched: number;
  covered: boolean;
  named: number;
  weakOnly: number;
  aliasOnly: boolean;
}

interface Match<E> extends RankKey {
  e: E;
  info: Info;
}

/** Ranking rules (excluding the final name tie-break so rows can tie-break on their shown name). */
function byRankKey(a: RankKey, b: RankKey): number {
  return (
    Number(b.exact) - Number(a.exact) ||
    b.wholeHit - a.wholeHit ||
    b.moveWhole - a.moveWhole ||
    b.moveMatched - a.moveMatched ||
    Number(b.covered) - Number(a.covered) ||
    b.named - a.named ||
    a.weakOnly - b.weakOnly ||
    Number(a.aliasOnly) - Number(b.aliasOnly)
  );
}

function byRank<E>(a: Match<E>, b: Match<E>): number {
  return byRankKey(a, b) || a.info.sortName.localeCompare(b.info.sortName);
}

function match<E extends SearchExercise>(
  e: E,
  words: readonly string[],
  terms: readonly Term[],
  qKey: string,
  view: MovementView,
): Match<E> | null {
  const info = infoOf(e, view);
  let aliasOnly = false;
  let wholeHit = 0;
  let moveWhole = 0;
  let moveMatched = 0;
  let weakOnly = 0;

  for (let i = 0; i < terms.length; i++) {
    const term = terms[i];
    const next = terms[i + 1];
    const inName = hits(info.nameIdx, term, next);
    const inMove = hits(info.moveIdx, term, next);
    const inVal = hits(info.valueIdx, term, next);
    const inMuscle = info.muscleToks.includes(words[i]);
    const inAlias = !inName && !inMove && !inVal && !inMuscle && hits(info.aliasIdx, term, next);

    if (!inName && !inMove && !inVal && !inMuscle && !inAlias) return null;
    if (inAlias) aliasOnly = true;
    if (inMove) moveMatched++;
    if (hitsWhole(info.moveToks, term)) moveWhole++;
    if (hitsWhole(info.nameToks, term) || hitsWhole(info.moveToks, term) || hitsWhole(info.valueToks, term) || inMuscle) wholeHit++;
    if (inVal && !inName && !inMove && !inMuscle) weakOnly++;
  }

  return {
    e,
    info,
    exact: info.exact.has(qKey),
    wholeHit,
    moveWhole,
    moveMatched,
    covered: covers(info.moveToks, terms),
    named: info.values.filter((v) => namesValue(v.toks, terms)).length,
    weakOnly,
    aliasOnly,
  };
}

function ranked<E extends SearchExercise>(all: readonly E[], words: readonly string[], terms: readonly Term[], view: MovementView): Match<E>[] {
  const qKey = exactKey(words);
  const out: Match<E>[] = [];
  for (const e of all) {
    const m = match(e, words, terms, qKey, view);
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
  const { words, terms } = queryTerms(query);
  return words.length ? ranked(all, words, terms, view).map((m) => m.e) : [];
}

function sharedPreset(group: readonly { info: Info; aliasOnly?: boolean }[], terms: readonly Term[]): Record<string, string> {
  if (terms.length === 0 || group.length === 0) return {};
  const nonAlias = group.filter((g) => !g.aliasOnly);
  const pool = nonAlias.length ? nonAlias : group;
  const preset: Record<string, string> = {};
  for (const v of pool[0].info.values) {
    const shared = pool.every((g) => g.info.values.some((x) => x.axis === v.axis && x.value === v.value));
    if (shared && namesValue(v.toks, terms)) preset[v.axis] = v.value;
  }
  return preset;
}

/**
 * The list rows for the picker and library. `all` is already narrowed by the muscle-group chip.
 * No query: every exercise, a movement with 2+ ways in `all` as one full movement row, sorted by
 * the row's shown name. With a query: the matches in rank order, grouped per movement (one way
 * left → that exercise alone; more → a movement row at its best way's place).
 * `lastDone` maps exercise id → when it was last done (any increasing number, e.g. ms).
 * `view`: as in rankExercises.
 */
export function exerciseListRows<E extends SearchExercise>(
  all: readonly E[],
  query: string,
  lastDone: ReadonlyMap<string, number> = new Map(),
  view: MovementView = SEED_VIEW,
): ExerciseListRow<E>[] {
  const { words, terms } = queryTerms(query);
  const searching = words.length > 0;
  const items: (Match<E> | { e: E; info: Info })[] = searching
    ? ranked(all, words, terms, view)
    : all.map((e) => ({ e, info: infoOf(e, view) }));

  const waysInAll = new Map<string, number>();
  for (const e of all) {
    const m = infoOf(e, view).movement;
    if (m) waysInAll.set(m.id, (waysInAll.get(m.id) ?? 0) + 1);
  }
  const byMovement = new Map<string, (Match<E> | { e: E; info: Info })[]>();
  for (const it of items) {
    const m = it.info.movement;
    if (!m) continue;
    const group = byMovement.get(m.id);
    if (group) group.push(it);
    else byMovement.set(m.id, [it]);
  }

  const rows: { shown: string; rank?: RankKey; row: ExerciseListRow<E> }[] = [];
  const emitted = new Set<string>();

  for (const it of items) {
    const m = it.info.movement;
    const group = m ? byMovement.get(m.id) : undefined;
    if (!m || !group || group.length < 2) {
      rows.push({
        shown: it.info.sortName,
        rank: searching ? (it as Match<E>) : undefined,
        row: { kind: 'exercise', exercise: it.e },
      });
      continue;
    }
    if (emitted.has(m.id)) continue;
    emitted.add(m.id);

    const total = waysInAll.get(m.id)!;
    const ways = group.map((g) => g.e);
    rows.push({
      shown: m.name.toLowerCase(),
      rank: searching ? (group[0] as Match<E>) : undefined,
      row: {
        kind: 'movement',
        id: m.id,
        name: m.name,
        ways,
        total,
        scoped: group.length < total,
        preset: searching ? sharedPreset(group as Match<E>[], terms) : {},
        last: mostRecent(ways, lastDone),
      },
    });
  }

  if (searching) {
    rows.sort((a, b) => byRankKey(a.rank!, b.rank!) || a.shown.localeCompare(b.shown));
  } else {
    rows.sort((a, b) => a.shown.localeCompare(b.shown));
  }
  return rows.map((r) => r.row);
}
