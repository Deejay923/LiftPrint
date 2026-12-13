export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type GoalType = 'lose' | 'maintain' | 'gain';

export const ACTIVITY_MULTIPLIER: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  sedentary: 'Desk job, little exercise',
  light: 'Light exercise 1–3 days/week',
  moderate: 'Training 3–5 days/week',
  active: 'Hard training 6–7 days/week',
  very_active: 'Physical job + hard training',
};

export const GOAL_KCAL_DELTA: Record<GoalType, number> = { lose: -500, maintain: 0, gain: 300 };

export interface BodyProfile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: GoalType;
}

export interface NutritionGoals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Mifflin-St Jeor basal metabolic rate, kcal/day. */
export function bmr({ sex, age, heightCm, weightKg }: BodyProfile): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

export function tdee(p: BodyProfile): number {
  return bmr(p) * ACTIVITY_MULTIPLIER[p.activity];
}

const round5 = (n: number) => Math.round(n / 5) * 5;

/**
 * Suggested daily goals: protein 1.8 g/kg, fat 25% of calories, carbs the remainder.
 * Calories never go below BMR when cutting.
 */
export function suggestGoals(p: BodyProfile): NutritionGoals {
  const target = Math.max(tdee(p) + GOAL_KCAL_DELTA[p.goal], bmr(p));
  const kcal = round5(target);
  const protein = round5(p.weightKg * 1.8);
  const fat = round5((kcal * 0.25) / 9);
  const carbs = Math.max(0, round5((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}
