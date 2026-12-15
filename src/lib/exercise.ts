import type { LoadType, LogType } from '@/db/types';

/** The flags needed to decide how an exercise is logged; overrides are the user's own choice. */
export interface ExerciseFlags {
  log_type: LogType;
  load_type: LoadType;
  is_compound: number;
  compound_override: number | null;
  is_unilateral: number;
  unilateral_override: number | null;
}

export function isCompound(ex: Pick<ExerciseFlags, 'is_compound' | 'compound_override'>): boolean {
  return Boolean(ex.compound_override ?? ex.is_compound);
}

export function isUnilateral(ex: Pick<ExerciseFlags, 'is_unilateral' | 'unilateral_override'>): boolean {
  return Boolean(ex.unilateral_override ?? ex.is_unilateral);
}

/** Exercises whose sets have a weight field (bodyweight moves get an optional "+ weight"). */
export function hasWeight(ex: Pick<ExerciseFlags, 'log_type'>): boolean {
  return ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps' || ex.log_type === 'weight_duration';
}

export function hasReps(ex: Pick<ExerciseFlags, 'log_type'>): boolean {
  return ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps';
}

/** A YouTube search for good form videos ("Watch how"): no API, no key, nothing to install. */
export function youtubeUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} proper form`)}`;
}
