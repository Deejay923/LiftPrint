import { nowIso, toLocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';
import { isEmptySet, needsBodyweight, setVolumeKg } from '@/lib/load';
import { alignPrevious } from '@/lib/previous';
import { bumpedWeight, progressionFor, progressionUnit } from '@/lib/progression';
import { failureWindow } from '@/lib/schemes';
import { makeStoredWeight, type StoredWeight, type WeightUnit } from '@/lib/units';
import type { WarmupStep } from '@/lib/warmup';

import { latestBodyweightKg } from './bodyweight';
import type { ExerciseRow } from './exercises';
import { runInTransaction } from './tx';
import type { Db, LoadType, SetType } from './types';

export interface WorkoutRow {
  id: string;
  name: string;
  routine_id: string | null;
  started_at: string;
  ended_at: string | null;
  local_date: string;
  notes: string | null;
  status: 'active' | 'done';
  rest_until: string | null;
}

export interface WorkoutExerciseRow {
  id: string;
  workout_id: string;
  exercise_id: string;
  position: number;
  superset_group: number | null;
  scheme_id: string | null;
  notes: string | null;
}

export interface SetRow {
  id: string;
  workout_exercise_id: string;
  position: number;
  type: SetType;
  weight_kg: number | null;
  weight_input: number | null;
  input_unit: 'kg' | 'lb' | null;
  right_weight_kg: number | null;
  right_weight_input: number | null;
  reps: number | null;
  reps_left: number | null;
  reps_right: number | null;
  bodyweight_kg: number | null;
  duration_s: number | null;
  distance_m: number | null;
  /** Cardio machine settings (V4): treadmill incline %, speed in km/h, resistance level. */
  incline_pct: number | null;
  speed_kmh: number | null;
  resistance: number | null;
  target_rep_min: number | null;
  target_rep_max: number | null;
  target_to_failure: number;
  target_rir: number | null;
  rest_after_s: number | null;
  /** V11: 1 = went to failure (pre-set from the plan); null on sets logged before. */
  hit_failure: number | null;
  /** V11: planned time for a timed exercise. */
  target_duration_s: number | null;
  /** V12: RPE 6–10 the user rated the set; null = not rated. */
  rpe: number | null;
  completed: number;
  completed_at: string | null;
}

export interface WorkoutExerciseFull {
  we: WorkoutExerciseRow;
  exercise: ExerciseRow;
  sets: SetRow[];
}

export interface WorkoutFull {
  workout: WorkoutRow;
  exercises: WorkoutExerciseFull[];
}

/** One planned set: its target and rest. Schemes (stage 2b) produce a list of these. */
export interface PlannedSet {
  type: SetType;
  target_rep_min: number | null;
  target_rep_max: number | null;
  target_to_failure: boolean;
  target_rir: number | null;
  rest_after_s: number | null;
  target_duration_s?: number | null;
}

/** The type of a set added after `last`: a warm-up is followed by work. */
export const addedSetType = (last: Pick<SetRow, 'type'> | null | undefined): SetType =>
  !last || last.type === 'warmup' ? 'working' : last.type;

/** Whether a new set starts marked "went to failure": planned to failure, and not a warm-up. */
export const plannedHitFailure = (type: SetType, toFailure: number | boolean): number =>
  type !== 'warmup' && toFailure ? 1 : 0;

/** Fields the logging screen can change on a set. */
export type SetPatch = Partial<
  Pick<
    SetRow,
    | 'type'
    | 'weight_kg'
    | 'weight_input'
    | 'input_unit'
    | 'right_weight_kg'
    | 'right_weight_input'
    | 'reps'
    | 'reps_left'
    | 'reps_right'
    | 'bodyweight_kg'
    | 'duration_s'
    | 'distance_m'
    | 'incline_pct'
    | 'speed_kmh'
    | 'resistance'
    | 'rest_after_s'
    | 'hit_failure'
    | 'rpe'
  >
>;

const SET_PATCH_COLUMNS = [
  'type',
  'weight_kg',
  'weight_input',
  'input_unit',
  'right_weight_kg',
  'right_weight_input',
  'reps',
  'reps_left',
  'reps_right',
  'bodyweight_kg',
  'duration_s',
  'distance_m',
  'incline_pct',
  'speed_kmh',
  'resistance',
  'rest_after_s',
  'hit_failure',
  'rpe',
] as const;

/** Values copied from the previous set when a set is added (targets and what was typed). */
const COPY_COLUMNS = [
  'type',
  'weight_kg',
  'weight_input',
  'input_unit',
  'right_weight_kg',
  'right_weight_input',
  'incline_pct',
  'speed_kmh',
  'resistance',
  'target_rep_min',
  'target_rep_max',
  'target_to_failure',
  'target_rir',
  'rest_after_s',
  'target_duration_s',
] as const;

export class ActiveWorkoutExistsError extends Error {}

/* ───────── Workouts ───────── */

export async function getActiveWorkout(db: Db): Promise<WorkoutRow | null> {
  return db.getFirstAsync<WorkoutRow>(`SELECT * FROM workouts WHERE status = 'active' LIMIT 1`);
}

export function defaultWorkoutName(d: Date = new Date()): string {
  const h = d.getHours();
  const part = h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night';
  return `${part} workout`;
}

export async function startWorkout(
  db: Db,
  opts: { name?: string; now?: Date; routineId?: string } = {},
): Promise<WorkoutRow> {
  if (await getActiveWorkout(db)) throw new ActiveWorkoutExistsError('A workout is already in progress.');
  const now = opts.now ?? new Date();
  const iso = now.toISOString();
  const id = newId();
  await db.runAsync(
    `INSERT INTO workouts (id, name, routine_id, started_at, local_date, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
    id,
    opts.name?.trim() || defaultWorkoutName(now),
    opts.routineId ?? null,
    iso,
    toLocalDate(now),
    iso,
    iso,
  );
  return (await db.getFirstAsync<WorkoutRow>(`SELECT * FROM workouts WHERE id = ?`, id))!;
}

export async function loadWorkout(db: Db, workoutId: string): Promise<WorkoutFull | null> {
  const workout = await db.getFirstAsync<WorkoutRow>(`SELECT * FROM workouts WHERE id = ?`, workoutId);
  if (!workout) return null;
  const wes = await db.getAllAsync<WorkoutExerciseRow>(
    `SELECT * FROM workout_exercises WHERE workout_id = ? ORDER BY position`,
    workoutId,
  );
  const exercises = await db.getAllAsync<ExerciseRow>(
    `SELECT e.* FROM exercises e JOIN workout_exercises we ON we.exercise_id = e.id WHERE we.workout_id = ?`,
    workoutId,
  );
  const sets = await db.getAllAsync<SetRow>(
    `SELECT s.* FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ? ORDER BY s.position`,
    workoutId,
  );
  const exById = new Map(exercises.map((e) => [e.id, e]));
  return {
    workout,
    exercises: wes.map((we) => ({
      we,
      exercise: exById.get(we.exercise_id)!,
      sets: sets.filter((s) => s.workout_exercise_id === we.id),
    })),
  };
}

async function touchWorkout(db: Db, workoutId: string, now = nowIso()) {
  await db.runAsync(`UPDATE workouts SET updated_at = ? WHERE id = ?`, now, workoutId);
}

export async function renameWorkout(db: Db, workoutId: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  await db.runAsync(`UPDATE workouts SET name = ?, updated_at = ? WHERE id = ?`, trimmed, nowIso(), workoutId);
}

export async function setWorkoutNotes(db: Db, workoutId: string, notes: string | null): Promise<void> {
  await db.runAsync(`UPDATE workouts SET notes = ?, updated_at = ? WHERE id = ?`, notes || null, nowIso(), workoutId);
}

/** Ends the rest timer early (null) or moves it. */
export async function setRestUntil(db: Db, workoutId: string, restUntil: string | null): Promise<void> {
  await db.runAsync(`UPDATE workouts SET rest_until = ?, updated_at = ? WHERE id = ?`, restUntil, nowIso(), workoutId);
}

export interface FinishResult {
  completedSets: number;
}

/** SQL form of `!isEmptySet`. */
const HAS_ENTRY = `(reps IS NOT NULL OR reps_left IS NOT NULL OR reps_right IS NOT NULL
  OR duration_s IS NOT NULL OR distance_m IS NOT NULL)`;

/**
 * Marks the workout done. A set with reps, time or distance entered counts even without its ✓
 * (someone who never ticks must not lose a workout); only blank unticked sets are dropped, then
 * exercises left with no sets. `bodyweightKg` fills bodyweight moves saved this way, as ticking would.
 */
export async function finishWorkout(
  db: Db,
  workoutId: string,
  now: Date = new Date(),
  bodyweightKg?: number | null,
): Promise<FinishResult> {
  const iso = now.toISOString();
  let completedSets = 0;
  await runInTransaction(db, async () => {
    const unticked = await db.getAllAsync<{ id: string; load_type: LoadType; bodyweight_kg: number | null }>(
      `SELECT s.id, e.load_type, s.bodyweight_kg FROM sets s
       JOIN workout_exercises we ON we.id = s.workout_exercise_id JOIN exercises e ON e.id = we.exercise_id
       WHERE we.workout_id = ? AND s.completed = 0 AND ${HAS_ENTRY}`,
      workoutId,
    );
    let bw = bodyweightKg;
    for (const s of unticked) {
      let own = s.bodyweight_kg;
      if (own == null && needsBodyweight(s.load_type)) {
        if (bw === undefined) bw = await latestBodyweightKg(db);
        own = bw ?? null;
      }
      await db.runAsync(
        `UPDATE sets SET completed = 1, completed_at = ?, bodyweight_kg = ?, updated_at = ? WHERE id = ?`,
        iso,
        own,
        iso,
        s.id,
      );
    }
    await db.runAsync(
      `DELETE FROM sets WHERE completed = 0 AND workout_exercise_id IN
         (SELECT id FROM workout_exercises WHERE workout_id = ?)`,
      workoutId,
    );
    await db.runAsync(
      `DELETE FROM workout_exercises WHERE workout_id = ?
         AND NOT EXISTS (SELECT 1 FROM sets s WHERE s.workout_exercise_id = workout_exercises.id)`,
      workoutId,
    );
    const r = await db.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
       WHERE we.workout_id = ?`,
      workoutId,
    );
    completedSets = r?.n ?? 0;
    await db.runAsync(
      `UPDATE workouts SET status = 'done', ended_at = ?, rest_until = NULL, updated_at = ? WHERE id = ?`,
      iso,
      iso,
      workoutId,
    );
  });
  return { completedSets };
}

