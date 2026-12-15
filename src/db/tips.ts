/** Gathers what src/lib/tips.ts needs for Today's tips (stage 7c). Read-only. */
import { addDays } from '@/lib/dates';
import { groupSessions } from '@/lib/exerciseStats';
import type { PrSet } from '@/lib/prs';
import { resolveWorkoutTarget } from '@/lib/weeklyScore';
import { UNTRAINED_WINDOW_DAYS, type StallCandidate, type TipInputs } from '@/lib/tips';

import { goalsOn, type Goals } from './goals';
import { finishedWorkoutDates, trainingSets } from './progress';
import { loadProgram } from './today';
import type { Db, LoadType, LogType } from './types';

/** How far back streaks and the recovery run look. */
const WORKOUT_DATES_DAYS = 12 * 7 + 7;

interface StallRow extends PrSet {
  exercise_id: string;
  exercise_name: string;
  ex_log_type: LogType;
  ex_load_type: LoadType;
}

/** Strength sets of the last 8 weeks, grouped into sessions per exercise (oldest first). */
async function stallCandidates(db: Db, from: string, today: string): Promise<StallCandidate[]> {
  const rows = await db.getAllAsync<StallRow>(
    `SELECT s.*, w.id AS workout_id, w.started_at, we.exercise_id,
            e.name AS exercise_name, e.log_type AS ex_log_type, e.load_type AS ex_load_type
       FROM sets s
       JOIN workout_exercises we ON we.id = s.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       JOIN exercises e ON e.id = we.exercise_id
      WHERE w.status = 'done' AND s.completed = 1 AND w.local_date >= ? AND w.local_date <= ?
        AND e.log_type NOT IN ('duration', 'distance_duration') AND e.primary_muscle <> 'cardio'
      ORDER BY we.exercise_id, w.started_at, w.id, we.position, s.position`,
    from,
    today,
  );
  const byExercise = new Map<string, StallRow[]>();
  for (const r of rows) {
    const list = byExercise.get(r.exercise_id);
    if (list) list.push(r);
    else byExercise.set(r.exercise_id, [r]);
  }
  return [...byExercise.entries()].map(([exerciseId, list]) => ({
    exerciseId,
    name: list[0].exercise_name,
    ex: { log_type: list[0].ex_log_type, load_type: list[0].ex_load_type },
    sessions: groupSessions<PrSet>(list),
  }));
}

/** The pure rules' inputs for `today` (a local date) at `now`. */
export async function loadTipInputs(
  db: Db,
  now: Date,
  today: string,
  weekStart: number,
  currentGoals: Goals,
  /** settings.weeklyTargets.workouts: a number, 0 (off) or null (Auto). */
  workoutsSetting: number | null = null,
): Promise<TipInputs> {
  const from = addDays(today, -UNTRAINED_WINDOW_DAYS);
  const yesterday = addDays(today, -1);
  const [sets, workoutDates, stall, todayFood, yFood, goalsToday, goalsYesterday, program] = await Promise.all([
    trainingSets(db, from, today),
    finishedWorkoutDates(db, addDays(today, -WORKOUT_DATES_DAYS), today),
    stallCandidates(db, from, today),
    db.getFirstAsync<{ protein: number | null; n: number }>(
      `SELECT SUM(protein) AS protein, COUNT(*) AS n FROM diary_entries WHERE date = ?`,
      today,
    ),
    db.getFirstAsync<{ kcal: number | null; meals: number }>(
      `SELECT SUM(kcal) AS kcal, COUNT(DISTINCT meal) AS meals FROM diary_entries WHERE date = ?`,
      yesterday,
    ),
    goalsOn(db, today, currentGoals),
    goalsOn(db, yesterday, currentGoals),
    loadProgram(db),
  ]);
  return {
    now,
    today,
    weekStart,
    sets,
    workoutDates,
    streakTarget: resolveWorkoutTarget(workoutsSetting, program.size),
    eatenToday: todayFood && todayFood.n > 0 ? { protein: todayFood.protein ?? 0 } : null,
    goalProtein: goalsToday.protein,
    yesterday: yFood && yFood.meals > 0 ? { kcal: yFood.kcal ?? 0, meals: yFood.meals, goalKcal: goalsYesterday.kcal } : null,
    stall,
  };
}
