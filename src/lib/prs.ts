/**
 * Personal records, derived on read and never stored: editing or deleting a past workout
 * recalculates them for free, and nothing can go stale.
 *
 * Which sets count: completed sets that aren't warm-ups (drop, rest-pause and myo mini-sets do
 * count). Loads are compared in kg and shown in the unit the record set was logged in.
 *
 * Records by exercise:
 * - Loaded lifts (load type total / per_hand): heaviest weight, best estimated 1RM (Epley, 1–12
 *   reps only: above 12 the estimate is junk), best set volume, and rep PRs (best weight for at
 *   least N reps).
 * - Bodyweight moves (bodyweight_plus, or logged as bodyweight reps): most reps, most added
 *   weight, and rep PRs on the added weight. Body weight itself is left out on purpose: with it,
 *   gaining weight on a bulk would hand out "PRs" for lifting nothing more.
 * - Assisted: least assistance for at least N reps (N = 1 is "least assistance"), for the same
 *   reason.
 * - Duration: longest. Distance + duration: longest distance, best pace.
 * - Per-side sets keep separate records for each side.
 *
 * Rules: a record must be strictly better than every earlier set (ties don't count; the first
 * time holds it). A PR badge also needs an earlier value to beat, so an exercise's first
 * session (the baseline) never shows badges, and neither does the first set to qualify for a
 * record (first ever 12-rep set, first e1RM).
 */
import type { LoadType, LogType, TrackMode } from '@/db/types';
import { trackMode } from '@/lib/exercise';
import { formatDuration } from '@/lib/dates';
import { countsAsWork, isPerSide, type LoadSet } from '@/lib/load';
import { carryTo, carryUnitFor, formatNumber, kgForDisplay, type WeightUnit } from '@/lib/units';

/** A completed set with the workout it belongs to, as the history query returns it. */
export interface PrSet extends LoadSet {
  id: string;
  workout_id: string;
  started_at: string;
  input_unit: WeightUnit | null;
  duration_s: number | null;
  distance_m: number | null;
}

export interface PrExercise {
  log_type: LogType;
  load_type: LoadType;
  track_mode?: TrackMode | null;
}

export type RecordKind =
  | 'e1rm'
  | 'heaviest'
  | 'volume'
  | 'rep'
  | 'reps'
  | 'added'
  | 'assist'
  | 'duration'
  | 'distance'
  | 'carry'
  | 'pace';

export type PrSide = 'L' | 'R' | null;

export interface PrRecord {
  kind: RecordKind;
  /** Rep count for 'rep' and 'assist' (at least this many reps); null otherwise. */
  n: number | null;
  side: PrSide;
  /** kg for loads, reps, seconds, metres, or seconds per km for pace. */
  value: number;
  set: PrSet;
  /** Rep PRs on a bodyweight move: the value is added weight (0 = body weight alone). */
  addedOnly?: boolean;
}

/** Records by key (see recordKey). */
export type Bests = Map<string, PrRecord>;

export interface PrHit {
  record: PrRecord;
  /** The record it beat. */
  previous: PrRecord;
}

/** Rep counts for rep PRs (and the Records table). */
export const REP_COUNTS = [1, 3, 5, 8, 10, 12] as const;
/** Epley is only trusted up to here. */
export const E1RM_MAX_REPS = 12;

const LOWER_IS_BETTER: ReadonlySet<RecordKind> = new Set(['assist', 'pace']);
/** Loads within this many kg are the same load (220.5 lb vs 100 kg is not a PR). */
const EPSILON = 0.001;

export function recordKey(r: Pick<PrRecord, 'kind' | 'n' | 'side'>): string {
  return `${r.kind}|${r.n ?? ''}|${r.side ?? ''}`;
}

/** Epley estimate; a single is its own 1RM. Null above 12 reps. */
export function e1rm(loadKg: number, reps: number): number | null {
  if (reps < 1 || reps > E1RM_MAX_REPS || loadKg <= 0) return null;
  return reps === 1 ? loadKg : loadKg * (1 + reps / 30);
}

export function isBetter(kind: RecordKind, value: number, than: number): boolean {
  return LOWER_IS_BETTER.has(kind) ? value < than - EPSILON : value > than + EPSILON;
}

function isBodyweightLike(ex: PrExercise): boolean {
  return ex.log_type === 'bodyweight_reps' || ex.load_type === 'bodyweight_plus';
}