/** Counts sets the user has ticked off; used to warn before finishing or discarding. */
export async function countCompletedSets(db: Db, workoutId: string): Promise<number> {
  const r = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ? AND s.completed = 1`,
    workoutId,
  );
  return r?.n ?? 0;
}

export async function discardWorkout(db: Db, workoutId: string): Promise<void> {
  await db.runAsync(`DELETE FROM workouts WHERE id = ?`, workoutId);
}

/** Deletes a finished workout; its exercises and sets go with it (ON DELETE CASCADE). */
export async function deleteWorkout(db: Db, workoutId: string): Promise<void> {
  await db.runAsync(`DELETE FROM workouts WHERE id = ? AND status = 'done'`, workoutId);
}

/* ───────── Editing a finished workout ───────── */

/** One exercise of a workout being edited. `id` is its workout_exercises id (new rows get a fresh id). */
export interface DraftWorkoutExercise {
  id: string;
  exercise_id: string;
  notes: string | null;
  scheme_id: string | null;
  sets: SetRow[];
}

/** An in-memory copy of a finished workout. Nothing is written until saveWorkoutEdit. */
export interface WorkoutDraft {
  id: string;
  name: string;
  notes: string | null;
  /** ISO time; local_date is worked out from it on save. */
  started_at: string;
  duration_s: number;
  exercises: DraftWorkoutExercise[];
}

export function draftFromWorkout(full: WorkoutFull): WorkoutDraft {
  const { workout } = full;
  const ended = workout.ended_at ? new Date(workout.ended_at).getTime() : new Date(workout.started_at).getTime();
  return {
    id: workout.id,
    name: workout.name,
    notes: workout.notes,
    started_at: workout.started_at,
    duration_s: Math.max(0, Math.round((ended - new Date(workout.started_at).getTime()) / 1000)),
    exercises: full.exercises.map(({ we, sets }) => ({
      id: we.id,
      exercise_id: we.exercise_id,
      notes: we.notes,
      scheme_id: we.scheme_id,
      sets: sets.map((s) => ({ ...s })),
    })),
  };
}

export class WorkoutEditError extends Error {}

const SET_VALUE_COLUMNS = [
  'type',
  'weight_kg',
  'weight_input',
  'input_unit',
  'right_weight_kg',
  'right_weight_input',
  'reps',
  'reps_left',
  'reps_right',
  'bodyweight_kg',
  'duration_s',
  'distance_m',
  'incline_pct',
  'speed_kmh',
  'resistance',
  'target_rep_min',
  'target_rep_max',
  'target_to_failure',
  'target_rir',
  'rest_after_s',
  'hit_failure',
  'target_duration_s',
] as const;

/**
 * Writes an edited workout in one transaction. Exercises and sets keep their ids where they
 * still exist; removed ones are deleted, new ones inserted. Unticked sets are dropped and
 * exercises left with none are removed, the same as Finish. local_date follows the new start.
 */
export async function saveWorkoutEdit(db: Db, draft: WorkoutDraft): Promise<void> {
  const name = draft.name.trim();
  if (!name) throw new WorkoutEditError('Give the workout a name.');
  const start = new Date(draft.started_at);
  if (Number.isNaN(start.getTime())) throw new WorkoutEditError('The start time is not a valid date.');
  const exercises = draft.exercises
    .map((e) => ({ ...e, sets: e.sets.filter((s) => s.completed) }))
    .filter((e) => e.sets.length > 0);
  if (exercises.length === 0) throw new WorkoutEditError('A workout needs at least one ticked set. Delete it instead?');

  await runInTransaction(db, async () => {
    const row = await db.getFirstAsync<WorkoutRow>(`SELECT * FROM workouts WHERE id = ?`, draft.id);
    if (!row) throw new WorkoutEditError('This workout no longer exists.');
    if (row.status !== 'done') throw new WorkoutEditError('Finish this workout before editing it here.');
    const now = nowIso();
    const ended = new Date(start.getTime() + Math.max(0, draft.duration_s) * 1000);
    await db.runAsync(
      `UPDATE workouts SET name = ?, notes = ?, started_at = ?, ended_at = ?, local_date = ?, updated_at = ? WHERE id = ?`,
      name,
      draft.notes?.trim() || null,
      start.toISOString(),
      ended.toISOString(),
      toLocalDate(start),
      now,
      draft.id,
    );

    const existingWe = await db.getAllAsync<{ id: string }>(`SELECT id FROM workout_exercises WHERE workout_id = ?`, draft.id);
    const keepWe = new Set(exercises.map((e) => e.id));
    for (const { id } of existingWe) {
      if (!keepWe.has(id)) await db.runAsync(`DELETE FROM workout_exercises WHERE id = ?`, id);
    }
    const ownWe = new Set(existingWe.map((w) => w.id));

    for (let i = 0; i < exercises.length; i++) {
      const ex = exercises[i];
      if (ownWe.has(ex.id)) {
        await db.runAsync(
          `UPDATE workout_exercises SET exercise_id = ?, position = ?, notes = ?, scheme_id = ?, updated_at = ? WHERE id = ?`,
          ex.exercise_id,
          i,
          ex.notes?.trim() || null,
          ex.scheme_id,
          now,
          ex.id,
        );
      } else {
        await db.runAsync(
          `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, scheme_id, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          ex.id,
          draft.id,
          ex.exercise_id,
          i,
          ex.scheme_id,
          ex.notes?.trim() || null,
          now,
          now,
        );
      }

      const existingSets = await db.getAllAsync<{ id: string }>(`SELECT id FROM sets WHERE workout_exercise_id = ?`, ex.id);
      const keepSets = new Set(ex.sets.map((s) => s.id));
      for (const { id } of existingSets) {
        if (!keepSets.has(id)) await db.runAsync(`DELETE FROM sets WHERE id = ?`, id);
      }
      const ownSets = new Set(existingSets.map((s) => s.id));
      for (let j = 0; j < ex.sets.length; j++) {
        const s = ex.sets[j];
        const values = SET_VALUE_COLUMNS.map((c) => (s[c] ?? (c === 'target_to_failure' ? 0 : null)) as string | number | null);
        if (ownSets.has(s.id)) {
          await db.runAsync(
            `UPDATE sets SET position = ?, ${SET_VALUE_COLUMNS.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
            j,
            ...values,
            now,
            s.id,
          );
        } else {
          const cols = ['id', 'workout_exercise_id', 'position', ...SET_VALUE_COLUMNS, 'completed', 'completed_at', 'created_at', 'updated_at'];
          await db.runAsync(
            `INSERT INTO sets (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
            s.id,
            ex.id,
            j,
            ...values,
            1,
            s.completed_at ?? ended.toISOString(),
            now,
            now,
          );
        }
      }
    }
  });
}

