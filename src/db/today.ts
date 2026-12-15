import { nextWorkoutSuggestion, type RoutineLite, type WorkoutSuggestion } from '@/lib/today';

import type { Db } from './types';

export interface SuggestedRoutine extends RoutineLite {
  exerciseCount: number;
}

export interface TodaySuggestion {
  kind: WorkoutSuggestion['kind'];
  /** The program folder when kind is 'program'. */
  folder: string | null;
  routines: SuggestedRoutine[];
}

async function suggestionData(db: Db) {
  const routines = await db.getAllAsync<RoutineLite>(
    `SELECT id, name, folder, position, created_at FROM routines`,
  );
  const done = await db.getAllAsync<{ routine_id: string; started_at: string }>(
    `SELECT routine_id, MAX(started_at) AS started_at FROM workouts
     WHERE status = 'done' AND routine_id IS NOT NULL GROUP BY routine_id`,
  );
  return { routines, s: nextWorkoutSuggestion(routines, done) };
}

/** The current program (the folder of the last finished workout's routine) and how many routines it holds. */
export async function loadProgram(db: Db): Promise<{ folder: string | null; size: number }> {
  const { routines, s } = await suggestionData(db);
  if (s.kind !== 'program') return { folder: null, size: 0 };
  return { folder: s.folder, size: routines.filter((r) => r.folder === s.folder).length };
}

/** What to train next (plan D4), with each routine's exercise count. */
export async function loadSuggestion(db: Db): Promise<TodaySuggestion> {
  const { s } = await suggestionData(db);
  if (s.kind === 'none') return { kind: 'none', folder: null, routines: [] };
  const counts = await db.getAllAsync<{ routine_id: string; n: number }>(
    `SELECT routine_id, COUNT(*) AS n FROM routine_exercises GROUP BY routine_id`,
  );
  const n = new Map(counts.map((c) => [c.routine_id, c.n]));
  return {
    kind: s.kind,
    folder: s.kind === 'program' ? s.folder : null,
    routines: s.routines.map((r) => ({ ...r, exerciseCount: n.get(r.id) ?? 0 })),
  };
}

export interface FinishedToday {
  id: string;
  name: string;
  started_at: string;
  ended_at: string | null;
  setCount: number;
}

/** Workouts finished on `date` (oldest first), with their completed set counts. */
export async function workoutsDoneOn(db: Db, date: string): Promise<FinishedToday[]> {
  return db.getAllAsync<FinishedToday>(
    `SELECT w.id, w.name, w.started_at, w.ended_at,
       (SELECT COUNT(*) FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
        WHERE we.workout_id = w.id AND s.completed = 1) AS setCount
     FROM workouts w WHERE w.status = 'done' AND w.local_date = ? ORDER BY w.started_at`,
    date,
  );
}
