/**
 * Date-bounded queries for the Progress tab (stage 7b), one per chart section. Only finished
 * workouts (status 'done') count, matched by the workout's local date. Active calories from
 * Health Connect are not in the diary and must never be added here (see the active-calories rule).
 */
import type { NutritionDay, TrainingSet } from '@/lib/progressStats';

import type { Db } from './types';

/** Per-day food totals for days with at least one entry. */
export async function nutritionDays(db: Db, from: string, to: string): Promise<NutritionDay[]> {
  return db.getAllAsync<NutritionDay>(
    `SELECT date, SUM(kcal) AS kcal, SUM(protein) AS protein, COUNT(*) AS entries
       FROM diary_entries WHERE date >= ? AND date <= ?
      GROUP BY date ORDER BY date ASC`,
    from,
    to,
  );
}

/** Completed sets of finished workouts in the range, with the exercise fields the stats need. */
export async function trainingSets(db: Db, from: string, to: string): Promise<TrainingSet[]> {
  return db.getAllAsync<TrainingSet>(
    `SELECT w.local_date AS date, s.type, s.completed, s.weight_kg, s.right_weight_kg, s.reps,
            s.reps_left, s.reps_right, s.bodyweight_kg,
            e.primary_muscle, e.secondary_muscles, e.log_type, e.load_type
       FROM sets s
       JOIN workout_exercises we ON we.id = s.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       JOIN exercises e ON e.id = we.exercise_id
      WHERE w.status = 'done' AND s.completed = 1 AND w.local_date >= ? AND w.local_date <= ?
      ORDER BY w.local_date ASC`,
    from,
    to,
  );
}

/** Local dates of finished workouts in the range (one per workout, so a date can repeat). */
export async function finishedWorkoutDates(db: Db, from: string, to: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ local_date: string }>(
    `SELECT local_date FROM workouts WHERE status = 'done' AND local_date >= ? AND local_date <= ?
      ORDER BY local_date ASC`,
    from,
    to,
  );
  return rows.map((r) => r.local_date);
}

/**
 * Distinct local dates with a finished workout that has at least one completed set (cardio counts).
 * The weekly score and the streak tip count these, so two sessions in a day are one training day.
 */
export async function trainingDays(db: Db, from: string, to: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ local_date: string }>(
    `SELECT DISTINCT w.local_date FROM workouts w
      WHERE w.status = 'done' AND w.local_date >= ? AND w.local_date <= ?
        AND EXISTS (SELECT 1 FROM workout_exercises we JOIN sets s ON s.workout_exercise_id = we.id
                     WHERE we.workout_id = w.id AND s.completed = 1)
      ORDER BY w.local_date ASC`,
    from,
    to,
  );
  return rows.map((r) => r.local_date);
}

export interface DataBounds {
  firstFood: string | null;
  firstWorkout: string | null;
  firstWeighIn: string | null;
  /** Also tells "no weigh-ins at all" (null) from "none in this range". */
  lastWeighIn: string | null;
}

/**
 * Where each kind of data starts, so "All" starts every section at its own first day: years of
 * imported Health Connect weigh-ins mustn't stretch the calorie chart back to before the app existed.
 */
export async function dataBounds(db: Db): Promise<DataBounds> {
  const r = await db.getFirstAsync<DataBounds>(
    `SELECT (SELECT MIN(date) FROM diary_entries) AS firstFood,
            (SELECT MIN(local_date) FROM workouts WHERE status = 'done') AS firstWorkout,
            (SELECT MIN(date) FROM body_weights) AS firstWeighIn,
            (SELECT MAX(date) FROM body_weights) AS lastWeighIn`,
  );
  return r ?? { firstFood: null, firstWorkout: null, firstWeighIn: null, lastWeighIn: null };
}