export interface WorkoutSummary {
  workout: WorkoutRow;
  exerciseNames: string[];
  setCount: number;
  volumeKg: number;
}

export async function recentWorkouts(db: Db, limit = 10): Promise<WorkoutSummary[]> {
  const workouts = await db.getAllAsync<WorkoutRow>(
    `SELECT * FROM workouts WHERE status = 'done' ORDER BY started_at DESC LIMIT ?`,
    limit,
  );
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
  return workouts.map((workout) => {
    const sets = setRows.filter((s) => s.workout_id === workout.id);
    return {
      workout,
      exerciseNames: exRows.filter((r) => r.workout_id === workout.id).map((r) => r.name),
      setCount: sets.filter((s) => s.completed && s.type !== 'warmup').length,
      volumeKg: sets.reduce((sum, s) => sum + setVolumeKg(s, s.load_type), 0),
    };
  });
}

/* ───────── Exercises in a workout ───────── */

export async function addExercise(
  db: Db,
  workoutId: string,
  exerciseId: string,
  plan: PlannedSet[],
  fallbackUnit: WeightUnit = 'lb',
  schemeId: string | null = null,
): Promise<string> {
  let weId = '';
  await runInTransaction(db, async () => {
    weId = await insertExercise(db, workoutId, exerciseId, plan, fallbackUnit, schemeId);
  });
  return weId;
}

