import type { Equipment, Muscle } from '@/data/exercises';
import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';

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
}

export class DuplicateExerciseError extends Error {}

export async function createCustomExercise(db: Db, input: NewCustomExercise): Promise<ExerciseRow> {
  const name = input.name.trim();
  if (!name) throw new Error('Give the exercise a name.');
  const clash = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM exercises WHERE name = ? COLLATE NOCASE AND archived = 0`,
    name,
  );
  if (clash) throw new DuplicateExerciseError(`"${name}" already exists.`);
  const id = newId();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO exercises (id, name, primary_muscle, equipment, log_type, load_type, is_compound, is_unilateral,
       is_custom, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    id, name, input.primary_muscle, input.equipment, input.log_type, input.load_type,
    input.is_compound ? 1 : 0, input.is_unilateral ? 1 : 0, now, now,
  );
  return (await getExercise(db, id))!;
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
