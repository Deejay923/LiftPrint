/**
 * Routines: saved workout plans (exercises and their planned sets, no weights; weights always
 * come from history). Folders group them; null = "My routines". A workout started from a routine
 * keeps workouts.routine_id, which drives "Up next" and the "update routine?" prompt. Deleting a
 * routine keeps its workouts (routine_id → null).
 */
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';
import type { WeightUnit } from '@/lib/units';

import type { ExerciseRow } from './exercises';
import { runInTransaction } from './tx';
import type { Db, SetType } from './types';
import { insertExercise, startWorkout, type PlannedSet, type WorkoutRow } from './workouts';

export interface RoutineRow {
  id: string;
  name: string;
  notes: string | null;
  position: number;
  folder: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoutineExerciseRow {
  id: string;
  routine_id: string;
  exercise_id: string;
  position: number;
  superset_group: number | null;
  scheme_id: string | null;
  notes: string | null;
}

export interface RoutineSetRow {
  id: string;
  routine_exercise_id: string;
  position: number;
  type: SetType;
  rep_min: number | null;
  rep_max: number | null;
  to_failure: number;
  rir: number | null;
  rest_after_s: number | null;
  target_duration_s: number | null;
}

export interface RoutineFull {
  routine: RoutineRow;
  exercises: { re: RoutineExerciseRow; exercise: ExerciseRow; sets: RoutineSetRow[] }[];
}

/** One planned set as the builder edits it. */
export interface DraftSet {
  type: SetType;
  rep_min: number | null;
  rep_max: number | null;
  to_failure: boolean;
  /** Reps to leave in the tank (null = no target). */
  rir?: number | null;
  rest_after_s: number | null;
  /** Timed exercises only (plank, cardio, carries). */
  target_duration_s?: number | null;
}

export interface DraftExercise {
  exercise_id: string;
  notes: string | null;
  /** The scheme these sets were copied from: a label only, never re-read. */
  scheme_id?: string | null;
  sets: DraftSet[];
}

export interface RoutineDraft {
  /** null for a new routine. */
  id: string | null;
  name: string;
  notes: string | null;
  folder: string | null;
  exercises: DraftExercise[];
}

export interface RoutineSummary {
  routine: RoutineRow;
  exerciseNames: string[];
  /** Planned sets, warm-ups excluded (the same rule as everywhere else). */
  setCount: number;
}

export const MY_ROUTINES = 'My routines';

export class RoutineValidationError extends Error {}

/* ───────── Reading ───────── */

/** Every routine with its exercise names and set count, by folder ("My routines" first) then position. */
export async function listRoutines(db: Db): Promise<RoutineSummary[]> {
  const routines = await db.getAllAsync<RoutineRow>(
    `SELECT * FROM routines ORDER BY folder IS NOT NULL, folder COLLATE NOCASE, position, created_at`,
  );
  if (routines.length === 0) return [];
  const names = await db.getAllAsync<{ routine_id: string; name: string }>(
    `SELECT re.routine_id, e.name FROM routine_exercises re JOIN exercises e ON e.id = re.exercise_id
     ORDER BY re.routine_id, re.position`,
  );
  const counts = await db.getAllAsync<{ routine_id: string; n: number }>(
    `SELECT re.routine_id, COUNT(*) AS n FROM routine_sets rs
     JOIN routine_exercises re ON re.id = rs.routine_exercise_id
     WHERE rs.type != 'warmup' GROUP BY re.routine_id`,
  );
  return routines.map((routine) => ({
    routine,
    exerciseNames: names.filter((n) => n.routine_id === routine.id).map((n) => n.name),
    setCount: counts.find((c) => c.routine_id === routine.id)?.n ?? 0,
  }));
}

/** Groups summaries by folder, keeping listRoutines' order. */
export function groupByFolder(list: RoutineSummary[]): { folder: string | null; routines: RoutineSummary[] }[] {
  const groups: { folder: string | null; routines: RoutineSummary[] }[] = [];
  for (const r of list) {
    const g = groups.find((x) => x.folder === r.routine.folder);
    if (g) g.routines.push(r);
    else groups.push({ folder: r.routine.folder, routines: [r] });
  }
  return groups;
}

export async function listFolders(db: Db): Promise<string[]> {
  const rows = await db.getAllAsync<{ folder: string }>(
    `SELECT DISTINCT folder FROM routines WHERE folder IS NOT NULL ORDER BY folder COLLATE NOCASE`,
  );
  return rows.map((r) => r.folder);
}

export async function getRoutine(db: Db, id: string): Promise<RoutineFull | null> {
  const routine = await db.getFirstAsync<RoutineRow>(`SELECT * FROM routines WHERE id = ?`, id);
  if (!routine) return null;
  const res = await db.getAllAsync<RoutineExerciseRow>(
    `SELECT * FROM routine_exercises WHERE routine_id = ? ORDER BY position`,
    id,
  );
  const exercises = await db.getAllAsync<ExerciseRow>(
    `SELECT DISTINCT e.* FROM exercises e JOIN routine_exercises re ON re.exercise_id = e.id WHERE re.routine_id = ?`,
    id,
  );
  const sets = await db.getAllAsync<RoutineSetRow>(
    `SELECT rs.* FROM routine_sets rs JOIN routine_exercises re ON re.id = rs.routine_exercise_id
     WHERE re.routine_id = ? ORDER BY rs.position`,
    id,
  );
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return {
    routine,
    exercises: res.map((re) => ({
      re,
      exercise: byId.get(re.exercise_id)!,
      sets: sets.filter((s) => s.routine_exercise_id === re.id),
    })),
  };
}

export function toDraftSet(s: RoutineSetRow): DraftSet {
  return {
    type: s.type,
    rep_min: s.rep_min,
    rep_max: s.rep_max,
    to_failure: Boolean(s.to_failure),
    rir: s.rir,
    rest_after_s: s.rest_after_s,
    target_duration_s: s.target_duration_s,
  };
}

export function draftFromRoutine(full: RoutineFull): RoutineDraft {
  return {
    id: full.routine.id,
    name: full.routine.name,
    notes: full.routine.notes,
    folder: full.routine.folder,
    exercises: full.exercises.map(({ re, sets }) => ({
      exercise_id: re.exercise_id,
      notes: re.notes,
      scheme_id: re.scheme_id,
      sets: sets.map(toDraftSet),
    })),
  };
}

export function plannedSets(sets: DraftSet[]): PlannedSet[] {
  return sets.map((s) => ({
    type: s.type,
    target_rep_min: s.rep_min,
    target_rep_max: s.rep_max,
    target_to_failure: s.to_failure,
    target_rir: s.rir ?? null,
    rest_after_s: s.rest_after_s,
    target_duration_s: s.target_duration_s ?? null,
  }));
}

/* ───────── Writing ───────── */

export function validateDraft(d: RoutineDraft): string | null {
  if (!d.name.trim()) return 'Give the routine a name.';
  if (d.exercises.length === 0) return 'Add at least one exercise.';
  if (d.exercises.some((e) => e.sets.length === 0)) return 'Every exercise needs at least one set.';
  for (const e of d.exercises) {
    for (const s of e.sets) {
      if (s.rep_min != null && s.rep_max != null && s.rep_min > s.rep_max) return 'A rep range has min above max.';
    }
  }
  return null;
}

async function nextPosition(db: Db, folder: string | null): Promise<number> {
  const r = await db.getFirstAsync<{ p: number | null }>(
    `SELECT MAX(position) AS p FROM routines WHERE folder IS ?`,
    folder,
  );
  return (r?.p ?? -1) + 1;
}

/** Writes the routine row and replaces its exercises and sets. No transaction of its own. */
/** Writes a routine; callers wrap it in a transaction (saveRoutine, or an import of several). */
export async function writeRoutine(db: Db, draft: RoutineDraft, now: string): Promise<string> {
  const name = draft.name.trim();
  const notes = draft.notes?.trim() || null;
  let id = draft.id;
  if (id) {
    await db.runAsync(
      `UPDATE routines SET name = ?, notes = ?, folder = ?, updated_at = ? WHERE id = ?`,
      name,
      notes,
      draft.folder,
      now,
      id,
    );
    // Simpler than diffing: nothing hangs off routine rows (workouts keep their own copies).
    await db.runAsync(`DELETE FROM routine_exercises WHERE routine_id = ?`, id);
  } else {
    id = newId();
    await db.runAsync(
      `INSERT INTO routines (id, name, notes, folder, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      notes,
      draft.folder,
      await nextPosition(db, draft.folder),
      now,
      now,
    );
  }
  for (let i = 0; i < draft.exercises.length; i++) {
    const ex = draft.exercises[i];
    const reId = newId();
    await db.runAsync(
      `INSERT INTO routine_exercises (id, routine_id, exercise_id, position, scheme_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      reId,
      id,
      ex.exercise_id,
      i,
      ex.scheme_id ?? null,
      ex.notes?.trim() || null,
      now,
      now,
    );
    for (let j = 0; j < ex.sets.length; j++) {
      const s = ex.sets[j];
      await db.runAsync(
        `INSERT INTO routine_sets (id, routine_exercise_id, position, type, rep_min, rep_max, to_failure, rir, rest_after_s,
           target_duration_s, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(),
        reId,
        j,
        s.type,
        s.rep_min,
        s.rep_max,
        s.to_failure ? 1 : 0,
        s.rir ?? null,
        s.rest_after_s,
        s.target_duration_s ?? null,
        now,
        now,
      );
    }
  }
  return id;
}

/** Inserts or updates a routine in one transaction. Returns its id. */
export async function saveRoutine(db: Db, draft: RoutineDraft): Promise<string> {
  const problem = validateDraft(draft);
  if (problem) throw new RoutineValidationError(problem);
  let id = '';
  await runInTransaction(db, async () => {
    id = await writeRoutine(db, draft, nowIso());
  });
  return id;
}

export async function deleteRoutine(db: Db, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM routines WHERE id = ?`, id);
}

/** A copy named "<name> (copy)" in the same folder, placed last. */
export async function duplicateRoutine(db: Db, id: string): Promise<string | null> {
  const full = await getRoutine(db, id);
  if (!full) return null;
  const draft = { ...draftFromRoutine(full), id: null, name: `${full.routine.name} (copy)` };
  let newIdValue = '';
  await runInTransaction(db, async () => {
    newIdValue = await writeRoutine(db, draft, nowIso());
  });
  return newIdValue;
}

/** Moves a routine to another folder (null = "My routines"), at the end. */
export async function moveRoutine(db: Db, id: string, folder: string | null): Promise<void> {
  const f = folder?.trim() || null;
  await db.runAsync(
    `UPDATE routines SET folder = ?, position = ?, updated_at = ? WHERE id = ?`,
    f,
    await nextPosition(db, f),
    nowIso(),
    id,
  );
}

/**
 * Deletes a folder and every routine in it. Workouts done from them stay in history
 * (workouts.routine_id → null). Returns how many routines were deleted.
 */
export async function deleteFolder(db: Db, folder: string): Promise<number> {
  const r = await db.runAsync(`DELETE FROM routines WHERE folder = ?`, folder);
  return r.changes;
}

/** Renames a folder. Renaming onto an existing folder merges the two. */
export async function renameFolder(db: Db, from: string, to: string): Promise<void> {
  const name = to.trim();
  if (!name || name === from) return;
  await db.runAsync(`UPDATE routines SET folder = ?, updated_at = ? WHERE folder = ?`, name, nowIso(), from);
}

/** "Push / Pull / Legs", or "Push / Pull / Legs (2)" if that folder is taken. */
export async function uniqueFolderName(db: Db, wanted: string): Promise<string> {
  const taken = new Set(await listFolders(db));
  if (!taken.has(wanted)) return wanted;
  for (let n = 2; ; n++) if (!taken.has(`${wanted} (${n})`)) return `${wanted} (${n})`;
}

/** Copies a set of routines into a new folder (never overwrites). Returns the folder used. */
export async function addRoutinesToFolder(db: Db, folder: string, drafts: Omit<RoutineDraft, 'id' | 'folder'>[]): Promise<string> {
  const name = await uniqueFolderName(db, folder);
  await runInTransaction(db, async () => {
    const now = nowIso();
    for (const d of drafts) await writeRoutine(db, { ...d, id: null, folder: name }, now);
  });
  return name;
}

/* ───────── Workouts from routines and back ───────── */

/**
 * Starts a workout from a routine: named after it, linked by routine_id, every exercise added
 * with the routine's planned sets. Weights pre-fill from last time exactly as when adding by
 * hand. Throws ActiveWorkoutExistsError if a workout is already in progress.
 */
export async function startFromRoutine(
  db: Db,
  routineId: string,
  now: Date = new Date(),
  fallbackUnit: WeightUnit = 'lb',
): Promise<WorkoutRow> {
  const full = await getRoutine(db, routineId);
  if (!full) throw new Error('That routine no longer exists.');
  let workout: WorkoutRow | null = null;
  await runInTransaction(db, async () => {
    workout = await startWorkout(db, { name: full.routine.name, routineId, now });
    for (const { re, sets } of full.exercises) {
      const weId = await insertExercise(db, workout.id, re.exercise_id, plannedSets(sets.map(toDraftSet)), fallbackUnit, re.scheme_id);
      if (re.notes) {
        await db.runAsync(`UPDATE workout_exercises SET notes = ? WHERE id = ?`, re.notes, weId);
      }
    }
  });
  return workout!;
}

/**
 * "Repeat workout": starts a new workout with a past workout's exercises and the sets it did
 * (types and targets; weights pre-fill from history as usual). Not linked to a routine, so it
 * never asks to update one. Throws ActiveWorkoutExistsError if a workout is in progress.
 */
export async function startFromWorkout(
  db: Db,
  workoutId: string,
  now: Date = new Date(),
  fallbackUnit: WeightUnit = 'lb',
): Promise<WorkoutRow> {
  const source = await db.getFirstAsync<WorkoutRow>(`SELECT * FROM workouts WHERE id = ?`, workoutId);
  if (!source) throw new Error('That workout no longer exists.');
  const shape = await workoutShape(db, workoutId, true);
  let workout: WorkoutRow | null = null;
  await runInTransaction(db, async () => {
    workout = await startWorkout(db, { name: source.name, now });
    for (const ex of shape) {
      await insertExercise(db, workout.id, ex.exercise_id, plannedSets(ex.sets), fallbackUnit, ex.scheme_id ?? null);
    }
  });
  return workout!;
}

/**
 * The shape of a workout as a routine: its exercises in order and every set's type and targets.
 * `completedOnly` keeps just the ticked sets (for "Save as routine" after finishing).
 */
export async function workoutShape(db: Db, workoutId: string, completedOnly = false): Promise<DraftExercise[]> {
  const wes = await db.getAllAsync<{ id: string; exercise_id: string; scheme_id: string | null }>(
    `SELECT id, exercise_id, scheme_id FROM workout_exercises WHERE workout_id = ? ORDER BY position`,
    workoutId,
  );
  const sets = await db.getAllAsync<{
    workout_exercise_id: string;
    type: SetType;
    target_rep_min: number | null;
    target_rep_max: number | null;
    target_to_failure: number;
    target_rir: number | null;
    rest_after_s: number | null;
    target_duration_s: number | null;
    completed: number;
  }>(
    `SELECT s.* FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ? ORDER BY s.position`,
    workoutId,
  );
  return wes
    .map((we) => ({
      exercise_id: we.exercise_id,
      notes: null,
      scheme_id: we.scheme_id,
      sets: sets
        .filter((s) => s.workout_exercise_id === we.id && (!completedOnly || s.completed))
        .map((s) => ({
          type: s.type,
          rep_min: s.target_rep_min,
          rep_max: s.target_rep_max,
          to_failure: Boolean(s.target_to_failure),
          rir: s.target_rir,
          rest_after_s: s.rest_after_s,
          target_duration_s: s.target_duration_s,
        })),
    }))
    .filter((e) => e.sets.length > 0);
}

/** Builds a routine from a finished workout's completed sets. Returns its id. */
export async function routineFromWorkout(db: Db, workoutId: string, name: string, folder: string | null = null): Promise<string> {
  const exercises = await workoutShape(db, workoutId, true);
  const id = await saveRoutine(db, { id: null, name, notes: null, folder, exercises });
  // Link it only if it had no routine: re-pointing a program workout would break "Up next".
  await db.runAsync(
    `UPDATE workouts SET routine_id = ?, updated_at = ? WHERE id = ? AND routine_id IS NULL`,
    id,
    nowIso(),
    workoutId,
  );
  return id;
}

export interface RoutineDiff {
  added: string[];
  removed: string[];
  /** An exercise replaced by another in the same place: "Bench Press → Dumbbell Bench Press". */
  swapped: { from: string; to: string }[];
  /** Working-set count changes, e.g. Bench Press 3 → 4. */
  sets: { name: string; from: number; to: number }[];
  /** Exercises whose set scheme changed. */
  schemes: string[];
  /** Timed exercises with a different target time. */
  targets: string[];
  reordered: boolean;
}

const workCount = (sets: DraftSet[]) => sets.filter((s) => s.type !== 'warmup').length;

/** Pairs each exercise with its nth occurrence on the other side (an exercise may appear twice). */
function occurrenceKeys(ids: string[]): string[] {
  const seen = new Map<string, number>();
  return ids.map((id) => {
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return `${id}#${n}`;
  });
}

/**
 * A working set's target time differs. A workout set without one has no opinion: a workout can't
 * clear a target, so null only means the exercise was added there by hand.
 */
function targetsChanged(routine: DraftSet[], workout: DraftSet[]): boolean {
  const work = routine.filter((s) => s.type !== 'warmup');
  return workout
    .filter((s) => s.type !== 'warmup')
    .some((s, k) => k < work.length && s.target_duration_s != null && s.target_duration_s !== (work[k].target_duration_s ?? null));
}

/**
 * Structural differences between a routine and a workout's shape: exercises added or removed,
 * working-set counts, target times, order. Reps, weights and rep targets never count, so the prompt
 * doesn't nag.
 */
export function routineDiff(routine: RoutineFull, shape: DraftExercise[], names: Map<string, string>): RoutineDiff {
  const rKeys = occurrenceKeys(routine.exercises.map((e) => e.re.exercise_id));
  const wKeys = occurrenceKeys(shape.map((e) => e.exercise_id));
  const nameOf = (key: string) => names.get(key.split('#')[0]) ?? 'Exercise';
  const addedKeys = wKeys.filter((k) => !rKeys.includes(k));
  const removedKeys = rKeys.filter((k) => !wKeys.includes(k));
  // Removed at position i and added at the same position i: a swap, not "1 added, 1 removed".
  const swapped: RoutineDiff['swapped'] = [];
  for (const rk of [...removedKeys]) {
    const i = rKeys.indexOf(rk);
    const wk = wKeys[i];
    if (wk == null || !addedKeys.includes(wk)) continue;
    swapped.push({ from: nameOf(rk), to: nameOf(wk) });
    removedKeys.splice(removedKeys.indexOf(rk), 1);
    addedKeys.splice(addedKeys.indexOf(wk), 1);
  }
  const added = addedKeys.map(nameOf);
  const removed = removedKeys.map(nameOf);
  const sets: RoutineDiff['sets'] = [];
  const schemes: string[] = [];
  const targets: string[] = [];
  rKeys.forEach((k, i) => {
    const j = wKeys.indexOf(k);
    if (j < 0) return;
    if ((routine.exercises[i].re.scheme_id ?? null) !== (shape[j].scheme_id ?? null)) schemes.push(nameOf(k));
    const from = workCount(routine.exercises[i].sets.map(toDraftSet));
    const to = workCount(shape[j].sets);
    if (from !== to) sets.push({ name: nameOf(k), from, to });
    if (targetsChanged(routine.exercises[i].sets.map(toDraftSet), shape[j].sets)) targets.push(nameOf(k));
  });
  const common = wKeys.filter((k) => rKeys.includes(k));
  const reordered = common.join() !== rKeys.filter((k) => wKeys.includes(k)).join();
  return { added, removed, swapped, sets, schemes, targets, reordered };
}

export function diffHasChanges(d: RoutineDiff): boolean {
  return d.added.length > 0 || d.removed.length > 0 || d.swapped.length > 0 || d.sets.length > 0 || d.schemes.length > 0 || d.targets.length > 0 || d.reordered;
}

/** "1 exercise added (Dips), Bench Press: 3 → 4 sets." */
export function describeDiff(d: RoutineDiff): string {
  const parts: string[] = [];
  const list = (names: string[]) => names.join(', ');
  for (const s of d.swapped) parts.push(`${s.from} → ${s.to}`);
  if (d.added.length) parts.push(`${d.added.length} ${d.added.length === 1 ? 'exercise' : 'exercises'} added (${list(d.added)})`);
  if (d.removed.length) parts.push(`${d.removed.length} removed (${list(d.removed)})`);
  for (const s of d.sets) parts.push(`${s.name}: ${s.from} → ${s.to} sets`);
  if (d.schemes.length) parts.push(`new scheme for ${list(d.schemes)}`);
  if (d.targets.length) parts.push(`new target time for ${list(d.targets)}`);
  if (d.reordered) parts.push('new exercise order');
  return parts.length ? `${parts.join(', ')}.` : '';
}

/**
 * Applies a workout's structure to its routine: exercises in the workout's order; an exercise
 * the routine already had keeps its own planned sets, trimmed or extended (copying its last set)
 * to the new count; new exercises take the workout's targets. When the scheme changed in the
 * workout, the working sets and scheme come from the workout (the old sets belong to the old
 * scheme). Weights are never stored.
 */
export async function updateRoutineFromShape(db: Db, routineId: string, shape: DraftExercise[]): Promise<void> {
  const full = await getRoutine(db, routineId);
  if (!full) return;
  const current = draftFromRoutine(full);
  const rKeys = occurrenceKeys(current.exercises.map((e) => e.exercise_id));
  const wKeys = occurrenceKeys(shape.map((e) => e.exercise_id));
  const exercises = shape.map((w, i) => {
    const r = current.exercises[rKeys.indexOf(wKeys[i])];
    if (!r) return w;
    const warm = r.sets.filter((s) => s.type === 'warmup');
    const work = r.sets.filter((s) => s.type !== 'warmup');
    const wantWarm = w.sets.filter((s) => s.type === 'warmup').length;
    const wantWork = workCount(w.sets);
    const resize = (list: DraftSet[], n: number, fallback: DraftSet[]) =>
      Array.from({ length: n }, (_, k) => list[k] ?? list[list.length - 1] ?? fallback[k] ?? fallback[fallback.length - 1]);
    const newScheme = (w.scheme_id ?? null) !== (r.scheme_id ?? null);
    const wWork = w.sets.filter((s) => s.type !== 'warmup');
    return {
      ...r,
      scheme_id: w.scheme_id ?? null,
      sets: [
        ...resize(warm, wantWarm, w.sets.filter((s) => s.type === 'warmup')),
        ...(newScheme
          ? wWork
          : resize(work, wantWork, wWork).map((s, k) => {
              const target = wWork[k]?.target_duration_s;
              return target == null ? s : { ...s, target_duration_s: target };
            })),
      ],
    };
  });
  await runInTransaction(db, async () => {
    await writeRoutine(db, { ...current, exercises }, nowIso());
  });
}

/**
 * The routine after the one in this folder most recently finished (wrapping round), or null
 * when nothing in the folder has been done yet.
 */
export async function nextInFolder(db: Db, folder: string | null): Promise<RoutineRow | null> {
  const routines = await db.getAllAsync<RoutineRow>(
    `SELECT * FROM routines WHERE folder IS ? ORDER BY position, created_at`,
    folder,
  );
  if (routines.length === 0) return null;
  const last = await db.getFirstAsync<{ routine_id: string }>(
    `SELECT w.routine_id FROM workouts w JOIN routines r ON r.id = w.routine_id
     WHERE w.status = 'done' AND r.folder IS ? ORDER BY w.started_at DESC LIMIT 1`,
    folder,
  );
  if (!last) return null;
  const i = routines.findIndex((r) => r.id === last.routine_id);
  return routines[(i + 1) % routines.length];
}

/** "Up next" for the Workout tab: from the folder of the most recent routine workout. */
export async function upNext(db: Db): Promise<{ routine: RoutineRow; exerciseCount: number } | null> {
  const last = await db.getFirstAsync<{ folder: string | null }>(
    `SELECT r.folder FROM workouts w JOIN routines r ON r.id = w.routine_id
     WHERE w.status = 'done' ORDER BY w.started_at DESC LIMIT 1`,
  );
  if (!last) return null;
  const routine = await nextInFolder(db, last.folder);
  if (!routine) return null;
  const n = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM routine_exercises WHERE routine_id = ?`,
    routine.id,
  );
  return { routine, exerciseCount: n?.n ?? 0 };
}