/**
 * Adds an exercise with its planned sets, pre-filling weights from last time. When last time
 * reached the top of the range on every working set, working sets start one increment heavier
 * (double progression); the active workout offers a one-tap "Keep" to undo it.
 * No transaction of its own: callers wrap it (startFromRoutine adds several in one).
 */
export async function insertExercise(
  db: Db,
  workoutId: string,
  exerciseId: string,
  plan: PlannedSet[],
  /** The user's unit, for when last time's sets don't say which unit they were typed in. */
  fallbackUnit: WeightUnit = 'lb',
  /** The scheme the plan came from, kept as a label. */
  schemeId: string | null = null,
): Promise<string> {
  const weId = newId();
  const now = nowIso();
  const r = await db.getFirstAsync<{ p: number | null }>(
    `SELECT MAX(position) AS p FROM workout_exercises WHERE workout_id = ?`,
    workoutId,
  );
  await db.runAsync(
    `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, scheme_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    weId,
    workoutId,
    exerciseId,
    (r?.p ?? -1) + 1,
    schemeId,
    now,
    now,
  );
  await insertPlannedSets(db, weId, workoutId, exerciseId, plan, 0, fallbackUnit, now);
  await touchWorkout(db, workoutId, now);
  return weId;
}

/**
 * Inserts planned sets from `position` on, pre-filling weights from last time (aligned warm-up to
 * warm-up, work to work). When last time earned an "add weight", working sets start one
 * increment heavier.
 */
async function insertPlannedSets(
  db: Db,
  weId: string,
  workoutId: string,
  exerciseId: string,
  plan: PlannedSet[],
  position: number,
  fallbackUnit: WeightUnit,
  now: string,
): Promise<void> {
  const previousSets = await getPreviousSets(db, exerciseId, workoutId);
  const previous = alignPrevious(plan, previousSets);
  const ex = await db.getFirstAsync<ExerciseRow>(`SELECT * FROM exercises WHERE id = ?`, exerciseId);
  const firstWork = plan.find((p) => p.type === 'working' && p.target_rep_min != null && p.target_rep_max != null);
  const unit = progressionUnit(previousSets, fallbackUnit);
  const bump =
    ex != null &&
    progressionFor(
      ex,
      previousSets,
      firstWork ? { min: firstWork.target_rep_min!, max: firstWork.target_rep_max! } : null,
      unit,
      failureWindow(ex),
    )?.kind === 'add_weight';
  for (let i = 0; i < plan.length; i++) {
    const p = plan[i];
    const prev = previous[i];
    let weight: StoredWeight = {
      weight_kg: prev?.weight_kg ?? null,
      weight_input: prev?.weight_input ?? null,
      input_unit: prev?.input_unit ?? null,
    };
    let right = { kg: prev?.right_weight_kg ?? null, input: prev?.right_weight_input ?? null };
    if (bump && prev && p.type === 'working') {
      const next = bumpedWeight(prev, ex!.load_type, unit);
      if (next != null) weight = makeStoredWeight(next, unit);
      if (prev.right_weight_kg != null) {
        const nr = bumpedWeight(
          { weight_kg: prev.right_weight_kg, weight_input: prev.right_weight_input, input_unit: prev.input_unit },
          ex!.load_type,
          unit,
        );
        if (nr != null) right = { kg: makeStoredWeight(nr, unit).weight_kg, input: nr };
      }
    }
    await db.runAsync(
      `INSERT INTO sets (id, workout_exercise_id, position, type, weight_kg, weight_input, input_unit,
         right_weight_kg, right_weight_input, incline_pct, speed_kmh, resistance, target_rep_min, target_rep_max,
         target_to_failure, target_rir, rest_after_s, hit_failure, target_duration_s, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      weId,
      position + i,
      p.type,
      weight.weight_kg,
      weight.weight_input,
      weight.input_unit,
      right.kg,
      right.input,
      // Cardio machine settings carry over from last time, like weights.
      prev?.incline_pct ?? null,
      prev?.speed_kmh ?? null,
      prev?.resistance ?? null,
      p.target_rep_min,
      p.target_rep_max,
      p.target_to_failure ? 1 : 0,
      p.target_rir,
      p.rest_after_s,
      plannedHitFailure(p.type, p.target_to_failure),
      p.target_duration_s ?? null,
      now,
      now,
    );
  }
}

