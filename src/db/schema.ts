import { SEED_EXERCISES, SEED_VERSION, seedExerciseId, seedFlags } from '@/data/exercises';
import { nowIso, toLocalDate } from '@/lib/dates';
import { bmr, defaultPaceKg, suggestGoals, tdee, type BodyProfile } from '@/lib/tdee';

import { ensureBuiltinSchemes } from './schemes';
import { DEFAULT_SETTINGS } from './settings';
import { backfillBarcodeNorm, normaliseServingKeys } from './foods';
import type { Db } from './types';

export const SCHEMA_VERSION = 14;

/** Tables in parent-before-child order. Backups insert in this order and delete in reverse. */
export const TABLES = [
  'settings',
  'set_schemes',
  'exercises',
  'routines',
  'routine_exercises',
  'routine_sets',
  'workouts',
  'workout_exercises',
  'sets',
  'foods',
  'saved_meals',
  'saved_meal_items',
  'diary_entries',
  'body_weights',
  'body_measurements',
  'health_days',
  'watch_sessions',
  'goal_history',
  'progress_photos',
] as const;
export type TableName = (typeof TABLES)[number];

/** Each table's row identity: the merge conflict target and the key a tombstone records. */
export const TABLE_KEY: Record<TableName, string> = {
  settings: 'key',
  set_schemes: 'id',
  exercises: 'id',
  routines: 'id',
  routine_exercises: 'id',
  routine_sets: 'id',
  workouts: 'id',
  workout_exercises: 'id',
  sets: 'id',
  foods: 'id',
  saved_meals: 'id',
  saved_meal_items: 'id',
  diary_entries: 'id',
  body_weights: 'date',
  body_measurements: 'date',
  health_days: 'date',
  watch_sessions: 'id',
  goal_history: 'date',
  progress_photos: 'id',
};

const TS = `created_at TEXT NOT NULL, updated_at TEXT NOT NULL`;

/** Exported only so tests can build a v1 database and upgrade it. */
export const V1 = `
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

/** Workout and routine tables that V2 rebuilds. V1 had no UI that wrote to them. */
const V2_REBUILT = ['sets', 'workout_exercises', 'workouts', 'routine_exercises'] as const;

const V2 = `
CREATE TABLE IF NOT EXISTS set_schemes (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  sets TEXT NOT NULL DEFAULT '[]',
  is_builtin INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  ${TS}
);

ALTER TABLE exercises ADD COLUMN is_compound INTEGER NOT NULL DEFAULT 0;
ALTER TABLE exercises ADD COLUMN load_type TEXT NOT NULL DEFAULT 'total';
ALTER TABLE exercises ADD COLUMN is_unilateral INTEGER NOT NULL DEFAULT 0;
ALTER TABLE exercises ADD COLUMN compound_override INTEGER;
ALTER TABLE exercises ADD COLUMN unilateral_override INTEGER;
ALTER TABLE exercises ADD COLUMN setup_note TEXT;
ALTER TABLE exercises ADD COLUMN weaker_side TEXT;
ALTER TABLE exercises ADD COLUMN default_scheme_id TEXT REFERENCES set_schemes(id) ON DELETE SET NULL;

DROP TABLE sets;
DROP TABLE workout_exercises;
DROP TABLE workouts;
DROP TABLE routine_exercises;

CREATE TABLE routine_exercises (
  id TEXT PRIMARY KEY NOT NULL,
  routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  position INTEGER NOT NULL,
  superset_group INTEGER,
  scheme_id TEXT REFERENCES set_schemes(id) ON DELETE SET NULL,
  notes TEXT,
  ${TS}
);