/** Every record value one set offers. */
export function candidates(ex: PrExercise, set: PrSet): PrRecord[] {
  if (!countsAsWork(set)) return [];
  const out: PrRecord[] = [];
  const add = (kind: RecordKind, value: number, side: PrSide = null, n: number | null = null, addedOnly = false) =>
    out.push({ kind, n, side, value, set, ...(addedOnly ? { addedOnly } : {}) });

  if (ex.log_type === 'duration') {
    if (set.duration_s != null && set.duration_s > 0) add('duration', set.duration_s);
    return out;
  }
  if (ex.log_type === 'weight_duration') {
    const mode = trackMode(ex);
    if (mode !== 'duration') {
      // Measured by distance: the heaviest load carried over a distance, and the longest distance. Time is shown, not ranked.
      if (set.distance_m != null && set.distance_m > 0) {
        add('carry', set.distance_m);
        if (set.weight_kg != null && set.weight_kg > 0) add('heaviest', set.weight_kg);
      }
      return out;
    }
    // A carry or hold counts once it lasted any time: heaviest load, and longest time at any load.
    if (set.duration_s != null && set.duration_s > 0) {
      add('duration', set.duration_s);
      if (set.weight_kg != null && set.weight_kg > 0) add('heaviest', set.weight_kg);
    }
    return out;
  }
  if (ex.log_type === 'distance_duration') {
    const d = set.distance_m ?? 0;
    const t = set.duration_s ?? 0;
    if (d > 0) add('distance', d);
    if (d > 0 && t > 0) add('pace', t / (d / 1000));
    return out;
  }

  const sides: [PrSide, number | null, number | null][] = isPerSide(set)
    ? [
        ['L', set.reps_left, set.weight_kg],
        ['R', set.reps_right, set.right_weight_kg ?? set.weight_kg],
      ]
    : [[null, set.reps, set.weight_kg]];

  for (const [side, reps, typed] of sides) {
    if (reps == null || reps < 1) continue;
    const repCounts = REP_COUNTS.filter((n) => reps >= n);
    if (ex.load_type === 'assisted') {
      const assist = Math.max(0, typed ?? 0);
      for (const n of repCounts) add('assist', assist, side, n);
      continue;
    }
    if (isBodyweightLike(ex)) {
      const added = Math.max(0, typed ?? 0);
      add('reps', reps, side);
      if (added > 0) add('added', added, side);
      for (const n of repCounts) add('rep', added, side, n, true);
      continue;
    }
    if (typed == null || typed <= 0) continue;
    add('heaviest', typed, side);
    const est = e1rm(typed, reps);
    if (est != null) add('e1rm', est, side);
    add('volume', typed * reps * (ex.load_type === 'per_hand' ? 2 : 1), side);
    for (const n of repCounts) add('rep', typed, side, n);
  }
  return out;
}

/** Folds sets into the bests, in order (the first to reach a value keeps it). Mutates `bests`. */
function absorb(ex: PrExercise, sets: readonly PrSet[], bests: Bests): void {
  for (const set of sets) {
    for (const c of candidates(ex, set)) {
      const key = recordKey(c);
      const cur = bests.get(key);
      if (!cur || isBetter(c.kind, c.value, cur.value)) bests.set(key, c);
    }
  }
}

/** The current records from a history of sets, oldest first. */
export function bestsFor(ex: PrExercise, history: readonly PrSet[]): Bests {
  const bests: Bests = new Map();
  absorb(ex, history, bests);
  return bests;
}

/**
 * Which sets in one workout beat an earlier record. Each record goes to the workout's best set
 * for it only (a 100 then a 102.5 badges the 102.5), and a record with no earlier value is a
 * baseline, not a PR. For rep PRs only the highest rep count per set is kept (100 × 8 is an
 * "8-rep PR", not also a 3- and 5-rep one).
 */
export function prsInWorkout(ex: PrExercise, workoutSets: readonly PrSet[], prior: Bests): Map<string, PrHit[]> {
  const today = bestsFor(ex, workoutSets);
  const bySet = new Map<string, PrHit[]>();
  for (const [key, record] of today) {
    const previous = prior.get(key);
    if (!previous || !isBetter(record.kind, record.value, previous.value)) continue;
    if (record.kind === 'rep' && record.n === 1) continue; // the same as heaviest / added
    const list = bySet.get(record.set.id) ?? [];
    list.push({ record, previous });
    bySet.set(record.set.id, list);
  }
  for (const [id, hits] of bySet) bySet.set(id, collapseRepHits(hits).sort(byPriority));
  return bySet;
}

/** Keeps the highest-N 'rep' and 'assist' hit per side. */
function collapseRepHits(hits: PrHit[]): PrHit[] {
  const top = new Map<string, PrHit>();
  const rest: PrHit[] = [];
  for (const h of hits) {
    const { kind, n, side } = h.record;
    if (kind !== 'rep' && kind !== 'assist') {
      rest.push(h);
      continue;
    }
    const k = `${kind}|${side ?? ''}`;
    const cur = top.get(k);
    if (!cur || (n ?? 0) > (cur.record.n ?? 0)) top.set(k, h);
  }
  return [...rest, ...top.values()];
}