async function workoutOf(db: Db, weId: string): Promise<WorkoutExerciseRow | null> {
  return db.getFirstAsync<WorkoutExerciseRow>(`SELECT * FROM workout_exercises WHERE id = ?`, weId);
}

/**
 * Switches an exercise to a scheme mid-workout. Logged sets (ticked, or with reps, time or distance
 * typed, as finishWorkout counts them) and warm-ups stay (a scheme with its own warm-ups replaces
 * the planned ones while nothing is logged); the other sets
 * are replaced by the scheme's, continuing from where the user is (2 sets done of a 4-set
 * scheme adds the last 2). Weights come from today first (the replaced sets, then the last
 * ticked set); only with neither do they pre-fill from last time.
 */
export async function applyScheme(
  db: Db,
  weId: string,
  plan: PlannedSet[],
  schemeId: string | null,
  fallbackUnit: WeightUnit = 'lb',
): Promise<void> {
  await runInTransaction(db, async () => {
    const we = await workoutOf(db, weId);
    if (!we) return;
    const sets = await db.getAllAsync<SetRow>(`SELECT * FROM sets WHERE workout_exercise_id = ? ORDER BY position`, weId);
    // A set with numbers in it counts as done, ticked or not.
    const logged = (s: SetRow) => Boolean(s.completed) || !isEmptySet(s);
    const done = sets.filter((s) => logged(s) && s.type !== 'warmup').length;
    // The scheme's own warm-ups replace the planned ones, but only before anything is ticked:
    // once the user has started, their warm-ups (and the order) stand.
    const schemeWarm = plan.filter((p) => p.type === 'warmup');
    const swapWarm = schemeWarm.length > 0 && !sets.some(logged);
    const now = nowIso();
    await db.runAsync(
      swapWarm
        ? `DELETE FROM sets WHERE workout_exercise_id = ?`
        : `DELETE FROM sets WHERE workout_exercise_id = ? AND completed = 0 AND type != 'warmup' AND NOT ${HAS_ENTRY}`,
      weId,
    );
    const kept = swapWarm ? [] : sets.filter((s) => logged(s) || s.type === 'warmup');
    for (let i = 0; i < kept.length; i++) {
      await db.runAsync(`UPDATE sets SET position = ? WHERE id = ?`, i, kept[i].id);
    }
    const work = plan.filter((p) => p.type !== 'warmup').slice(done);
    const rest = swapWarm ? [...schemeWarm, ...work] : work;
    await insertPlannedSets(db, weId, we.workout_id, we.exercise_id, rest, kept.length, fallbackUnit, now);
    // Today's weights beat last session's: keep what the replaced sets held, else carry the
    // last ticked set's weight forward. (Warm-ups keep their own pre-fill.)
    const replaced = sets.filter((s) => !logged(s) && s.type !== 'warmup' && s.weight_kg != null);
    const lastTicked = [...sets].reverse().find((s) => logged(s) && s.type !== 'warmup' && s.weight_kg != null);
    const added = (
      await db.getAllAsync<SetRow>(
        `SELECT * FROM sets WHERE workout_exercise_id = ? AND position >= ? ORDER BY position`,
        weId,
        kept.length,
      )
    ).filter((s) => s.type !== 'warmup');
    for (let i = 0; i < added.length; i++) {
      const src = replaced[i] ?? lastTicked;
      if (!src) continue;
      await db.runAsync(
        `UPDATE sets SET weight_kg = ?, weight_input = ?, input_unit = ?, right_weight_kg = ?, right_weight_input = ?
         WHERE id = ?`,
        src.weight_kg,
        src.weight_input,
        src.input_unit,
        src.right_weight_kg,
        src.right_weight_input,
        added[i].id,
      );
    }
    await db.runAsync(`UPDATE workout_exercises SET scheme_id = ?, updated_at = ? WHERE id = ?`, schemeId, now, weId);
    await touchWorkout(db, we.workout_id, now);
  });
}

