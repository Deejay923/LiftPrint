/**
 * The weekly score (stage 7d, plan H1-H9). Pure: src/db/weeklyScore.ts gathers the inputs.
 * Each row counts days up to a weekly target and is either hit or not at the end of the week;
 * a missed day never takes anything away. Active calories are never an input.
 */
import type { Goals } from '@/db/goals';
import { addDays, daysBetween, startOfWeek } from '@/lib/dates';
import { dayStatus, type NutritionDay } from '@/lib/progressStats';
import type { GoalType } from '@/lib/tdee';
import type { WeightTrend } from '@/lib/weight';

export const SCORE_ROWS = ['kcal', 'protein', 'logging', 'workouts', 'weighIns'] as const;
export type ScoreRow = (typeof SCORE_ROWS)[number];

export const ROW_LABEL: Record<ScoreRow, string> = {
  kcal: 'Calories',
  protein: 'Protein',
  logging: 'Logging',
  workouts: 'Workouts',
  weighIns: 'Weigh-ins',
};

/** The test id suffix of each row (`week-row-<id>`). */
export const ROW_ID: Record<ScoreRow, string> = {
  kcal: 'kcal',
  protein: 'protein',
  logging: 'logging',
  workouts: 'workouts',
  weighIns: 'weighins',
};

/** What counts as "on" for one day (code constants, not settings). */
export const KCAL_TOLERANCE_PCT = 15;
export const PROTEIN_MIN_PCT = 90;

export interface WeeklyTargets {
  kcal: number;
  protein: number;
  logging: number;
  /** null = Auto (the program's size, else 3). */
  workouts: number | null;
  weighIns: number;
}

/**
 * Logging is off by default: every Calories day is a logged day, so with both on a good food day
 * ticks two rows, and someone who only trains loses three rows to food instead of two.
 */
export const DEFAULT_WEEKLY_TARGETS: WeeklyTargets = { kcal: 4, protein: 4, logging: 0, workouts: null, weighIns: 2 };

/** Workouts target when there's no program to count. */
export const AUTO_WORKOUTS_FALLBACK = 3;

/**
 * Fills missing or invalid keys (an old backup, a hand-edited value) from the defaults, key by key.
 * Every row off can't be set in the app (canTurnOff), so it's treated as invalid too.
 */
export function mergeWeeklyTargets(raw: unknown): WeeklyTargets {
  const out: WeeklyTargets = { ...DEFAULT_WEEKLY_TARGETS };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const valid = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 7;
  for (const k of ['kcal', 'protein', 'logging', 'weighIns'] as const) {
    if (valid(r[k])) out[k] = r[k];
  }
  if (r.workouts === null || valid(r.workouts)) out.workouts = r.workouts ?? null;
  return SCORE_ROWS.some((k) => out[k] !== 0) ? out : { ...DEFAULT_WEEKLY_TARGETS };
}

/** The workouts target: a number overrides; Auto is the program's size (1-7), else 3. */
export function resolveWorkoutTarget(setting: number | null, programSize: number): number {
  if (setting != null) return setting;
  if (programSize > 0) return Math.min(7, Math.max(1, programSize));
  return AUTO_WORKOUTS_FALLBACK;
}

export type ResolvedTargets = Record<ScoreRow, number>;

export function resolveTargets(t: WeeklyTargets, programSize: number): ResolvedTargets {
  return { ...t, workouts: resolveWorkoutTarget(t.workouts, programSize) };
}

/** Rows with a target above 0 are on; at least one must stay on. */
export function canTurnOff(t: ResolvedTargets, row: ScoreRow): boolean {
  return SCORE_ROWS.some((r) => r !== row && t[r] > 0);
}

/**
 * H5: the week holding the first data day scales each target to the days left in it,
 * `ceil(target * days / 7)`. Every other week uses the targets as they are.
 */
export function weekTargets(targets: ResolvedTargets, weekKey: string, firstDataDay: string | null): ResolvedTargets {
  if (firstDataDay == null || firstDataDay < weekKey || firstDataDay > addDays(weekKey, 6)) return targets;
  const days = 7 - daysBetween(weekKey, firstDataDay);
  const out = { ...targets };
  for (const r of SCORE_ROWS) out[r] = Math.ceil((targets[r] * days) / 7);
  return out;
}

export interface ScoreInput {
  /** Per-day food totals (days with entries). */
  days: readonly NutritionDay[];
  /** Each day's own goals (goal_history). */
  goals: Readonly<Record<string, Goals>>;
  /** Local dates with a finished workout that has at least one completed set (repeats fine). */
  trainingDates: readonly string[];
  /** Local dates with a weigh-in (app or Health Connect). */
  weighInDates: readonly string[];
  /** The earliest food / workout / weigh-in day, null with no data at all. */
  firstDataDay: string | null;
}

export interface RowScore {
  row: ScoreRow;
  count: number;
  target: number;
  hit: boolean;
  /** The dates in the week that counted, oldest first (count = days.length). */
  days: string[];
}

