import { movementById, type Equipment, type Muscle } from '@/data/exercises';
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';
import { buildMovements, cleanValue, MAX_VALUE_LENGTH, normaliseValues, sameWay, type ExerciseWay, type JoinRow } from '@/lib/movementView';

import type { Db, LoadType, LogType, TrackMode } from './types';

export interface ExerciseRow {
  id: string;
  name: string;
  primary_muscle: Muscle;
  secondary_muscles: string;
  equipment: Equipment;
  log_type: LogType;
  steps: string;
  cues: string;
  mistakes: string;
  is_custom: number;
  archived: number;
  is_compound: number;
  load_type: LoadType;
  is_unilateral: number;
  compound_override: number | null;
  unilateral_override: number | null;
  setup_note: string | null;
  weaker_side: 'L' | 'R' | null;
  default_scheme_id: string | null;
  /** Weight + time exercises only: null/'duration' = time, or 'distance' / 'both' (V12). */
  track_mode: TrackMode | null;
  /** Your own photo: a file name in the app's document directory (see src/lib/photos.ts). */
  photo_uri: string | null;
  /**
   * V14, custom exercises only: the built-in movement it joined (its permanent id) and its values
   * there as JSON (axis id → value). NULL on seeds and unjoined customs. Read via customWay().
   */
  movement_id: string | null;
  axis_values: string | null;
}

export async function listExercises(db: Db): Promise<ExerciseRow[]> {
  return db.getAllAsync<ExerciseRow>(`SELECT * FROM exercises WHERE archived = 0 ORDER BY name COLLATE NOCASE`);
}

export async function getExercise(db: Db, id: string): Promise<ExerciseRow | null> {
  return db.getFirstAsync<ExerciseRow>(`SELECT * FROM exercises WHERE id = ?`, id);
}

export interface NewCustomExercise {
  name: string;
  primary_muscle: Muscle;
  equipment: Equipment;
  log_type: LogType;
  load_type: LoadType;
  is_compound: boolean;
  is_unilateral: boolean;
  /** Join a built-in movement as one more way (see resolveExerciseWay). */
  way?: ExerciseWay | null;
}

export class DuplicateExerciseError extends Error {}

/** A way a custom exercise can't join with (unknown movement, a typed value too long). */
export class WayError extends Error {
  name = 'WayError';
}

/** The way a custom exercise would join is already in the list: use `existing` instead. */
export class DuplicateWayError extends WayError {
  name = 'DuplicateWayError';
  constructor(readonly existing: { id: string; name: string }) {
    super(`That's ${existing.name}, already in the list.`);
  }
}

/** Custom exercises that joined a movement (not archived): what buildMovements adds to MOVEMENTS. */
export async function listJoinedCustoms(db: Db): Promise<JoinRow[]> {
  return db.getAllAsync<JoinRow>(
    `SELECT id, name, is_custom, archived, movement_id, axis_values FROM exercises
     WHERE is_custom = 1 AND archived = 0 AND movement_id IS NOT NULL ORDER BY name COLLATE NOCASE`,
  );
}

/**
 * Checks a way before a custom exercise joins with it, and returns it as it will be stored: the
 * movement's own axes only, typed values trimmed and spelled like an existing value when they
 * match one ("cable" → "Cable"). Throws WayError for an unknown movement or a typed value over
 * MAX_VALUE_LENGTH, and DuplicateWayError when a built-in way or another custom (`selfId` aside)
 * is already that combination.
 */