/** Puts warm-up sets (from src/lib/warmup.ts) in front of an exercise's sets. */
export async function addWarmups(db: Db, weId: string, steps: WarmupStep[], unit: WeightUnit, restS = 60): Promise<void> {
  if (steps.length === 0) return;
  await runInTransaction(db, async () => {
    const we = await workoutOf(db, weId);
    if (!we) return;
    const now = nowIso();
    await db.runAsync(`UPDATE sets SET position = position + ? WHERE workout_exercise_id = ?`, steps.length, weId);
    for (let i = 0; i < steps.length; i++) {
      const w = makeStoredWeight(steps[i].weight, unit);
      await db.runAsync(
        `INSERT INTO sets (id, workout_exercise_id, position, type, weight_kg, weight_input, input_unit,
           target_rep_min, target_rep_max, rest_after_s, hit_failure, created_at, updated_at)
         VALUES (?, ?, ?, 'warmup', ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        newId(),
        weId,
        i,
        w.weight_kg,
        w.weight_input,
        w.input_unit,
        steps[i].reps,
        steps[i].reps,
        restS,
        now,
        now,
      );
    }
    await touchWorkout(db, we.workout_id, now);
  });
}

/**
 * Swaps the exercise (machine taken, sore joint). Sets not yet logged move to the new exercise
 * with their targets and rest, weights refilled from the new exercise's own history and reps
 * cleared. With nothing ticked the swap happens in place; otherwise the old exercise keeps its
 * ticked sets and the new one goes straight after it. Returns the new exercise's row id.
 */
export async function replaceExercise(
  db: Db,
  weId: string,
  exerciseId: string,
  fallbackUnit: WeightUnit = 'lb',
): Promise<string | null> {
  let target: string | null = null;
  await runInTransaction(db, async () => {
    const we = await workoutOf(db, weId);
    if (!we || we.exercise_id === exerciseId) {
      target = we?.id ?? null;
      return;
    }
    const now = nowIso();
    const sets = await db.getAllAsync<SetRow>(`SELECT * FROM sets WHERE workout_exercise_id = ? ORDER BY position`, weId);
    const open = sets.filter((s) => !s.completed && isEmptySet(s));
    const plan: PlannedSet[] = open.map((s) => ({
      type: s.type,
      target_rep_min: s.target_rep_min,
      target_rep_max: s.target_rep_max,
      target_to_failure: Boolean(s.target_to_failure),
      target_rir: s.target_rir,
      rest_after_s: s.rest_after_s,
      target_duration_s: s.target_duration_s,
    }));
    await db.runAsync(`DELETE FROM sets WHERE workout_exercise_id = ? AND completed = 0 AND NOT ${HAS_ENTRY}`, weId);
    if (sets.length === open.length) {
      await db.runAsync(`UPDATE workout_exercises SET exercise_id = ?, updated_at = ? WHERE id = ?`, exerciseId, now, weId);
      target = weId;
    } else {
      target = newId();
      await db.runAsync(
        `UPDATE workout_exercises SET position = position + 1 WHERE workout_id = ? AND position > ?`,
        we.workout_id,
        we.position,
      );
      await db.runAsync(
        `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, scheme_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        target,
        we.workout_id,
        exerciseId,
        we.position + 1,
        we.scheme_id,
        now,
        now,
      );
    }
    await insertPlannedSets(db, target, we.workout_id, exerciseId, plan, 0, fallbackUnit, now);
    await touchWorkout(db, we.workout_id, now);
  });
  return target;
}

