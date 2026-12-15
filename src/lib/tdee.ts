import { KG_PER_LB } from './units';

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

/** Recomp keeps a fixed small deficit; lose and gain follow the chosen pace (see paceOptions). */
export const RECOMP_KCAL_DELTA = -250;

/** Roughly the energy in 1 kg of body fat. */
export const KCAL_PER_KG = 7700;

/** How long the user has been lifting. Tailors wording only; never changes default calories. */
export type Experience = 'new' | 'under1' | '1to3' | '3plus';
export const EXPERIENCE_LABEL: Record<Experience, string> = {
  new: 'New',
  under1: '< 1 year',
  '1to3': '1–3 years',
  '3plus': '3+ years',
};

/**
 * Protein in g per kg body weight. 1.6 g/kg (about 0.7 g/lb) is where the muscle-building benefit levels
 * off (Morton et al. 2018); higher in a deficit to hold on to muscle.
 */
export const GOAL_PROTEIN_PER_KG: Record<GoalType, number> = { lose: 2.0, recomp: 2.2, maintain: 1.6, gain: 1.6 };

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
  lose: 'A calorie deficit at the pace you pick below, with extra protein so the weight you lose is fat, not muscle.',
  gain: 'A lean bulk at the pace you pick below. Bigger surpluses mostly add fat, not more muscle.',
  recomp:
    'Recomp: a small deficit (about 250 kcal) with high protein, so you lose fat while building muscle. ' +
    'It works best if you are new to lifting, coming back after a break, or carrying more body fat. ' +
    'If you are already lean and experienced, it is slow; separate cut and bulk phases usually get you there faster.',
};

/** The recomp note, tailored to lifting experience (null = not answered: the general note). */
export function recompNote(experience: Experience | null | undefined): string {
  if (experience === 'new' || experience === 'under1') {
    return (
      'Recomp: a small deficit (about 250 kcal) with high protein, so you lose fat while building muscle. ' +
      'A great fit while you are new to lifting: beginners build muscle even in a small deficit.'
    );
  }
  if (experience === '3plus') {
    return (
      'Recomp: a small deficit (about 250 kcal) with high protein. After 3+ years of lifting it is slow: ' +
      'separate cut and bulk phases usually get you there faster, unless you are coming back after a break.'
    );
  }
  return GOAL_NOTE.recomp;
}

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

/* ───────── Pace ───────── */

export interface PaceOption {
  key: string;
  label: string;
  /** Signed: negative = losing. */
  kgPerWeek: number;
  /** The amount per week in the user's unit, for labels ("1 lb/wk"). */
  amount: number;
  unit: 'kg' | 'lb';
  /** Shown on the row regardless of body weight (e.g. "mostly adds fat"). */
  flag?: string;
}

const LOSE_LB = [
  ['slow', 'Slow', 0.5],
  ['steady', 'Steady', 1],
  ['fast', 'Fast', 1.5],
  ['aggressive', 'Aggressive', 2],
] as const;
const LOSE_KG = [
  ['slow', 'Slow', 0.25],
  ['steady', 'Steady', 0.5],
  ['fast', 'Fast', 0.75],
  ['aggressive', 'Aggressive', 1],
] as const;
const GAIN_LB = [
  ['lean', 'Lean', 0.25],
  ['moderate', 'Moderate', 0.5],
  ['fast', 'Fast', 1],
] as const;
const GAIN_KG = [
  ['lean', 'Lean', 0.1],
  ['moderate', 'Moderate', 0.25],
  ['fast', 'Fast', 0.5],
] as const;

export const DEFAULT_PACE_KEY = { lose: 'steady', gain: 'lean' } as const;

/** The pace rows for a goal, labelled in the user's unit. Empty for maintain and recomp. */
export function paceOptions(goal: GoalType, unit: 'kg' | 'lb'): PaceOption[] {
  if (goal !== 'lose' && goal !== 'gain') return [];
  const table = goal === 'lose' ? (unit === 'lb' ? LOSE_LB : LOSE_KG) : unit === 'lb' ? GAIN_LB : GAIN_KG;
  const sign = goal === 'lose' ? -1 : 1;
  return table.map(([key, label, amount]) => ({
    key,
    label,
    amount,
    unit,
    kgPerWeek: sign * (unit === 'lb' ? amount * KG_PER_LB : amount),
    flag: goal === 'gain' && key === 'fast' ? 'Mostly adds fat' : undefined,
  }));
}

export function defaultPaceKg(goal: GoalType, unit: 'kg' | 'lb'): number | null {
  if (goal !== 'lose' && goal !== 'gain') return null;
  return paceOptions(goal, unit).find((o) => o.key === DEFAULT_PACE_KEY[goal])!.kgPerWeek;
}

/** The row closest to a stored pace (the stored one may come from the other unit). */
export function closestPace(goal: GoalType, unit: 'kg' | 'lb', kgPerWeek: number | null | undefined): PaceOption | null {
  const opts = paceOptions(goal, unit);
  if (opts.length === 0) return null;
  const want = kgPerWeek != null && Math.sign(kgPerWeek) === Math.sign(opts[0].kgPerWeek) ? kgPerWeek : defaultPaceKg(goal, unit)!;
  return opts.reduce((best, o) => (Math.abs(o.kgPerWeek - want) < Math.abs(best.kgPerWeek - want) ? o : best));
}

