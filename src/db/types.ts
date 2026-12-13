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
export type SetType = 'normal' | 'warmup' | 'drop' | 'failure';