export interface WeekScore {
  weekKey: string;
  rows: RowScore[];
  hitCount: number;
  /** The rows that are on (the "of N"). */
  total: number;
}

/** A day's food counts when it's over (H3) and has at least 25% of its calorie goal (H2). */
function loggedDays(input: ScoreInput, from: string, to: string, today: string): NutritionDay[] {
  return input.days.filter(
    (d) => d.entries > 0 && d.date >= from && d.date <= to && dayStatus(d, input.goals[d.date], today) === 'logged',
  );
}

export function scoreWeek(
  input: ScoreInput,
  weekKey: string,
  today: string,
  targets: ResolvedTargets,
): WeekScore {
  const end = addDays(weekKey, 6);
  const t = weekTargets(targets, weekKey, input.firstDataDay);
  const logged = loggedDays(input, weekKey, end, today);
  const distinct = (dates: readonly string[]) =>
    [...new Set(dates.filter((d) => d >= weekKey && d <= end && d <= today))].sort();
  const foodDays = (keep: (d: NutritionDay) => boolean) =>
    distinct(logged.filter(keep).map((d) => d.date));

  const days: Record<ScoreRow, string[]> = {
    logging: foodDays(() => true),
    kcal: foodDays((d) => {
      const g = input.goals[d.date];
      return g != null && Math.abs(d.kcal - g.kcal) * 100 <= g.kcal * KCAL_TOLERANCE_PCT;
    }),
    protein: foodDays((d) => {
      const g = input.goals[d.date];
      return g != null && d.protein * 100 >= g.protein * PROTEIN_MIN_PCT;
    }),
    workouts: distinct(input.trainingDates),
    weighIns: distinct(input.weighInDates),
  };

  const rows: RowScore[] = [];
  for (const row of SCORE_ROWS) {
    if (t[row] <= 0) continue;
    const count = days[row].length;
    rows.push({ row, count, target: t[row], hit: count >= t[row], days: days[row] });
  }
  return { weekKey, rows, hitCount: rows.filter((r) => r.hit).length, total: rows.length };
}

/** How many weeks the Progress section lists: this one plus the 8 before. */
export const SCORE_WEEKS = 9;

export interface WeekScores {
  /** Newest first. The first entry is the current week. */
  weeks: WeekScore[];
  /** The best finished week (most rows hit, the latest on a tie); null if none hit anything or there's only one to compare. */
  bestWeek: string | null;
}

/** The current week and up to 8 before it, none earlier than the week holding the first data day (H5). */
export function scoreWeeks(
  input: ScoreInput,
  today: string,
  weekStart: number,
  targets: ResolvedTargets,
): WeekScores {
  const thisWeek = startOfWeek(today, weekStart);
  const firstWeek = input.firstDataDay ? startOfWeek(input.firstDataDay, weekStart) : thisWeek;
  const weeks: WeekScore[] = [];
  for (let i = 0; i < SCORE_WEEKS; i++) {
    const key = addDays(thisWeek, -7 * i);
    if (key < firstWeek) break;
    weeks.push(scoreWeek(input, key, today, targets));
  }
  const finished = weeks.filter((w) => w.weekKey !== thisWeek);
  let best: WeekScore | null = null;
  if (finished.length > 1) {
    for (const w of finished) {
      if (w.hitCount === 0) continue;
      if (best == null || w.hitCount > best.hitCount) best = w; // newest first, so a tie keeps the latest
    }
  }
  return { weeks, bestWeek: best?.weekKey ?? null };
}

/* ───────── weight direction (H6): information, never scored ───────── */

/** Pace below this can't be told apart from noise in 10 days of scale data. */
export const MIN_RESOLVABLE_PACE_KG = 0.25;
/** The two trend windows are centred 10.5 days apart. */
const TREND_SPAN_WEEKS = 1.5;
const FLAT_KG_PER_WEEK = 0.1;
const MAINTAIN_BAND_KG_PER_WEEK = 0.25;

export function weightDirection(trend: WeightTrend, goal: GoalType | null, paceKgPerWeek: number | null): string | null {
  if (goal == null) return null;
  if (trend.kind === 'not-enough') return 'Not enough weigh-ins for a direction yet';
  const rate = trend.deltaKg / TREND_SPAN_WEEKS;

  if (goal === 'maintain' || goal === 'recomp') {
    if (Math.abs(rate) <= MAINTAIN_BAND_KG_PER_WEEK) return 'Steady';
    return rate > 0 ? 'Drifting up' : 'Drifting down';
  }

  const pace = Math.abs(paceKgPerWeek ?? 0);
  if (pace < MIN_RESOLVABLE_PACE_KG) {
    if (Math.abs(rate) < FLAT_KG_PER_WEEK) return 'Trending flat';
    return rate > 0 ? 'Trending up' : 'Trending down';
  }
  const ratio = (goal === 'lose' ? -rate : rate) / pace;
  if (ratio < 0) return 'Going the other way';
  if (ratio < 0.5) return 'Slower than planned';
  if (ratio <= 1.5) return 'On track';
  return 'Faster than planned';
}
