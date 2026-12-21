import type { LoadType, LogType, TrackMode } from '@/db/types';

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

/** How a weight + time exercise is measured (time unless the user chose distance or both). */
export function trackMode(ex: { log_type: LogType; track_mode?: TrackMode | null }): TrackMode {
  return ex.log_type === 'weight_duration' ? (ex.track_mode ?? 'duration') : 'duration';
}

/** The column headings after the weight on a weight + time exercise: "Time", "yd" or "yd", "Time". */
export function carryColumns(ex: { log_type: LogType; track_mode?: TrackMode | null }, unit: 'kg' | 'lb'): string[] {
  const mode = trackMode(ex);
  const dist = unit === 'kg' ? 'm' : 'yd';
  return mode === 'duration' ? ['Time'] : mode === 'distance' ? [dist] : [dist, 'Time'];
}

export function hasReps(ex: Pick<ExerciseFlags, 'log_type'>): boolean {
  return ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps';
}

/** A YouTube search for good form videos ("Watch how"): no API, no key, nothing to install. */
export function youtubeUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} proper form`)}`;
}

/** Loaded on a bar (barbell or Smith): warm-ups start from the bar, plates are per side of it. */
export function hasBar(ex: { equipment: string }): boolean {
  return ex.equipment === 'barbell' || ex.equipment === 'smith';
}