export function paceKcalPerDay(kgPerWeek: number): number {
  return (kgPerWeek * KCAL_PER_KG) / 7;
}

/** Never suggest eating below this: BMR, and at least 1,500 kcal (men) / 1,200 kcal (women). */
export function kcalFloor(p: Pick<BodyProfile, 'sex' | 'age' | 'heightCm' | 'weightKg'>): number {
  return Math.max(bmr(p as BodyProfile), p.sex === 'male' ? 1500 : 1200);
}

export interface PaceRow {
  option: PaceOption;
  /** Daily calories for this pace, already floored and rounded to 5. */
  kcal: number;
  /** % of maintenance, rounded. */
  pct: number;
  /** True when the floor raised the calories: the real pace is slower. */
  capped: boolean;
  /** The pace the (possibly floored) calories actually give, kg/week, signed. */
  realKgPerWeek: number;
  /** Losing faster than 1% of body weight a week. */
  fast: boolean;
}

export function paceRow(p: BodyProfile, option: PaceOption): PaceRow {
  const maintenance = tdee(p);
  const wanted = maintenance + paceKcalPerDay(option.kgPerWeek);
  const floor = kcalFloor(p);
  const capped = option.kgPerWeek < 0 && wanted < floor;
  const kcal = round5(capped ? floor : wanted);
  return {
    option,
    kcal,
    pct: Math.round((kcal / maintenance) * 100),
    capped,
    realKgPerWeek: capped ? ((kcal - maintenance) * 7) / KCAL_PER_KG : option.kgPerWeek,
    fast: option.kgPerWeek < 0 && Math.abs(option.kgPerWeek) > p.weightKg * 0.01,
  };
}

export function paceRows(p: BodyProfile, unit: 'kg' | 'lb'): PaceRow[] {
  return paceOptions(p.goal, unit).map((o) => paceRow(p, o));
}

/** "Fast" warning, worded for the user's experience. */
export function fastPaceNote(experience: Experience | null | undefined): string {
  return experience === 'new' || experience === 'under1'
    ? 'Fast: more of the loss can come from muscle. Keep protein high and keep lifting; it protects the muscle you are building.'
    : 'Fast: more of the loss can come from muscle. Keep protein high and keep lifting.';
}

/** Estimated date to reach a goal weight at a pace, or null if the pace heads the other way. */
export function goalDate(currentKg: number, goalKg: number, kgPerWeek: number, from: Date = new Date()): Date | null {
  const diff = goalKg - currentKg;
  if (kgPerWeek === 0 || diff === 0 || Math.sign(diff) !== Math.sign(kgPerWeek)) return null;
  const weeks = diff / kgPerWeek;
  return new Date(from.getTime() + weeks * 7 * 86_400_000);
}

/** Calorie change for a goal: the pace for lose/gain (default pace if none), fixed for recomp. */
export function goalKcalDelta(goal: GoalType, paceKgPerWeek?: number | null): number {
  if (goal === 'recomp') return RECOMP_KCAL_DELTA;
  if (goal === 'maintain') return 0;
  const pace =
    paceKgPerWeek != null && Math.sign(paceKgPerWeek) === (goal === 'lose' ? -1 : 1)
      ? paceKgPerWeek
      : defaultPaceKg(goal, 'lb')!;
  return paceKcalPerDay(pace);
}

/** Without a goal weight, protein is capped from this BMI up (most lean lifters are below it). */
export const PROTEIN_CAP_BMI = 30;
/** The capped protein uses the weight at this BMI for your height. */
const PROTEIN_REFERENCE_BMI = 25;
/** A goal weight below this BMI is treated as a typo, not a target. */
const MIN_GOAL_BMI = 18.5;

/**
 * The body weight protein is based on. Grams per kg of total weight overshoots when much of it
 * is fat (150 kg × 2 g = 300 g a day), so: your goal weight when it's lower than now; otherwise,
 * from BMI 30 up, the weight at BMI 25 for your height; otherwise your weight.
 */
export function proteinWeightKg(p: Pick<BodyProfile, 'weightKg' | 'heightCm'>, goalWeightKg?: number | null): number {
  const m2 = (p.heightCm / 100) ** 2;
  if (goalWeightKg != null && goalWeightKg > 0 && goalWeightKg < p.weightKg) {
    return m2 > 0 ? Math.max(goalWeightKg, MIN_GOAL_BMI * m2) : goalWeightKg;
  }
  if (m2 > 0 && p.weightKg / m2 >= PROTEIN_CAP_BMI) return PROTEIN_REFERENCE_BMI * m2;
  return p.weightKg;
}

/**
 * Suggested daily goals: calories from maintenance plus the goal's change (never below
 * kcalFloor), protein per GOAL_PROTEIN_PER_KG of proteinWeightKg, fat 25% of calories, carbs the
 * remainder (to the gram, so the macros add up to the calorie goal within a few kcal).
 */
export function suggestGoals(p: BodyProfile, paceKgPerWeek?: number | null, goalWeightKg?: number | null): NutritionGoals {
  const target = Math.max(tdee(p) + goalKcalDelta(p.goal, paceKgPerWeek), kcalFloor(p));
  const kcal = round5(target);
  const protein = round5(proteinWeightKg(p, goalWeightKg) * GOAL_PROTEIN_PER_KG[p.goal]);
  const fat = round5((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}
