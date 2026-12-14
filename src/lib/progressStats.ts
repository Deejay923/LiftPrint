/**
 * Pure maths behind the Progress tab (stage 7b): date buckets, nutrition averages, hard sets per
 * muscle, weekly volume and the weight series. No React, no database, so it is easy to test.
 *
 * Conventions (plan E1–E8):
 * - Weeks start on the user's `weekStart` setting (0 = Sunday, 1 = Monday).
 * - A hard set is a set that `countsAsWork` (completed, not a warm-up): a drop or rest-pause set
 *   counts as 1. Cardio and distance/duration exercises are left out. A primary muscle gets 1 per set,
 *   each secondary muscle 0.5.
 */
import type { Goals } from '@/db/goals';
import type { LoadType } from '@/db/types';
import type { Point } from '@/lib/chart';
import { addDays, daysBetween, parseLocalDate, startOfWeek, toLocalDate } from '@/lib/dates';
import { countsAsWork, setVolumeKg, type LoadSet } from '@/lib/load';
import { fromKg, type WeightUnit } from '@/lib/units';

export type BucketMode = 'week' | 'month';

/** "All" turns monthly once the range is longer than this many weeks. */
export const MAX_WEEKLY_BUCKETS = 53;

/** The first day of the bucket a date belongs to ('YYYY-MM-DD'). */
export function bucketKey(date: string, mode: BucketMode, weekStart: number): string {
  return mode === 'week' ? startOfWeek(date, weekStart) : `${date.slice(0, 7)}-01`;
}

function nextBucket(key: string, mode: BucketMode): string {
  if (mode === 'week') return addDays(key, 7);
  const [y, m] = key.split('-').map(Number);
  return toLocalDate(new Date(y, m, 1)); // month index m is already "next month" (m is 1-based)
}

/** The last day of a bucket ('YYYY-MM-DD'). */
export function bucketEnd(key: string, mode: BucketMode): string {
  return addDays(nextBucket(key, mode), -1);
}

/** Every bucket key from the one holding `from` to the one holding `to`, empty ones included. */
export function buckets(from: string, to: string, mode: BucketMode, weekStart: number): string[] {
  const out: string[] = [];
  const last = bucketKey(to, mode, weekStart);
  let k = bucketKey(from, mode, weekStart);
  while (k <= last) {
    out.push(k);
    k = nextBucket(k, mode);
  }
  return out;
}

/** Weekly while the range fits in 53 weeks, monthly beyond that (E4). */
export function bucketMode(from: string, to: string): BucketMode {
  return daysBetween(from, to) / 7 <= MAX_WEEKLY_BUCKETS ? 'week' : 'month';
}

/** "7 Dec" for a week, "Dec 2026" for a month. */
export function bucketLabel(key: string, mode: BucketMode): string {
  const d = parseLocalDate(key);
  return mode === 'week'
    ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    : d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

/* ───────── Nutrition ───────── */

export interface NutritionDay {
  date: string;
  kcal: number;
  protein: number;
  entries: number;
}

export interface NutritionBucket {
  key: string;
  /** Days that count towards the averages (see countsAsLogged). */
  loggedDays: number;
  avgKcal: number | null;
  avgProtein: number | null;
  goalKcal: number | null;
  goalProtein: number | null;
  /** Every day in the bucket with an entry, counted or not, oldest first (for the Days list). */
  days: NutritionDay[];
}

/** A day under this share of its calorie goal is "partly logged": shown, but not averaged. */
export const MIN_LOGGED_SHARE = 0.25;

export type DayStatus = 'logged' | 'partial' | 'today';

/**
 * Whether a day with food counts towards the averages. Today doesn't (it isn't over: 659 kcal at
 * 4 pm isn't under-eating), and neither does a day with only a coffee on it.
 */
export function dayStatus(day: Pick<NutritionDay, 'date' | 'kcal'>, goal: Goals | undefined, today: string): DayStatus {
  if (day.date >= today) return 'today';
  if (goal && goal.kcal > 0 && day.kcal < MIN_LOGGED_SHARE * goal.kcal) return 'partial';
  return 'logged';
}

/**
 * Averages per logged day, per bucket (only days dayStatus calls 'logged'). The goal shown is the
 * average of each logged day's own goal, since the goal can change mid-week. A bucket with no
 * logged day has null averages (a gap, not a zero).
 */
export function weeklyNutrition(
  days: readonly NutritionDay[],
  goals: Readonly<Record<string, Goals>>,
  mode: BucketMode,
  weekStart: number,
  from: string,
  to: string,
  today: string = to,
): NutritionBucket[] {
  const byKey = new Map<string, NutritionDay[]>();
  for (const d of days) {
    if (d.entries < 1 || d.date < from || d.date > to) continue;
    const k = bucketKey(d.date, mode, weekStart);
    const list = byKey.get(k);
    if (list) list.push(d);
    else byKey.set(k, [d]);
  }
  return buckets(from, to, mode, weekStart).map((key) => {
    const all = (byKey.get(key) ?? []).sort((a, b) => a.date.localeCompare(b.date));
    const list = all.filter((d) => dayStatus(d, goals[d.date], today) === 'logged');
    const n = list.length;
    if (n === 0) {
      return { key, loggedDays: 0, avgKcal: null, avgProtein: null, goalKcal: null, goalProtein: null, days: all };
    }
    let kcal = 0;
    let protein = 0;
    let gk = 0;
    let gp = 0;
    let gn = 0;
    for (const d of list) {
      kcal += d.kcal;
      protein += d.protein;
      const g = goals[d.date];
      if (g) {
        gk += g.kcal;
        gp += g.protein;
        gn++;
      }
    }
    return {
      key,
      loggedDays: n,
      avgKcal: kcal / n,
      avgProtein: protein / n,
      goalKcal: gn > 0 ? gk / gn : null,
      goalProtein: gn > 0 ? gp / gn : null,
      days: all,
    };
  });
}

/* ───────── Training ───────── */

/** A completed set joined with its exercise, as `trainingSets` returns it. */
export interface TrainingSet extends LoadSet {
  /** The workout's local date. */
  date: string;
  primary_muscle: string;
  /** JSON array of muscle ids. */
  secondary_muscles: string;
  log_type: string;
  load_type: LoadType;
}

function parseSecondary(json: string): string[] {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter((m): m is string => typeof m === 'string') : [];
  } catch {
    return [];
  }
}