export async function resolveExerciseWay(db: Db, way: ExerciseWay, selfId?: string): Promise<ExerciseWay> {
  if (!movementById(way.movementId)) throw new WayError('That movement no longer exists.');
  for (const v of Object.values(way.values)) {
    if (typeof v === 'string' && cleanValue(v).length > MAX_VALUE_LENGTH) throw new WayError(`Keep each choice to ${MAX_VALUE_LENGTH} characters.`);
  }
  const others = (await listJoinedCustoms(db)).filter((r) => r.id !== selfId);
  const movement = buildMovements(others).find((m) => m.id === way.movementId)!;
  const values = normaliseValues(movement, way.values);
  const same = sameWay(movement, values, selfId);
  if (same) {
    const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM exercises WHERE id = ?`, same.id);
    throw new DuplicateWayError({ id: same.id, name: row?.name ?? same.label });
  }
  return { movementId: movement.id, values };
}

export async function createCustomExercise(db: Db, input: NewCustomExercise): Promise<ExerciseRow> {
  const name = input.name.trim();
  if (!name) throw new Error('Give the exercise a name.');
  const clash = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM exercises WHERE name = ? COLLATE NOCASE AND archived = 0`,
    name,
  );
  if (clash) throw new DuplicateExerciseError(`"${name}" already exists.`);
  const way = input.way ? await resolveExerciseWay(db, input.way) : null;
  const id = newId();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO exercises (id, name, primary_muscle, equipment, log_type, load_type, is_compound, is_unilateral,
       is_custom, movement_id, axis_values, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    id, name, input.primary_muscle, input.equipment, input.log_type, input.load_type,
    input.is_compound ? 1 : 0, input.is_unilateral ? 1 : 0,
    way?.movementId ?? null, way ? JSON.stringify(way.values) : null, now, now,
  );
  return (await getExercise(db, id))!;
}

/**
 * Joins a custom exercise to a movement, moves it to another way, or (null) takes it out. Custom
 * exercises only: a built-in's movement lives in code. Bumps updated_at so a merge import keeps
 * the newer choice. Returns the way as stored. Same checks as resolveExerciseWay.
 */
export async function setExerciseWay(db: Db, id: string, way: ExerciseWay | null): Promise<ExerciseWay | null> {
  const row = await db.getFirstAsync<{ is_custom: number }>(`SELECT is_custom FROM exercises WHERE id = ?`, id);
  if (!row) throw new Error('That exercise no longer exists.');
  if (!row.is_custom) throw new Error("A built-in exercise's movement can't be changed.");
  const stored = way ? await resolveExerciseWay(db, way, id) : null;
  await db.runAsync(
    `UPDATE exercises SET movement_id = ?, axis_values = ?, updated_at = ? WHERE id = ?`,
    stored?.movementId ?? null,
    stored ? JSON.stringify(stored.values) : null,
    nowIso(),
    id,
  );
  return stored;
}

/** The user-owned columns; a seed update never overwrites these. */
export type ExercisePrefs = Partial<
  Pick<ExerciseRow, 'setup_note' | 'weaker_side' | 'compound_override' | 'unilateral_override' | 'default_scheme_id' | 'photo_uri' | 'track_mode'>
>;

const PREF_COLUMNS = ['setup_note', 'weaker_side', 'compound_override', 'unilateral_override', 'default_scheme_id', 'photo_uri', 'track_mode'];

export async function updateExercisePrefs(db: Db, id: string, prefs: ExercisePrefs): Promise<void> {
  const cols = Object.keys(prefs).filter((k) => PREF_COLUMNS.includes(k));
  if (cols.length === 0) return;
  await db.runAsync(
    `UPDATE exercises SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...cols.map((c) => (prefs as Record<string, string | number | null>)[c] ?? null),
    nowIso(),
    id,
  );
}

/**
 * Exercise id → when it was last used (ms): the latest workout start in which the exercise has at
 * least one completed set (an exercise added and skipped isn't "used"). One grouped query; load it
 * once per screen focus, the search turns it into per-movement last-used.
 */
export async function loadLastDone(db: Db): Promise<Map<string, number>> {
  const rows = await db.getAllAsync<{ exercise_id: string; at: string }>(
    `SELECT we.exercise_id, MAX(w.started_at) AS at
     FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE s.completed = 1 GROUP BY we.exercise_id`,
  );
  return new Map(rows.map((r) => [r.exercise_id, Date.parse(r.at)]));
}
