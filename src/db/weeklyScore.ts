/** One loader for the weekly score, shared by Today and Progress (stage 7d). Read-only. */
import { addDays, startOfWeek } from '@/lib/dates';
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
import { dataBounds, nutritionDays, trainingDays } from './progress';
import type { Settings } from './settings';
import { loadProgram } from './today';
import type { Db } from './types';

export interface WeeklyScoreData extends WeekScores {
  /** The targets as they apply today (Auto workouts already resolved). */
  targets: ResolvedTargets;
  /** The program folder behind an Auto workouts target, null if there isn't one. */
  programFolder: string | null;
  /** The weight direction line (H6), null without a profile. */
  direction: string | null;
}

type ScoreSettings = Pick<
  Settings,
  'weekStart' | 'weeklyTargets' | 'kcalGoal' | 'proteinGoal' | 'carbsGoal' | 'fatGoal' | 'profile' | 'goalPaceKgPerWeek' | 'unit'
>;

export async function loadWeeklyScore(db: Db, today: string, s: ScoreSettings): Promise<WeeklyScoreData> {
  const thisWeek = startOfWeek(today, s.weekStart);
  const from = addDays(thisWeek, -7 * (SCORE_WEEKS - 1));
  const current = { kcal: s.kcalGoal, protein: s.proteinGoal, carbs: s.carbsGoal, fat: s.fatGoal };
  const [days, goals, training, weighIns, bounds, program] = await Promise.all([
    nutritionDays(db, from, today),
    goalsForRange(db, from, today, current),
    trainingDays(db, from, today),
    listWeighIns(db, from, today),
    dataBounds(db),
    loadProgram(db),
  ]);
  const targets = resolveTargets(s.weeklyTargets, program.size);
  const firstDataDay =
    [bounds.firstFood, bounds.firstWorkout, bounds.firstWeighIn].filter((d): d is string => d != null).sort()[0] ?? null;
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
    programFolder: program.folder,
    direction: weightDirection(weightTrend(weighIns, today), goal, pace),
  };
}
