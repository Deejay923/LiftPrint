import { SEED_EXERCISES, SEED_VERSION, seedExerciseId } from '@/data/exercises';
import { nowIso } from '@/lib/dates';

import type { Db } from './types';

export const SCHEMA_VERSION = 1;

/** Tables in parent-before-child order. Backups insert in this order and delete in reverse. */
export const TABLES = [
  'settings',
  'exercises',
  'routines',
  'routine_exercises',
  'workouts',
  'workout_exercises',
  'sets',
  'foods',
  'diary_entries',
  'body_weights',
] as const;
export type TableName = (typeof TABLES)[number];

const TS = `created_at TEXT NOT NULL, updated_at TEXT NOT NULL`;

const V1 = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  primary_muscle TEXT NOT NULL,
  secondary_muscles TEXT NOT NULL DEFAULT '[]',
  equipment TEXT NOT NULL,
  log_type TEXT NOT NULL DEFAULT 'weight_reps',
  steps TEXT NOT NULL DEFAULT '[]',
  cues TEXT NOT NULL DEFAULT '[]',
  mistakes TEXT NOT NULL DEFAULT '[]',
  is_custom INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  ${TS}
);

CREATE TABLE IF NOT EXISTS routines (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  notes TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  ${TS}
);

CREATE TABLE IF NOT EXISTS routine_exercises (
  id TEXT PRIMARY KEY NOT NULL,
  routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  position INTEGER NOT NULL,
  target_sets INTEGER NOT NULL DEFAULT 3,
  rep_min INTEGER,
  rep_max INTEGER,
  rest_seconds INTEGER,
  ${TS}
);

CREATE TABLE IF NOT EXISTS workouts (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  routine_id TEXT REFERENCES routines(id) ON DELETE SET NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  local_date TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  ${TS}
);

CREATE TABLE IF NOT EXISTS workout_exercises (
  id TEXT PRIMARY KEY NOT NULL,
  workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  position INTEGER NOT NULL,
  rest_seconds INTEGER,
  rep_min INTEGER,
  rep_max INTEGER,
  notes TEXT,
  ${TS}
);

CREATE TABLE IF NOT EXISTS sets (
  id TEXT PRIMARY KEY NOT NULL,
  workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'normal',
  weight_kg REAL,
  weight_input REAL,
  input_unit TEXT,
  reps INTEGER,
  duration_s INTEGER,
  distance_m REAL,
  completed INTEGER NOT NULL DEFAULT 0,
  ${TS}
);

CREATE TABLE IF NOT EXISTS foods (
  id TEXT PRIMARY KEY NOT NULL,
  source TEXT NOT NULL,
  source_id TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  brand TEXT,
  base TEXT NOT NULL DEFAULT 'g',
  kcal REAL NOT NULL,
  protein REAL NOT NULL DEFAULT 0,
  carbs REAL NOT NULL DEFAULT 0,
  fat REAL NOT NULL DEFAULT 0,
  fiber REAL,
  servings TEXT NOT NULL DEFAULT '[]',
  last_used_at TEXT,
  ${TS}
);

CREATE TABLE IF NOT EXISTS diary_entries (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  meal TEXT NOT NULL,
  food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  amount REAL,
  unit TEXT,
  kcal REAL NOT NULL,
  protein REAL NOT NULL DEFAULT 0,
  carbs REAL NOT NULL DEFAULT 0,
  fat REAL NOT NULL DEFAULT 0,
  fiber REAL,
  ${TS}
);

CREATE TABLE IF NOT EXISTS body_weights (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL UNIQUE,
  weight_kg REAL NOT NULL,
  weight_input REAL,
  input_unit TEXT,
  source TEXT NOT NULL DEFAULT 'app',
  ${TS}
);

CREATE INDEX IF NOT EXISTS idx_sets_we ON sets(workout_exercise_id);
CREATE INDEX IF NOT EXISTS idx_we_exercise ON workout_exercises(exercise_id);
CREATE INDEX IF NOT EXISTS idx_we_workout ON workout_exercises(workout_id);
CREATE INDEX IF NOT EXISTS idx_workouts_started ON workouts(started_at);
CREATE INDEX IF NOT EXISTS idx_workouts_status ON workouts(status);
CREATE INDEX IF NOT EXISTS idx_re_routine ON routine_exercises(routine_id);
CREATE INDEX IF NOT EXISTS idx_diary_date ON diary_entries(date);
CREATE INDEX IF NOT EXISTS idx_foods_barcode ON foods(barcode);
CREATE INDEX IF NOT EXISTS idx_foods_last_used ON foods(last_used_at);
`;

/** Runs on every launch (SQLiteProvider onInit). Idempotent. */
export async function migrateDb(db: Db): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;

  if (version < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(V1);
    });
    version = 1;
  }
  // Future: if (version < 2) { ... version = 2; }

  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  await seedExercises(db);
}

/**
 * Upserts the built-in exercise library when SEED_VERSION changes. Built-ins use stable ids
 * (seed:<slug>) so backups and merges never duplicate them. Custom exercises are untouched.
 */
export async function seedExercises(db: Db): Promise<void> {
  const current = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'seedVersion'`,
  );
  if (current && Number(JSON.parse(current.value)) >= SEED_VERSION) return;

  const now = nowIso();
  await db.withTransactionAsync(async () => {
    for (const ex of SEED_EXERCISES) {
      await db.runAsync(
        `INSERT INTO exercises (id, name, primary_muscle, secondary_muscles, equipment, log_type,
           steps, cues, mistakes, is_custom, archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name, primary_muscle = excluded.primary_muscle,
           secondary_muscles = excluded.secondary_muscles, equipment = excluded.equipment,
           log_type = excluded.log_type, steps = excluded.steps, cues = excluded.cues,
           mistakes = excluded.mistakes, updated_at = excluded.updated_at`,
        seedExerciseId(ex.slug),
        ex.name,
        ex.primary,
        JSON.stringify(ex.secondary ?? []),
        ex.equipment,
        ex.logType ?? 'weight_reps',
        JSON.stringify(ex.steps ?? []),
        JSON.stringify(ex.cues ?? []),
        JSON.stringify(ex.mistakes ?? []),
        now,
        now,
      );
    }
    await db.runAsync(
      `INSERT INTO settings (key, value, updated_at) VALUES ('seedVersion', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      JSON.stringify(SEED_VERSION),
      now,
    );
  });
}