/** Sets a new rep range on an exercise's working sets that aren't ticked yet. */
export async function setRepRange(db: Db, weId: string, min: number, max: number): Promise<void> {
  await db.runAsync(
    `UPDATE sets SET target_rep_min = ?, target_rep_max = ?, target_to_failure = 0, hit_failure = 0, updated_at = ?
     WHERE workout_exercise_id = ? AND completed = 0 AND type = 'working'`,
    min,
    max,
    nowIso(),
    weId,
  );
}

export async function removeExercise(db: Db, weId: string): Promise<void> {
  await db.runAsync(`DELETE FROM workout_exercises WHERE id = ?`, weId);
}

/** Moves an exercise one place up (-1) or down (+1). */
export async function moveExercise(db: Db, weId: string, direction: -1 | 1): Promise<void> {
  await runInTransaction(db, async () => {
    const me = await db.getFirstAsync<WorkoutExerciseRow>(`SELECT * FROM workout_exercises WHERE id = ?`, weId);
    if (!me) return;
    const all = await db.getAllAsync<WorkoutExerciseRow>(
      `SELECT * FROM workout_exercises WHERE workout_id = ? ORDER BY position`,
      me.workout_id,
    );
    const i = all.findIndex((w) => w.id === weId);
    const j = i + direction;
    if (j < 0 || j >= all.length) return;
    [all[i], all[j]] = [all[j], all[i]];
    const now = nowIso();
    for (let k = 0; k < all.length; k++) {
      await db.runAsync(`UPDATE workout_exercises SET position = ?, updated_at = ? WHERE id = ?`, k, now, all[k].id);
    }
  });
}

