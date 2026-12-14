import { kcalFromMacros, type Nutrients } from './nutrition';

/** Foods above this can't be real per 100 g: pure fat is about 900. */
export const MAX_KCAL_PER_100 = 900;

/**
 * True when the label's calories disagree with 4/4/9 of its macros by more than 20% and more
 * than 40 kcal. Crowd-sourced data has typos ("protein 250 g"); this catches them. Fibre and
 * alcohol explain small gaps, hence the generous limits.
 */
export function looksWrong(n: Pick<Nutrients, 'kcal' | 'protein' | 'carbs' | 'fat'>): boolean {
  const calc = kcalFromMacros(n.protein, n.carbs, n.fat);
  const diff = Math.abs(calc - n.kcal);
  return diff > 40 && diff > 0.2 * Math.max(n.kcal, calc);
}
