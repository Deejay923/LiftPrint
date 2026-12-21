/**
 * Reading finished workouts: per-exercise history (for PRs and, later, exercise pages), the
 * paged History list, and the PRs each workout set. PRs are derived here on read (src/lib/prs.ts).
 */
import { setVolumeKg } from '@/lib/load';
import { bestsFor, countHits, prsByWorkout, prsInWorkout, type PrExercise, type PrHit, type PrSet } from '@/lib/prs';

import type { ExerciseRow } from './exercises';
import type { Db, LoadType } from './types';
import type { SetRow, WorkoutFull, WorkoutRow } from './workouts';

export type HistorySet = SetRow & PrSet;

/**
 * Completed sets of one exercise from finished workouts, oldest first (by workout start, then
 * exercise and set position). `before` keeps only workouts that started earlier than that time;
 * with `beforeId`, a workout that started at the same time counts as earlier when its id sorts
 * lower (the same order `prCountsFor` walks history in).
 */
export async function exerciseHistory(
  db: Db,
  exerciseId: string,
  opts: { before?: string; beforeId?: string; excludeWorkoutId?: string } = {},
): Promise<HistorySet[]> {
  // started_at is stored as toISOString(); compare like with like ("…00Z" sorts after "…00.000Z").
  const before = opts.before ? new Date(opts.before).toISOString() : null;
  return db.getAllAsync<HistorySet>(
    `SELECT s.*, w.id AS workout_id, w.started_at FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE we.exercise_id = ? AND w.status = 'done' AND s.completed = 1
       AND (? IS NULL OR w.started_at < ? OR (w.started_at = ? AND w.id < ?)) AND w.id IS NOT ?
     ORDER BY w.started_at, w.id, we.position, s.position`,
    exerciseId,
    before,
    before,
    before,
    opts.beforeId ?? null,
    opts.excludeWorkoutId ?? null,
  );
}

export interface LastSession {
  startedAt: string;
  localDate: string;
  /** Completed sets, in order (warm-ups included). */
  sets: SetRow[];
}

/** The completed sets of the latest finished workout that has any of this exercise (null if none). Two small queries. */
export async function lastSession(db: Db, exerciseId: string): Promise<LastSession | null> {
  const w = await db.getFirstAsync<{ id: string; started_at: string; local_date: string }>(
    `SELECT w.id, w.started_at, w.local_date FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE we.exercise_id = ? AND w.status = 'done' AND s.completed = 1
     ORDER BY w.started_at DESC, w.id DESC LIMIT 1`,
    exerciseId,
  );
  if (!w) return null;
  const sets = await db.getAllAsync<SetRow>(
    `SELECT s.* FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ? AND we.exercise_id = ? AND s.completed = 1
     ORDER BY we.position, s.position`,
    w.id,
    exerciseId,
  );
  return { startedAt: w.started_at, localDate: w.local_date, sets };
}

/** Names and dates of some workouts, by id (for an exercise's history list). */
export async function workoutNames(db: Db, ids: string[]): Promise<Map<string, { name: string; local_date: string }>> {
  const out = new Map<string, { name: string; local_date: string }>();
  if (ids.length === 0) return out;
  const rows = await db.getAllAsync<{ id: string; name: string; local_date: string }>(
    `SELECT id, name, local_date FROM workouts WHERE id IN (${ids.map(() => '?').join(', ')})`,
    ...ids,
  );
  for (const r of rows) out.set(r.id, { name: r.name, local_date: r.local_date });
  return out;
}

export interface WorkoutListItem {
  workout: WorkoutRow;
  exerciseNames: string[];
  /** Completed sets that aren't warm-ups. */
  setCount: number;
  volumeKg: number;
  prCount: number;
}

/** Where the next page starts: the last row of this one. */
export interface WorkoutCursor {
  startedAt: string;
  id: string;
}

/** Finished workouts, newest first, a page at a time (keyset paging on started_at, then id). */
export async function listWorkouts(
  db: Db,
  opts: { cursor?: WorkoutCursor | null; limit?: number } = {},
): Promise<{ items: WorkoutListItem[]; next: WorkoutCursor | null }> {
  const limit = opts.limit ?? 20;
  const c = opts.cursor ?? null;
  const workouts = await db.getAllAsync<WorkoutRow>(
    `SELECT * FROM workouts WHERE status = 'done'
       AND (? IS NULL OR started_at < ? OR (started_at = ? AND id < ?))
     ORDER BY started_at DESC, id DESC LIMIT ?`,
    c?.startedAt ?? null,
    c?.startedAt ?? null,
    c?.startedAt ?? null,
    c?.id ?? null,
    limit,
  );
  const items = await summarize(db, workouts);
  const last = workouts[workouts.length - 1];
  return { items, next: workouts.length === limit && last ? { startedAt: last.started_at, id: last.id } : null };
}

