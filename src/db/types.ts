import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * The subset of expo-sqlite's database the app uses. Keeping it narrow lets unit tests
 * supply a Node-backed implementation (see src/test/nodeDb.ts). Transactions go through
 * `runInTransaction` in src/db/tx.ts rather than `withTransactionAsync` directly.
 */
export type Db = Pick<SQLiteDatabase, 'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync'>;

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snacks'];
export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snacks: 'Snacks',
};
/** A route param as a meal, or `fallback` when it isn't one. */
export function parseMeal(value: string | undefined, fallback: MealType = 'snacks'): MealType {
  return (MEALS as string[]).includes(value ?? '') ? (value as MealType) : fallback;
}

/** weight_duration: a load held or carried for a time (farmer's carry). */
export type LogType = 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration' | 'weight_duration';
/** How a weight + time exercise (a carry) is measured; null reads as 'duration'. */
export type TrackMode = 'duration' | 'distance' | 'both';
export const TRACK_MODE_LABEL: Record<TrackMode, string> = { duration: 'Time', distance: 'Distance', both: 'Distance + time' };

/**
 * How a set is meant to be done. "To failure" is a target (target_to_failure), not a type.
 * Warm-up sets are excluded from volume, PRs and progression everywhere.
 */
export type SetType = 'working' | 'warmup' | 'drop' | 'rest_pause';
export const SET_TYPES: SetType[] = ['working', 'warmup', 'drop', 'rest_pause'];
export const SET_TYPE_LABEL: Record<SetType, string> = {
  working: 'Working',
  warmup: 'Warm-up',
  drop: 'Drop set',
  rest_pause: 'Rest-pause',
};
/** One-line definitions, shown under each choice in the set-type menu. */
export const SET_TYPE_HELP: Record<SetType, string> = {
  working: 'A normal set. Counts toward volume and progress.',
  warmup: 'Lighter prep set (W). Not counted in volume or progress.',
  drop: 'Straight after a set, take off about 20–25% and go again to failure (D).',
  rest_pause: 'Short rest (15–30 s), same weight, go again (RP). Fewer reps is expected. Myo-reps mini-sets (M) are this with 3–5 reps.',
};

/**
 * What the typed weight means (see src/lib/load.ts for the maths):
 * - total: the whole load (barbell, machine, cable stack, one dumbbell held in one or both hands)
 * - per_hand: one of two implements (a pair of dumbbells or kettlebells)
 * - bodyweight_plus: added weight on top of body weight (pull-ups, dips); blank = none
 * - assisted: assistance subtracted from body weight (assisted machines); lower is harder
 */
export type LoadType = 'total' | 'per_hand' | 'bodyweight_plus' | 'assisted';
export const LOAD_TYPES: LoadType[] = ['total', 'per_hand', 'bodyweight_plus', 'assisted'];
