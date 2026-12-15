import type { LoadType, LogType } from '@/db/types';

/**
 * Rule-based advice for an exercise you've never logged. No numbers are made up: the advice
 * is about how to find your own starting weight, and the app suggests from what you log.
 */
export interface GuidanceExercise {
  log_type: LogType;
  load_type: LoadType;
  equipment: string;
  compound: boolean;
}

export function firstTimeGuidance(ex: GuidanceExercise, target: { min: number; max: number } | null): string | null {
  const reps = target ? (target.min === target.max ? `${target.min}` : `${target.min}–${target.max}`) : '8–12';
  if (ex.log_type === 'duration' || ex.log_type === 'distance_duration' || ex.log_type === 'weight_duration') return null;
  if (ex.load_type === 'assisted') {
    return `First time? Start with plenty of assistance so ${reps} reps feel controlled, then lower it a step at a time. Log what you used; next time we'll suggest from it.`;
  }
  if (ex.log_type === 'bodyweight_reps' || ex.load_type === 'bodyweight_plus') {
    return 'First time? Do clean reps with your body weight and stop 1–2 reps before you have to grind. Log what you did; next time we’ll suggest from it.';
  }
  if (ex.compound) {
    const light = ex.equipment === 'barbell' || ex.equipment === 'smith' ? 'just the bar' : 'a light weight';
    return `First time on this lift? Do a set of 10 with ${light} to learn the movement. Then add weight in small jumps until ${reps} reps leaves 1–2 in the tank. Log what you actually lifted; next time we'll suggest from it.`;
  }
  return `First time? Pick a weight you can move for ${reps} smooth reps with 1–2 left in the tank. Too easy or too hard, adjust on the next set. Log what you actually lifted; next time we'll suggest from it.`;
}

/** Shown at the bottom of every exercise page and the scheme guide. */
export const SORENESS_NOTE =
  'Muscle soreness 1–3 days after training is normal. Sharp pain, joint pain, or pain that gets worse during a set means stop that exercise; if it doesn’t settle, get it checked.';