export async function setExerciseNotes(db: Db, weId: string, notes: string | null): Promise<void> {
  await db.runAsync(`UPDATE workout_exercises SET notes = ?, updated_at = ? WHERE id = ?`, notes || null, nowIso(), weId);
}

/* ───────── Sets ───────── */

export async function getSet(db: Db, setId: string): Promise<SetRow | null> {
  return db.getFirstAsync<SetRow>(`SELECT * FROM sets WHERE id = ?`, setId);
}

/** Adds a set after the last one, copying its type, targets, rest and weight. */
export async function addSet(db: Db, weId: string): Promise<SetRow> {
  const id = newId();
  const now = nowIso();
  await runInTransaction(db, async () => {
    const last = await db.getFirstAsync<SetRow>(
      `SELECT * FROM sets WHERE workout_exercise_id = ? ORDER BY position DESC LIMIT 1`,
      weId,
    );
    const type = addedSetType(last);
    const cols = ['id', 'workout_exercise_id', 'position', ...COPY_COLUMNS, 'hit_failure', 'created_at', 'updated_at'];
    const values = [
      id,
      weId,
      (last?.position ?? -1) + 1,
      ...COPY_COLUMNS.map((c) => (c === 'type' ? type : last ? last[c] : c === 'target_to_failure' ? 0 : null)),
      // From the plan, not copied: how the last set went says nothing about this one.
      plannedHitFailure(type, last?.target_to_failure ?? 0),
      now,
      now,
    ];
    await db.runAsync(
      `INSERT INTO sets (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      ...(values as (string | number | null)[]),
    );
  });
  return (await getSet(db, id))!;
}

export async function updateSet(db: Db, setId: string, patch: SetPatch): Promise<void> {
  const cols = SET_PATCH_COLUMNS.filter((c) => c in patch);
  if (cols.length === 0) return;
  await db.runAsync(
    `UPDATE sets SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...cols.map((c) => (patch[c] ?? null) as string | number | null),
    nowIso(),
    setId,
  );
}

/**
 * Ticks a set off (or un-ticks it). Ticking starts the rest timer from the set's own rest_after_s
 * (0 or null = no timer) and returns when the rest ends. Un-ticking leaves the timer alone.
 */
export async function completeSet(
  db: Db,
  setId: string,
  completed: boolean,
  now: Date = new Date(),
): Promise<{ restUntil: string | null }> {
  const iso = now.toISOString();
  let restUntil: string | null = null;
  await runInTransaction(db, async () => {
    const set = await getSet(db, setId);
    if (!set) return;
    await db.runAsync(
      `UPDATE sets SET completed = ?, completed_at = ?, updated_at = ? WHERE id = ?`,
      completed ? 1 : 0,
      completed ? iso : null,
      iso,
      setId,
    );
    if (!completed) return;
    const we = await db.getFirstAsync<{ workout_id: string }>(
      `SELECT workout_id FROM workout_exercises WHERE id = ?`,
      set.workout_exercise_id,
    );
    if (!we) return;
    restUntil = set.rest_after_s ? new Date(now.getTime() + set.rest_after_s * 1000).toISOString() : null;
    await db.runAsync(
      `UPDATE workouts SET rest_until = ?, updated_at = ? WHERE id = ?`,
      restUntil,
      iso,
      we.workout_id,
    );
  });
  return { restUntil };
}

export async function deleteSet(db: Db, setId: string): Promise<void> {
  await db.runAsync(`DELETE FROM sets WHERE id = ?`, setId);
}

/**
 * Completed sets from the most recent finished workout that included this exercise, in order.
 * Feeds the "previous" column and pre-fills weights.
 */
export async function getPreviousSets(db: Db, exerciseId: string, excludeWorkoutId?: string): Promise<SetRow[]> {
  const last = await db.getFirstAsync<{ id: string }>(
    `SELECT we.id FROM workout_exercises we JOIN workouts w ON w.id = we.workout_id
     WHERE we.exercise_id = ? AND w.status = 'done' AND w.id IS NOT ?
     ORDER BY w.started_at DESC, we.position DESC LIMIT 1`,
    exerciseId,
    excludeWorkoutId ?? null,
  );
  if (!last) return [];
  return db.getAllAsync<SetRow>(
    `SELECT * FROM sets WHERE workout_exercise_id = ? AND completed = 1 ORDER BY position`,
    last.id,
  );
}

export { latestBodyweightKg, saveBodyweight } from './bodyweight';
