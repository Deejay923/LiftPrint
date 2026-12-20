/** One loader for the weekly score, shared by Today and Progress (stage 7d). Read-only. */
import { addDays, startOfWeek } from '@/lib/dates';
import { mergeTrainingDates, watchTrainingDates } from '@/lib/watchSessions';
import { defaultPaceKg } from '@/lib/tdee';
import { weightTrend } from '@/lib/weight';
import {
  SCORE_WEEKS,
  resolveTargets,
  scoreWeeks,
  weightDirection,
  type ResolvedTargets,
  type WeekScores,
} from '@/lib/weeklyScore';

import { listWeighIns } from './bodyweight';
import { goalsForRange } from './goals';
import { nutritionDays, trainingDays } from './progress';
import type { Settings } from './settings';
import { loadProgram, type Program } from './today';
import type { Db } from './types';
import { listWatchSessions } from './watchSessions';

export interface WeeklyScoreData extends WeekScores {
  /** The targets as they apply today (Auto workouts already resolved). */
  targets: ResolvedTargets;
  /** The program folder behind an Auto workouts target, null if there isn't one. */
  programFolder: string | null;
  /** The weight direction line (H6), null without a profile. */
  direction: string | null;
  /** Days a watch session counts as a workout (30 min or more), for the week view's watch mark. */
  watchDates: string[];
}

export type ScoreSettings = Pick<
  Settings,
  'weekStart' | 'weeklyTargets' | 'kcalGoal' | 'proteinGoal' | 'carbsGoal' | 'fatGoal' | 'profile' | 'goalPaceKgPerWeek' | 'unit' | 'scoreExcludedSessions'
>;

/**
 * The first day you used the app: food, a finished workout or a weigh-in you entered. Health
 * Connect weigh-ins don't count: an import can reach back years, which would list weeks from
 * before the app and skip the first-week scaling (H5).
 */
export async function firstScoreDay(db: Db): Promise<string | null> {
  const r = await db.getFirstAsync<{ d: string | null }>(
    `SELECT MIN(d) AS d FROM (
       SELECT MIN(date) AS d FROM diary_entries
       UNION ALL SELECT MIN(local_date) FROM workouts WHERE status = 'done'
       UNION ALL SELECT MIN(date) FROM body_weights WHERE source = 'app')`,
  );
  return r?.d ?? null;
}

/** `program` saves a query when the caller already has it (Today, from loadSuggestion). */
export async function loadWeeklyScore(
  db: Db,
  today: string,
  s: ScoreSettings,
  program?: Program,
): Promise<WeeklyScoreData> {
  const thisWeek = startOfWeek(today, s.weekStart);
  const from = addDays(thisWeek, -7 * (SCORE_WEEKS - 1));
  const current = { kcal: s.kcalGoal, protein: s.proteinGoal, carbs: s.carbsGoal, fat: s.fatGoal };
  const [days, goals, liftDays, weighIns, firstDataDay, prog, sessions] = await Promise.all([
    nutritionDays(db, from, today),
    goalsForRange(db, from, today, current),
    trainingDays(db, from, today),
    listWeighIns(db, from, today), // 8+ weeks, so it also covers weightTrend's 21 days
    firstScoreDay(db),
    program ?? loadProgram(db),
    listWatchSessions(db, from, today),
  ]);
  const watchDates = watchTrainingDates(sessions, s.scoreExcludedSessions);
  const training = mergeTrainingDates(liftDays, watchDates);
  const targets = resolveTargets(s.weeklyTargets, prog.size);
  const scores = scoreWeeks(
    { days, goals, trainingDates: training, weighInDates: weighIns.map((w) => w.date), firstDataDay },
    today,
    s.weekStart,
    targets,
  );
  const goal = s.profile?.goal ?? null;
  const pace = goal ? (s.goalPaceKgPerWeek ?? defaultPaceKg(goal, s.unit)) : null;
  return {
    ...scores,
    targets,
    programFolder: prog.folder,
    direction: weightDirection(weightTrend(weighIns, today), goal, pace),
    watchDates,
  };
}