CREATE TABLE routine_sets (
  id TEXT PRIMARY KEY NOT NULL,
  routine_exercise_id TEXT NOT NULL REFERENCES routine_exercises(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'working',
  rep_min INTEGER,
  rep_max INTEGER,
  to_failure INTEGER NOT NULL DEFAULT 0,
  rir INTEGER,
  rest_after_s INTEGER,
  ${TS}
);

CREATE TABLE workouts (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  routine_id TEXT REFERENCES routines(id) ON DELETE SET NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  local_date TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  rest_until TEXT,
  ${TS}
);

CREATE TABLE workout_exercises (
  id TEXT PRIMARY KEY NOT NULL,
  workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  position INTEGER NOT NULL,
  superset_group INTEGER,
  scheme_id TEXT REFERENCES set_schemes(id) ON DELETE SET NULL,
  notes TEXT,
  ${TS}
);

CREATE TABLE sets (
  id TEXT PRIMARY KEY NOT NULL,
  workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'working',
  weight_kg REAL,
  weight_input REAL,
  input_unit TEXT,
  right_weight_kg REAL,
  right_weight_input REAL,
  reps INTEGER,
  reps_left INTEGER,
  reps_right INTEGER,
  bodyweight_kg REAL,
  duration_s INTEGER,
  distance_m REAL,
  target_rep_min INTEGER,
  target_rep_max INTEGER,
  target_to_failure INTEGER NOT NULL DEFAULT 0,
  target_rir INTEGER,
  rest_after_s INTEGER,
  completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  ${TS}
);

CREATE INDEX IF NOT EXISTS idx_sets_we ON sets(workout_exercise_id);
CREATE INDEX IF NOT EXISTS idx_we_exercise ON workout_exercises(exercise_id);
CREATE INDEX IF NOT EXISTS idx_we_workout ON workout_exercises(workout_id);
CREATE INDEX IF NOT EXISTS idx_workouts_started ON workouts(started_at);
CREATE INDEX IF NOT EXISTS idx_workouts_status ON workouts(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_workouts_one_active ON workouts(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_re_routine ON routine_exercises(routine_id);
CREATE INDEX IF NOT EXISTS idx_rs_re ON routine_sets(routine_exercise_id);
`;

/** Routine folders (null = "My routines"; starter programs use the program name). */
const V3 = `
ALTER TABLE routines ADD COLUMN folder TEXT;
CREATE INDEX IF NOT EXISTS idx_workouts_routine ON workouts(routine_id);
`;

/**
 * V4 (stage 3b): your own exercise photo, and cardio machine settings on sets. Speed is stored in
 * km/h and shown in mph or km/h (it follows the distance unit), like weights in kg.
 */
const V4_COLUMNS: { table: 'exercises' | 'sets'; name: string; type: string }[] = [
  { table: 'exercises', name: 'photo_uri', type: 'TEXT' },
  { table: 'sets', name: 'incline_pct', type: 'REAL' },
  { table: 'sets', name: 'speed_kmh', type: 'REAL' },
  { table: 'sets', name: 'resistance', type: 'REAL' },
];

/**
 * V5 (stage 5, food diary). foods.base gains 'serving' (nutrients per 1 serving, for foods whose
 * weight is unknown). Diary entries keep the typed quantity, a position within the meal and the
 * serving label as logged. Saved meals are snapshots, like entries.
 */
const V5_COLUMNS: { table: string; name: string; type: string }[] = [
  { table: 'foods', name: 'last_quantity', type: 'REAL' },
  { table: 'foods', name: 'last_unit', type: 'TEXT' },
  { table: 'diary_entries', name: 'quantity', type: 'REAL NOT NULL DEFAULT 1' },
  { table: 'diary_entries', name: 'position', type: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'diary_entries', name: 'unit_label', type: 'TEXT' },
];

const V5_TABLES = `
CREATE TABLE IF NOT EXISTS saved_meals (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  ${TS}
);

CREATE TABLE IF NOT EXISTS saved_meal_items (
  id TEXT PRIMARY KEY NOT NULL,
  saved_meal_id TEXT NOT NULL REFERENCES saved_meals(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit TEXT,
  unit_label TEXT,
  amount REAL,
  kcal REAL NOT NULL,
  protein REAL NOT NULL DEFAULT 0,
  carbs REAL NOT NULL DEFAULT 0,
  fat REAL NOT NULL DEFAULT 0,
  fiber REAL,
  ${TS}
);

CREATE INDEX IF NOT EXISTS idx_smi_meal ON saved_meal_items(saved_meal_id);
CREATE INDEX IF NOT EXISTS idx_diary_date_meal ON diary_entries(date, meal);
CREATE INDEX IF NOT EXISTS idx_foods_last_used ON foods(last_used_at);
`;

/**
 * V6: tombstones. Every delete from a backed-up table leaves (table, key, time) here, so a backup
 * merge doesn't bring deleted rows back (including the old items of an edited saved meal).
 * Inserting the key again removes its tombstone. Never pruned: a row is ~100 bytes.
 */
const V6 = `
CREATE TABLE IF NOT EXISTS deleted_rows (
  tbl TEXT NOT NULL,
  key TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  PRIMARY KEY (tbl, key)
) WITHOUT ROWID;
`;

/**
 * V7 (stage 6): stable serving ids (a data conversion, see normaliseServingKeys), plus foods.edited
 * (an online food you changed, never overwritten by a refresh) and foods.barcode_norm (the barcode
 * without leading zeros, so UPC-A, EAN-13 and GTIN-14 of one product match).
 */
const V7_COLUMNS: { table: string; name: string; type: string }[] = [
  { table: 'foods', name: 'edited', type: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'foods', name: 'barcode_norm', type: 'TEXT' },
];

const V7_INDEXES = `
CREATE INDEX IF NOT EXISTS idx_foods_barcode_norm ON foods(barcode_norm);
CREATE INDEX IF NOT EXISTS idx_foods_source ON foods(source, source_id);
`;

/**
 * V8 (stage 7): goal_history keeps the goals that were set on each date they changed, so past days
 * are judged against the goals of that time. progress_photos is created now and used from 7c.
 */
const V8 = `
CREATE TABLE IF NOT EXISTS goal_history (
  date TEXT PRIMARY KEY NOT NULL,
  kcal REAL NOT NULL,
  protein REAL NOT NULL,
  carbs REAL NOT NULL,
  fat REAL NOT NULL,
  ${TS}
);

CREATE TABLE IF NOT EXISTS progress_photos (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  file TEXT NOT NULL,
  note TEXT,
  ${TS}
);

CREATE INDEX IF NOT EXISTS idx_progress_photos_date ON progress_photos(date);
`;

/** V10 (stage 7c): an optional pose ('front' | 'side' | 'back') so compare pairs like with like. */
const V10 = `ALTER TABLE progress_photos ADD COLUMN pose TEXT;`;

/**
 * V9 (stage 7e): health_days keeps one row per local day of what Health Connect reported (daily
 * values only, never raw records; null = no data), body_measurements keeps waist entries (Health
 * Connect has no waist record, and a waist must not need a weigh-in).
 */
const V9 = `
CREATE TABLE IF NOT EXISTS health_days (
  date TEXT PRIMARY KEY NOT NULL,
  steps REAL,
  active_kcal REAL,
  resting_hr REAL,
  sleep_min REAL,
  body_fat_pct REAL,
  vo2max REAL,
  ${TS}
);

CREATE TABLE IF NOT EXISTS body_measurements (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL UNIQUE,
  waist_cm REAL NOT NULL,
  waist_input REAL,
  input_unit TEXT,
  ${TS}
);
`;

/**
 * V11: hit_failure records that a set did go to failure (null on sets from before, which show
 * nothing); target_duration_s is the planned time per set of a timed exercise.
 */
const V11_COLUMNS = [
  { table: 'sets', name: 'hit_failure', type: 'INTEGER' },
  { table: 'sets', name: 'target_duration_s', type: 'INTEGER' },
  { table: 'routine_sets', name: 'target_duration_s', type: 'INTEGER' },
] as const;

/**
 * V12: rpe is the rate of perceived exertion (6–10, half steps) the user gave a set; null = not
 * rated. track_mode is how a weight + time exercise (carries) is measured: null/'duration' =
 * time, 'distance', or 'both'. It's the user's own choice, so a seed update never touches it.
 */
const V12_COLUMNS = [
  { table: 'sets', name: 'rpe', type: 'REAL' },
  { table: 'exercises', name: 'track_mode', type: 'TEXT' },
] as const;

/**
 * V13 (health hub pass 2): distance and body composition per local day, and the workouts a watch or
 * another app logged in Health Connect (id = the Health Connect record id). Heart rate, SpO2 and
 * sleep stages are never stored: they're read live.
 */
const V13_COLUMNS = [
  { table: 'health_days', name: 'distance_m', type: 'REAL' },
  { table: 'health_days', name: 'lean_mass_kg', type: 'REAL' },
  { table: 'health_days', name: 'body_water_kg', type: 'REAL' },
  { table: 'health_days', name: 'bone_mass_kg', type: 'REAL' },
] as const;

/**
 * V14 (movement axes pass 3): a custom exercise can join a built-in movement as one more way.
 * movement_id is the movement's permanent id (data/exercises/movements.ts); axis_values is JSON,
 * axis id → value. Both stay NULL on seeds (their movement lives in code) and on customs that
 * never joined. No backfill: nothing guesses a join from a name. Read only through customWay().
 */
const V14_COLUMNS = [
  { table: 'exercises', name: 'movement_id', type: 'TEXT' },
  { table: 'exercises', name: 'axis_values', type: 'TEXT' },
] as const;

const V13_TABLES = `
CREATE TABLE IF NOT EXISTS watch_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  exercise_type INTEGER NOT NULL,
  title TEXT,
  source TEXT,
  auto_recorded INTEGER NOT NULL DEFAULT 0,
  ${TS}
);
CREATE INDEX IF NOT EXISTS idx_watch_sessions_date ON watch_sessions(date);
`;

/** Tables whose deletes aren't remembered: Health Connect re-imports health_days, the user never deletes them. */
const NO_TOMBSTONES: readonly TableName[] = ['health_days', 'watch_sessions'];

/** Same format as nowIso(), so it compares with updated_at as text. */
const SQL_NOW_ISO = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

/**
 * The triggers that keep deleted_rows up to date. Run on every launch, so a table added to TABLES
 * later gets them without its own migration step.
 */
async function ensureTombstoneTriggers(db: Db): Promise<void> {
  const sql = TABLES.filter((t) => !NO_TOMBSTONES.includes(t)).map((t) => {
    const k = TABLE_KEY[t];
    return `
CREATE TRIGGER IF NOT EXISTS tomb_${t}_del AFTER DELETE ON ${t} BEGIN
  INSERT OR REPLACE INTO deleted_rows (tbl, key, deleted_at) VALUES ('${t}', OLD.${k}, ${SQL_NOW_ISO});
END;
CREATE TRIGGER IF NOT EXISTS tomb_${t}_ins AFTER INSERT ON ${t} BEGIN
  DELETE FROM deleted_rows WHERE tbl = '${t}' AND key = NEW.${k};
END;`;
  }).join('\n');
  await db.execAsync(sql);
}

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
  if (version < 2) {
    await db.withTransactionAsync(async () => {
      // V2 drops and recreates the workout tables. Refuse if anything wrote to them, rather than lose it.
      for (const t of V2_REBUILT) {
        const r = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`);
        if ((r?.n ?? 0) > 0) throw new Error(`Migration to v2 stopped: ${t} has data. Export a backup and report this.`);
      }
      await db.execAsync(V2);
    });
    version = 2;
  }
  if (version < 3) {
    await db.withTransactionAsync(async () => {
      // ALTER TABLE isn't idempotent: skip it if a launch that crashed before user_version was
      // written already added the column, or every later launch would fail on it.
      const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(routines)`);
      if (!cols.some((c) => c.name === 'folder')) await db.execAsync(V3);
      else await db.execAsync(`CREATE INDEX IF NOT EXISTS idx_workouts_routine ON workouts(routine_id);`);
      await migrateGoalPace(db);
      await db.execAsync(`PRAGMA user_version = 3`);
    });
    version = 3;
  }
  if (version < 4) {
    await db.withTransactionAsync(async () => {
      // Each ALTER is skipped if its column exists already (see V3).
      for (const col of V4_COLUMNS) {
        const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${col.table})`);
        if (!cols.some((c) => c.name === col.name)) {
          await db.execAsync(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.type}`);
        }
      }
      await db.execAsync(`PRAGMA user_version = 4`);
    });
    version = 4;
  }
  if (version < 5) {
    await db.withTransactionAsync(async () => {
      for (const col of V5_COLUMNS) {
        const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${col.table})`);
        if (!cols.some((c) => c.name === col.name)) {
          await db.execAsync(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.type}`);
        }
      }
      await db.execAsync(V5_TABLES);
      await db.execAsync(`PRAGMA user_version = 5`);
    });
    version = 5;
  }
  if (version < 6) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(V6);
      await db.execAsync(`PRAGMA user_version = 6`);
    });
    version = 6;
  }
  if (version < 7) {
    await db.withTransactionAsync(async () => {
      for (const col of V7_COLUMNS) {
        const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${col.table})`);
        if (!cols.some((c) => c.name === col.name)) {
          await db.execAsync(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.type}`);
        }
      }
      await db.execAsync(V7_INDEXES);
      await normaliseServingKeys(db);
      await backfillBarcodeNorm(db);
      await db.execAsync(`PRAGMA user_version = 7`);
    });
    version = 7;
  }
  if (version < 8) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(V8);
      await seedGoalHistory(db);
      await db.execAsync(`PRAGMA user_version = 8`);
    });
    version = 8;
  }
  if (version < 9) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(V9);
      await db.execAsync(`PRAGMA user_version = 9`);
    });
    version = 9;
  }
  if (version < 10) {
    await db.withTransactionAsync(async () => {
      // Not idempotent, like V3: skip it if a launch that crashed before user_version was written
      // already added the column.
      const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(progress_photos)`);
      if (!cols.some((c) => c.name === 'pose')) await db.execAsync(V10);
      await db.execAsync(`PRAGMA user_version = 10`);
    });
    version = 10;
  }
  if (version < 11) {
    await db.withTransactionAsync(async () => {
      // Each ALTER is skipped if its column exists already (see V3).
      for (const col of V11_COLUMNS) {
        const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${col.table})`);
        if (!cols.some((c) => c.name === col.name)) {
          await db.execAsync(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.type}`);
        }
      }
      await db.execAsync(`PRAGMA user_version = 11`);
    });
    version = 11;
  }
  if (version < 12) {
    await db.withTransactionAsync(async () => {
      for (const col of V12_COLUMNS) {
        const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${col.table})`);
        if (!cols.some((c) => c.name === col.name)) {
          await db.execAsync(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.type}`);
        }
      }
      await db.execAsync(`PRAGMA user_version = 12`);
    });
    version = 12;
  }
  if (version < 13) {
    await db.withTransactionAsync(async () => {
      for (const col of V13_COLUMNS) {
        const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${col.table})`);
        if (!cols.some((c) => c.name === col.name)) {
          await db.execAsync(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.type}`);
        }
      }
      await db.execAsync(V13_TABLES);
      await db.execAsync(`PRAGMA user_version = 13`);
    });
    version = 13;
  }
  if (version < 14) {
    await db.withTransactionAsync(async () => {
      for (const col of V14_COLUMNS) {
        const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${col.table})`);
        if (!cols.some((c) => c.name === col.name)) {
          await db.execAsync(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.type}`);
        }
      }
      await db.execAsync(`PRAGMA user_version = 14`);
    });
    version = 14;
  }
  // Future: if (version < 15) { ... version = 15; }
  await ensureTombstoneTriggers(db);

  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  await ensureBuiltinSchemes(db);
  await seedExercises(db);
}

