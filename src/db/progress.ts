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

/** The earliest date with any diary, workout or weigh-in data, for the "All" range; null if none. */
export async function firstDataDate(db: Db): Promise<string | null> {
  const r = await db.getFirstAsync<{ d: string | null }>(
    `SELECT MIN(d) AS d FROM (
       SELECT MIN(date) AS d FROM diary_entries
       UNION ALL SELECT MIN(local_date) FROM workouts WHERE status = 'done'
       UNION ALL SELECT MIN(date) FROM body_weights
     )`,
  );
  return r?.d ?? null;
}

/** Whether any weigh-in exists at all, to tell "no data yet" from "none in this range". */
export async function hasAnyWeighIn(db: Db): Promise<boolean> {
  return (await db.getFirstAsync(`SELECT 1 AS x FROM body_weights LIMIT 1`)) != null;
}