/** Cardio and distance/duration exercises don't have "hard sets". */
function isStrengthSet(s: TrainingSet): boolean {
  return s.log_type !== 'distance_duration' && s.primary_muscle !== 'cardio';
}

/** Hard sets per muscle: 1 for the primary muscle, 0.5 for each secondary (a muscle counts once per set). */
export function hardSetsByMuscle(sets: readonly TrainingSet[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sets) {
    if (!countsAsWork(s) || !isStrengthSet(s)) continue;
    out[s.primary_muscle] = (out[s.primary_muscle] ?? 0) + 1;
    for (const m of new Set(parseSecondary(s.secondary_muscles))) {
      if (m === s.primary_muscle || m === 'cardio') continue;
      out[m] = (out[m] ?? 0) + 0.5;
    }
  }
  return out;
}

export interface MuscleRow {
  muscle: string;
  thisWeek: number;
  avgPerWeek: number;
}

/**
 * One row per muscle with sets in the range: this week's hard sets and the average per week over
 * the whole range (empty weeks count; the divisor is days / 7, at least 1). Sorted by this week, then the
 * average, then name.
 */
export function muscleTable(
  sets: readonly TrainingSet[],
  thisWeekStart: string,
  rangeFrom: string,
  rangeTo: string,
  weekStart: number,
): MuscleRow[] {
  const inRangeSets = sets.filter((s) => s.date >= rangeFrom && s.date <= rangeTo);
  const total = hardSetsByMuscle(inRangeSets);
  const week = hardSetsByMuscle(inRangeSets.filter((s) => s.date >= thisWeekStart));
  // Exact days / 7, not whole week buckets, so a range that starts or ends mid-week isn't diluted.
  const weeks = Math.max(1, (daysBetween(rangeFrom, rangeTo) + 1) / 7);
  return Object.keys(total)
    .map((muscle) => ({ muscle, thisWeek: week[muscle] ?? 0, avgPerWeek: total[muscle] / weeks }))
    .sort((a, b) => b.thisWeek - a.thisWeek || b.avgPerWeek - a.avgPerWeek || a.muscle.localeCompare(b.muscle));
}

export interface BucketValue {
  key: string;
  value: number | null;
}

/** Volume (kg) per bucket from completed non-warm-up sets; buckets without any are null. */
export function weeklyVolume(
  sets: readonly TrainingSet[],
  mode: BucketMode,
  weekStart: number,
  from: string,
  to: string,
): BucketValue[] {
  const sums = new Map<string, number>();
  for (const s of sets) {
    if (s.date < from || s.date > to) continue;
    const v = setVolumeKg(s, s.load_type);
    if (v <= 0) continue;
    const k = bucketKey(s.date, mode, weekStart);
    sums.set(k, (sums.get(k) ?? 0) + v);
  }
  return buckets(from, to, mode, weekStart).map((key) => ({ key, value: sums.get(key) ?? null }));
}

/** Finished workouts per bucket (dates are the workouts' local dates). Empty buckets are 0. */
export function workoutsPerBucket(
  dates: readonly string[],
  mode: BucketMode,
  weekStart: number,
  from: string,
  to: string,
): BucketValue[] {
  const counts = new Map<string, number>();
  for (const d of dates) {
    if (d < from || d > to) continue;
    const k = bucketKey(d, mode, weekStart);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return buckets(from, to, mode, weekStart).map((key) => ({ key, value: counts.get(key) ?? 0 }));
}

/* ───────── Weight ───────── */

/**
 * Dots (each weigh-in) and the trailing 7-day average ending at each weigh-in's date (the same
 * window as weightTrend). Values are in the unit you pass; x is local midnight in ms.
 */
export function weightSeries(
  weighIns: readonly { date: string; weight_kg: number }[],
  unit: WeightUnit = 'kg',
): { dots: Point[]; avg: Point[] } {
  const sorted = [...weighIns].sort((a, b) => a.date.localeCompare(b.date));
  const dots: Point[] = [];
  const avg: Point[] = [];
  // Sliding window: years of Health Connect history make the all-pairs version quadratic.
  let start = 0;
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) {
    const w = sorted[i];
    sum += w.weight_kg;
    const from = addDays(w.date, -6);
    while (sorted[start].date < from) sum -= sorted[start++].weight_kg;
    const x = parseLocalDate(w.date).getTime();
    dots.push({ x, y: fromKg(w.weight_kg, unit) });
    avg.push({ x, y: fromKg(sum / (i - start + 1), unit) });
  }
  return { dots, avg };
}
