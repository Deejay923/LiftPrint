import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * The subset of expo-sqlite's database the app uses. Keeping it narrow lets unit tests
 * supply a Node-backed implementation (see src/test/nodeDb.ts).
 */
export type Db = Pick<
  SQLiteDatabase,
  'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync' | 'withTransactionAsync'
>;

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snacks'];
export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snacks: 'Snacks',
};

export type LogType = 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration';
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

/**
 * What the typed weight means (see src/lib/load.ts for the maths):
 * - total: the whole load (barbell, machine, cable stack, one dumbbell held in one or both hands)
 * - per_hand: one of two implements (a pair of dumbbells or kettlebells)
 * - bodyweight_plus: added weight on top of body weight (pull-ups, dips); blank = none
 * - assisted: assistance subtracted from body weight (assisted machines); lower is harder
 */
export type LoadType = 'total' | 'per_hand' | 'bodyweight_plus' | 'assisted';
export const LOAD_TYPES: LoadType[] = ['total', 'per_hand', 'bodyweight_plus', 'assisted'];
