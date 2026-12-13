export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
/** 'recomp' = lose fat and build muscle at the same time. */
export type GoalType = 'lose' | 'maintain' | 'gain' | 'recomp';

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

export const GOAL_KCAL_DELTA: Record<GoalType, number> = { lose: -500, recomp: -250, maintain: 0, gain: 300 };

/** Protein in g per kg body weight. Higher in a deficit to hold on to muscle. */
export const GOAL_PROTEIN_PER_KG: Record<GoalType, number> = { lose: 2.0, recomp: 2.2, maintain: 1.8, gain: 1.8 };

/** The goal is picked with two independent toggles; both on = recomp, neither = maintain. */
export function goalFromFlags(loseFat: boolean, buildMuscle: boolean): GoalType {
  if (loseFat && buildMuscle) return 'recomp';
  if (loseFat) return 'lose';
  if (buildMuscle) return 'gain';
  return 'maintain';
}

export function flagsFromGoal(goal: GoalType): { loseFat: boolean; buildMuscle: boolean } {
  return { loseFat: goal === 'lose' || goal === 'recomp', buildMuscle: goal === 'gain' || goal === 'recomp' };
}

/** Plain-language explanation shown under the goal toggles. */
export const GOAL_NOTE: Record<GoalType, string> = {
  maintain:
    'Eat at maintenance to hold your weight steady, with enough protein to keep (and slowly build) muscle while you train.',
  lose: 'About a 500 kcal daily deficit (roughly 1 lb a week), with extra protein so the weight you lose is fat, not muscle.',
  gain: 'A lean bulk: about 300 kcal over maintenance. Bigger surpluses mostly add fat, not more muscle.',
  recomp:
    'Recomp: a small deficit (about 250 kcal) with high protein, so you lose fat while building muscle. ' +
    'It works best if you are new to lifting, coming back after a break, or carrying more body fat. ' +
    'If you are already lean and experienced, it is slow; separate cut and bulk phases usually get you there faster.',
};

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
 * Suggested daily goals: protein per GOAL_PROTEIN_PER_KG, fat 25% of calories, carbs the
 * remainder (to the gram, so the macros add up to the calorie goal within a few kcal).
 * Calories never go below BMR when cutting.
 */
export function suggestGoals(p: BodyProfile): NutritionGoals {
  const target = Math.max(tdee(p) + GOAL_KCAL_DELTA[p.goal], bmr(p));
  const kcal = round5(target);
  const protein = round5(p.weightKg * GOAL_PROTEIN_PER_KG[p.goal]);
  const fat = round5((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}
