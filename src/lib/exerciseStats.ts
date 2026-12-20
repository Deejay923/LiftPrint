/**
 * An exercise's history by session, for the exercise page: each session's best set, and the
 * per-session values the Records chart plots. Built on the PR engine (prs.ts), so loads, sides
 * and bodyweight rules are the same as for records.
 */
import { formatDuration } from '@/lib/dates';
import { trackMode } from '@/lib/exercise';
import { countsAsWork, setVolumeKg } from '@/lib/load';
import { bestsFor, type PrExercise, type PrRecord, type PrSet, type RecordKind } from '@/lib/prs';
import { carryTo, carryUnitFor, formatNumber, kgForDisplay, M_PER_MI, type WeightUnit } from '@/lib/units';

export interface Session<S extends PrSet = PrSet> {
  workoutId: string;
  startedAt: string;
  sets: S[];
}

/** Groups a history (oldest first, as exerciseHistory returns it) into sessions, oldest first. */
export function groupSessions<S extends PrSet>(history: readonly S[]): Session<S>[] {
  const out: Session<S>[] = [];
  for (const s of history) {
    const last = out[out.length - 1];
    if (last && last.workoutId === s.workout_id) last.sets.push(s);
    else out.push({ workoutId: s.workout_id, startedAt: s.started_at, sets: [s] });
  }
  return out;
}

export type ChartMetric = 'e1rm' | 'heaviest' | 'volume' | 'reps' | 'added' | 'assist' | 'duration' | 'distance' | 'carry' | 'pace';

export const METRIC_LABEL: Record<ChartMetric, string> = {
  e1rm: 'Est. 1RM',
  heaviest: 'Heaviest',
  volume: 'Volume',
  reps: 'Most reps',
  added: 'Added weight',
  assist: 'Assistance',
  duration: 'Time',
  distance: 'Distance',
  carry: 'Distance',
  pace: 'Pace',
};

/** What can be charted for this exercise, the default first. */
export function chartMetrics(ex: PrExercise): ChartMetric[] {
  if (ex.log_type === 'duration') return ['duration'];
  if (ex.log_type === 'weight_duration') return trackMode(ex) === 'duration' ? ['heaviest', 'duration'] : ['heaviest', 'carry'];
  if (ex.log_type === 'distance_duration') return ['distance', 'pace'];
  if (ex.load_type === 'assisted') return ['assist'];
  if (ex.log_type === 'bodyweight_reps' || ex.load_type === 'bodyweight_plus') return ['reps', 'added'];
  return ['e1rm', 'heaviest', 'volume'];
}

/** Lower is better for these (shown with an inverted note, not an inverted axis). */
export const LOWER_IS_BETTER: ReadonlySet<ChartMetric> = new Set(['assist', 'pace']);

/**
 * One session's value for a metric, or null if it has none (e.g. no set within 12 reps for an
 * e1RM). Volume is the session total for the exercise. For per-side sets the weaker side counts:
 * a chart that follows the stronger side hides the gap you're trying to close.
 */
export function sessionValue(ex: PrExercise, sets: readonly PrSet[], metric: ChartMetric): number | null {
  if (metric === 'volume') {
    const v = sets.filter((s) => countsAsWork(s)).reduce((sum, s) => sum + setVolumeKg(s, ex.load_type), 0);
    return v > 0 ? v : null;
  }
  const kind: RecordKind = metric;
  const values: { side: string; value: number }[] = [];
  for (const r of bestsFor(ex, sets).values()) {
    if (r.kind !== kind) continue;
    if (kind === 'assist' && r.n !== 1) continue;
    values.push({ side: r.side ?? '', value: r.value });
  }
  if (values.length === 0) return null;
  const lower = LOWER_IS_BETTER.has(metric);
  // Weaker side: the worse of the sides' bests.
  return values.reduce((w, v) => (lower ? Math.max(w, v.value) : Math.min(w, v.value)), lower ? -Infinity : Infinity);
}

export interface SeriesPoint {
  x: number;
  y: number;
  workoutId: string;
}

export function seriesFor(ex: PrExercise, sessions: readonly Session[], metric: ChartMetric): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (const s of sessions) {
    const v = sessionValue(ex, s.sets, metric);
    if (v != null) out.push({ x: new Date(s.startedAt).getTime(), y: v, workoutId: s.workoutId });
  }
  return out;
}

/** A metric value in display units: kg loads → unit, distances → km/mi, pace → s per km/mi. */
export function displayMetric(metric: ChartMetric, value: number, unit: WeightUnit): number {
  switch (metric) {
    case 'e1rm':
    case 'heaviest':
    case 'volume':
    case 'added':
    case 'assist':
      return kgForDisplay(value, unit);
    case 'carry':
      return carryTo(value, carryUnitFor(unit));
    case 'distance':
      return unit === 'kg' ? value / 1000 : value / M_PER_MI;
    case 'pace':
      return unit === 'kg' ? value : value * (M_PER_MI / 1000);
    default:
      return value;
  }
}

/** Formats a display-unit value from displayMetric. */
export function formatMetric(metric: ChartMetric, displayValue: number, unit: WeightUnit, withUnit = true): string {
  const u = (s: string) => (withUnit ? ` ${s}` : '');
  switch (metric) {
    case 'e1rm':
    case 'heaviest':
    case 'added':
    case 'assist':
      return `${formatNumber(displayValue, 1)}${u(unit)}`;
    case 'volume':
      return `${formatNumber(Math.round(displayValue), 0)}${u(unit)}`;
    case 'reps':
      return `${formatNumber(displayValue, 1)}${u('reps')}`;
    case 'duration':
    case 'pace':
      return `${formatDuration(Math.round(displayValue))}${metric === 'pace' ? u(unit === 'kg' ? '/km' : '/mi') : ''}`;
    case 'carry':
      return `${formatNumber(displayValue, 1)}${u(carryUnitFor(unit))}`;
    case 'distance':
      return `${formatNumber(displayValue, 2)}${u(unit === 'kg' ? 'km' : 'mi')}`;
  }
}

/**
 * The set that best sums up a session, for the History list: highest e1RM (else heaviest) for
 * loaded lifts, most reps for bodyweight, least assistance, longest time or distance.
 */
export function bestSetOf<S extends PrSet>(ex: PrExercise, sets: readonly S[]): S | null {
  const order: RecordKind[] = ['e1rm', 'heaviest', 'added', 'reps', 'assist', 'carry', 'distance', 'duration'];
  const bests = [...bestsFor(ex, sets).values()];
  for (const kind of order) {
    const pick = bests.filter((r) => r.kind === kind && (kind !== 'assist' || r.n === 1)).sort(byValue(kind))[0];
    if (pick) return pick.set as S;
  }
  return null;
}

function byValue(kind: RecordKind) {
  const lower = kind === 'assist' || kind === 'pace';
  return (a: PrRecord, b: PrRecord) => (lower ? a.value - b.value : b.value - a.value);
}