/**
 * V8 step: one goal_history row from the current goals, dated the earliest diary or workout day
 * (or today). There is no record of earlier goals, so every past day is judged against these.
 */
async function seedGoalHistory(db: Db): Promise<void> {
  const exists = await db.getFirstAsync(`SELECT 1 FROM goal_history LIMIT 1`);
  if (exists) return;
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM settings WHERE key IN ('kcalGoal','proteinGoal','carbsGoal','fatGoal')`,
  );
  const num = (key: string, fallback: number) => {
    const r = rows.find((x) => x.key === key);
    let n = NaN;
    try {
      // A corrupt value must not abort the migration (the app wouldn't open); loadSettings ignores it too.
      if (r) n = Number(JSON.parse(r.value));
    } catch {
      n = NaN;
    }
    return Number.isFinite(n) ? n : fallback;
  };
  const first = await db.getFirstAsync<{ d: string | null }>(
    `SELECT MIN(d) AS d FROM (SELECT MIN(date) AS d FROM diary_entries UNION ALL SELECT MIN(local_date) AS d FROM workouts)`,
  );
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO goal_history (date, kcal, protein, carbs, fat, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    first?.d ?? toLocalDate(),
    num('kcalGoal', DEFAULT_SETTINGS.kcalGoal),
    num('proteinGoal', DEFAULT_SETTINGS.proteinGoal),
    num('carbsGoal', DEFAULT_SETTINGS.carbsGoal),
    num('fatGoal', DEFAULT_SETTINGS.fatGoal),
    now,
    now,
  );
}

/**
 * V3 settings step: goals gained an explicit pace. Users on "lose" keep their numbers (the old
 * −500 kcal is about 1 lb/wk). Users on "gain" move from +300 kcal to a lean 0.25 lb/wk, but
 * only if their calorie goal is still the one the app suggested; hand-typed goals are left
 * alone. When numbers change, a one-time note on Today says so.
 */
export async function migrateGoalPace(db: Db): Promise<void> {
  const get = async (key: string) => {
    const r = await db.getFirstAsync<{ value: string }>(`SELECT value FROM settings WHERE key = ?`, key);
    try {
      return r ? JSON.parse(r.value) : undefined;
    } catch {
      return undefined;
    }
  };
  const put = (key: string, value: unknown) =>
    db.runAsync(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      key,
      JSON.stringify(value),
      nowIso(),
    );
  const profile = (await get('profile')) as BodyProfile | null | undefined;
  if (!profile || (await get('goalPaceKgPerWeek')) != null) return;
  if (profile.goal === 'lose') {
    await put('goalPaceKgPerWeek', -0.45);
    return;
  }
  if (profile.goal !== 'gain') return;
  const unit = (await get('unit')) === 'kg' ? 'kg' : 'lb';
  const pace = defaultPaceKg('gain', unit)!;
  await put('goalPaceKgPerWeek', pace);
  const oldKcal = Math.round(Math.max(tdee(profile) + 300, bmr(profile)) / 5) * 5;
  const kcal = Number(await get('kcalGoal'));
  if (Math.abs(kcal - oldKcal) > 5) return;
  const g = suggestGoals(profile, pace);
  await put('kcalGoal', g.kcal);
  await put('proteinGoal', g.protein);
  await put('carbsGoal', g.carbs);
  await put('fatGoal', g.fat);
  await put('gainPaceNotice', true);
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
      const flags = seedFlags(ex);
      // Only seed-owned columns are updated on conflict. User-owned ones (archived, *_override,
      // setup_note, weaker_side, default_scheme_id, photo_uri) are never touched by a seed update.
      await db.runAsync(
        `INSERT INTO exercises (id, name, primary_muscle, secondary_muscles, equipment, log_type,
           steps, cues, mistakes, is_compound, load_type, is_unilateral, is_custom, archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name, primary_muscle = excluded.primary_muscle,
           secondary_muscles = excluded.secondary_muscles, equipment = excluded.equipment,
           log_type = excluded.log_type, steps = excluded.steps, cues = excluded.cues,
           mistakes = excluded.mistakes, is_compound = excluded.is_compound,
           load_type = excluded.load_type, is_unilateral = excluded.is_unilateral,
           updated_at = excluded.updated_at`,
        seedExerciseId(ex.slug),
        ex.name,
        ex.primary,
        JSON.stringify(ex.secondary ?? []),
        ex.equipment,
        ex.logType ?? 'weight_reps',
        JSON.stringify(ex.steps ?? []),
        JSON.stringify(ex.cues ?? []),
        JSON.stringify(ex.mistakes ?? []),
        flags.isCompound ? 1 : 0,
        flags.loadType,
        flags.isUnilateral ? 1 : 0,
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