/** Finished workouts per month ('YYYY-MM' → count), for the History section headers. */
export async function workoutCountsByMonth(db: Db): Promise<Record<string, number>> {
  const rows = await db.getAllAsync<{ m: string; n: number }>(
    `SELECT substr(local_date, 1, 7) AS m, COUNT(*) AS n FROM workouts WHERE status = 'done' GROUP BY m`,
  );
  return Object.fromEntries(rows.map((r) => [r.m, r.n]));
}

async function summarize(db: Db, workouts: WorkoutRow[]): Promise<WorkoutListItem[]> {
  if (workouts.length === 0) return [];
  const ids = workouts.map((w) => w.id);
  const marks = ids.map(() => '?').join(', ');
  const exRows = await db.getAllAsync<{ workout_id: string; name: string }>(
    `SELECT we.workout_id, e.name FROM workout_exercises we JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id IN (${marks}) ORDER BY we.position`,
    ...ids,
  );
  const setRows = await db.getAllAsync<SetRow & { workout_id: string; load_type: LoadType }>(
    `SELECT s.*, we.workout_id, e.load_type FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id IN (${marks})`,
    ...ids,
  );
  const prCounts = await prCountsFor(db, ids);
  return workouts.map((workout) => {
    const sets = setRows.filter((s) => s.workout_id === workout.id);
    return {
      workout,
      exerciseNames: exRows.filter((r) => r.workout_id === workout.id).map((r) => r.name),
      setCount: sets.filter((s) => s.completed && s.type !== 'warmup').length,
      volumeKg: sets.reduce((sum, s) => sum + setVolumeKg(s, s.load_type), 0),
      prCount: prCounts.get(workout.id) ?? 0,
    };
  });
}

/**
 * PR counts for several workouts at once: each exercise's full history is read once and walked
 * in order, instead of one history query per workout.
 */
export async function prCountsFor(db: Db, workoutIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (workoutIds.length === 0) return counts;
  const marks = workoutIds.map(() => '?').join(', ');
  const exercises = await db.getAllAsync<ExerciseRow>(
    `SELECT DISTINCT e.* FROM exercises e JOIN workout_exercises we ON we.exercise_id = e.id
     WHERE we.workout_id IN (${marks})`,
    ...workoutIds,
  );
  const wanted = new Set(workoutIds);
  for (const ex of exercises) {
    const byWorkout = prsByWorkout(ex, await exerciseHistory(db, ex.id));
    for (const [wid, hits] of byWorkout) {
      if (wanted.has(wid)) counts.set(wid, (counts.get(wid) ?? 0) + countHits(hits));
    }
  }
  return counts;
}

export interface ExercisePrs {
  exercise: ExerciseRow;
  /** By set id. */
  hits: Map<string, PrHit[]>;
}

/** The PRs one workout set, per exercise in workout order (exercises without PRs left out). */
export async function workoutPrs(db: Db, full: WorkoutFull): Promise<ExercisePrs[]> {
  const out: ExercisePrs[] = [];
  const seen = new Set<string>();
  for (const { exercise } of full.exercises) {
    if (seen.has(exercise.id)) continue;
    seen.add(exercise.id);
    const prior = await exerciseHistory(db, exercise.id, {
      before: full.workout.started_at,
      beforeId: full.workout.id,
      excludeWorkoutId: full.workout.id,
    });
    const hits = prsInWorkout(exercise, setsOf(full, exercise.id), bestsFor(exercise, prior));
    if (hits.size > 0) out.push({ exercise, hits });
  }
  return out;
}

/** An exercise's sets in a loaded workout, as PR inputs (an exercise can appear twice). */
export function setsOf(full: WorkoutFull, exerciseId: string): PrSet[] {
  return full.exercises
    .filter((e) => e.exercise.id === exerciseId)
    .flatMap((e) => e.sets.map((s) => ({ ...s, workout_id: full.workout.id, started_at: full.workout.started_at })));
}

/** Bests per exercise from finished workouts, for judging the workout in progress. */
export async function priorBests(db: Db, ex: PrExercise & { id: string }, excludeWorkoutId: string) {
  return bestsFor(ex, await exerciseHistory(db, ex.id, { excludeWorkoutId }));
}