const PRIORITY: RecordKind[] = ['e1rm', 'heaviest', 'added', 'assist', 'rep', 'reps', 'volume', 'carry', 'distance', 'pace', 'duration'];
function byPriority(a: PrHit, b: PrHit): number {
  return PRIORITY.indexOf(a.record.kind) - PRIORITY.indexOf(b.record.kind) || (a.record.side ?? '').localeCompare(b.record.side ?? '');
}

/**
 * PRs for every workout in a history (oldest first), each judged against everything before it.
 * Used for list counts, where loading each workout's history separately would be slow.
 */
export function prsByWorkout(ex: PrExercise, history: readonly PrSet[]): Map<string, Map<string, PrHit[]>> {
  const out = new Map<string, Map<string, PrHit[]>>();
  const bests: Bests = new Map();
  let i = 0;
  while (i < history.length) {
    const wid = history[i].workout_id;
    let j = i;
    while (j < history.length && history[j].workout_id === wid) j++;
    const sets = history.slice(i, j);
    const hits = prsInWorkout(ex, sets, bests);
    if (hits.size > 0) out.set(wid, hits);
    absorb(ex, sets, bests);
    i = j;
  }
  return out;
}

export function countHits(hits: Map<string, PrHit[]>): number {
  let n = 0;
  for (const list of hits.values()) n += list.length;
  return n;
}

/* ───────── Wording ───────── */

/** The unit a record is shown in: the one its set was logged in. */
export function recordUnit(r: PrRecord, fallback: WeightUnit): WeightUnit {
  return r.set.input_unit ?? fallback;
}

/** The value alone: "102.5 kg", "+20 kg", "15 reps", "1:30", "5 km", "5:10 /km". */
export function formatRecordValue(r: PrRecord, unit: WeightUnit): string {
  const w = (kg: number) => `${formatNumber(kgForDisplay(kg, unit))} ${unit}`;
  switch (r.kind) {
    case 'e1rm':
    case 'heaviest':
    case 'volume':
      return w(r.value);
    case 'rep':
      if (!r.addedOnly) return w(r.value);
      return r.value > 0 ? `BW +${w(r.value)}` : 'BW';
    case 'added':
      return `+${w(r.value)}`;
    case 'assist':
      return r.value > 0 ? w(r.value) : 'none';
    case 'reps':
      return `${r.value} ${r.value === 1 ? 'rep' : 'reps'}`;
    case 'duration':
      return formatDuration(r.value);
    case 'carry':
      return `${formatNumber(carryTo(r.value, carryUnitFor(unit)), 1)} ${carryUnitFor(unit)}`;
    case 'distance':
      return unit === 'kg' ? `${formatNumber(r.value / 1000, 2)} km` : `${formatNumber(r.value / 1609.344, 2)} mi`;
    case 'pace': {
      const perUnit = unit === 'kg' ? r.value : r.value * 1.609344;
      return `${formatDuration(perUnit)} /${unit === 'kg' ? 'km' : 'mi'}`;
    }
  }
}

const SIDE_NAME: Record<'L' | 'R', string> = { L: 'left', R: 'right' };

/** "est. 1RM", "8-rep best", "least assistance (8+ reps)", with the side if per side. */
export function recordLabel(r: Pick<PrRecord, 'kind' | 'n' | 'side'>): string {
  const base = (() => {
    switch (r.kind) {
      case 'e1rm':
        return 'est. 1RM';
      case 'heaviest':
        return 'heaviest';
      case 'volume':
        return 'best set volume';
      case 'rep':
        return `${r.n}-rep best`;
      case 'reps':
        return 'most reps';
      case 'added':
        return 'most added weight';
      case 'assist':
        return r.n === 1 ? 'least assistance' : `least assistance (${r.n}+ reps)`;
      case 'duration':
        return 'longest';
      case 'carry':
        return 'longest carry';
      case 'distance':
        return 'longest distance';
      case 'pace':
        return 'best pace';
    }
  })();
  return r.side ? `${base}, ${SIDE_NAME[r.side]}` : base;
}

/** Short badge for a set row: "🏆 est. 1RM". */
export function badgeText(hits: readonly PrHit[]): string {
  if (hits.length === 0) return '';
  const first = recordLabel(hits[0].record);
  return `🏆 ${first.charAt(0).toUpperCase()}${first.slice(1)}${hits.length > 1 ? ` +${hits.length - 1}` : ''}`;
}

/** "new est. 1RM 102 kg (was 98 kg)", in the new record's unit. */
export function describeHit(h: PrHit, fallback: WeightUnit): string {
  const unit = recordUnit(h.record, fallback);
  return `new ${recordLabel(h.record)} ${formatRecordValue(h.record, unit)} (was ${formatRecordValue(h.previous, unit)})`;
}
