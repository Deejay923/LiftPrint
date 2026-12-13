/**
 * Double progression: work up the rep range at one weight, then add weight and start again
 * from the bottom. Compares last session's working sets (no warm-up, drop or rest-pause sets)
 * to their targets and says what to do today. 2b's failure-window feedback reuses this.
 */
import type { LoadType, LogType, SetType } from '@/db/types';
import { isPerSide } from '@/lib/load';
import { displayWeight, formatNumber, WEIGHT_INCREMENT, type StoredWeight, type WeightUnit } from '@/lib/units';

export interface ProgressionSet extends StoredWeight {
  type: SetType;
  completed: number | boolean;
  right_weight_kg: number | null;
  right_weight_input: number | null;
  reps: number | null;
  reps_left: number | null;
  reps_right: number | null;
  target_rep_min: number | null;
  target_rep_max: number | null;
  target_to_failure: number | boolean;
}

export interface ProgressionExercise {
  log_type: LogType;
  load_type: LoadType;
}

export type ProgressionKind =
  /** Every working set reached the top: add weight (less assistance), pre-filled. */
  | 'add_weight'
  /** Top reached but there's no weight to add to (bodyweight, zero assistance): add reps or load. */
  | 'add_reps_or_weight'
  /** A set fell below the bottom: keep the weight. */
  | 'stay'
  /** In range: beat last time by a rep. */
  | 'beat';

export interface Progression {
  kind: ProgressionKind;
  message: string;
  unit: WeightUnit;
  increment: number;
  /** Last time's top working weight in `unit` (assisted: the least assistance). */
  lastWeight: number | null;
}

const isWorking = (s: ProgressionSet) => s.type === 'working' && Boolean(s.completed);

/** Reps that count for the range: the weaker side for per-side sets. */
export function countedReps(s: Pick<ProgressionSet, 'reps' | 'reps_left' | 'reps_right'>): number | null {
  if (!isPerSide(s)) return s.reps;
  const sides = [s.reps_left, s.reps_right].filter((r): r is number => r != null);
  return sides.length ? Math.min(...sides) : null;
}

function rangeOf(s: ProgressionSet, fallback: { min: number; max: number } | null) {
  if (!s.target_to_failure && s.target_rep_min != null && s.target_rep_max != null) {
    return { min: s.target_rep_min, max: s.target_rep_max };
  }
  return fallback;
}

/** The unit last time's sets were typed in, else the fallback. */
export function progressionUnit(previous: readonly { input_unit: WeightUnit | null }[], fallback: WeightUnit): WeightUnit {
  return previous.find((s) => s.input_unit)?.input_unit ?? fallback;
}

/**
 * What to do this session, or null when there's nothing to say (no history, a timed or distance
 * exercise, or no working sets with a rep range).
 */
export function progressionFor(
  ex: ProgressionExercise,
  previous: readonly ProgressionSet[],
  fallbackRange: { min: number; max: number } | null,
  fallbackUnit: WeightUnit,
): Progression | null {
  if (ex.log_type === 'duration' || ex.log_type === 'distance_duration') return null;
  const work = previous
    .filter(isWorking)
    .map((s) => ({ s, range: rangeOf(s, fallbackRange), reps: countedReps(s) }))
    .filter((x): x is { s: ProgressionSet; range: { min: number; max: number }; reps: number } => x.range != null && x.reps != null);
  if (work.length === 0) return null;

  const unit = progressionUnit(previous, fallbackUnit);
  const increment = WEIGHT_INCREMENT[unit];
  const weights = work.map((x) => displayWeight(x.s, unit)).filter((w): w is number => w != null);
  const assisted = ex.load_type === 'assisted';
  const bodyweight = ex.load_type === 'bodyweight_plus' || ex.log_type === 'bodyweight_reps';
  const lastWeight = weights.length ? (assisted ? Math.min(...weights) : Math.max(...weights)) : null;
  const min = Math.min(...work.map((x) => x.range.min));
  const max = Math.max(...work.map((x) => x.range.max));
  const base = { unit, increment, lastWeight };
  const w = (n: number) => `${formatNumber(n)} ${unit}`;

  if (work.every((x) => x.reps >= x.range.max)) {
    const top = `↑ You hit ${max} on every set.`;
    if (assisted) {
      if (!lastWeight) {
        return { ...base, kind: 'add_reps_or_weight', message: `${top} No assistance left: add reps, or move to the unassisted version.` };
      }
      return { ...base, kind: 'add_weight', message: `${top} Assistance −${w(increment)}, aim for ${min}+.` };
    }
    if (bodyweight && !lastWeight) {
      return { ...base, kind: 'add_reps_or_weight', message: `${top} Add reps, or add ${w(increment)}.` };
    }
    if (lastWeight == null) {
      return { ...base, kind: 'add_reps_or_weight', message: `${top} Add weight next time.` };
    }
    return { ...base, kind: 'add_weight', message: `${top} Weight +${w(increment)}, aim for ${min}+.` };
  }

  if (work.some((x) => x.reps < x.range.min)) {
    const at =
      lastWeight == null || (bodyweight && !lastWeight)
        ? 'Stay here'
        : assisted
          ? `Stay at ${w(lastWeight)} assistance`
          : `Stay at ${w(lastWeight)}`;
    return { ...base, kind: 'stay', message: `${at} until you reach ${min}+ on every set.` };
  }

  const reps = work.map((x) => (isPerSide(x.s) ? `${x.s.reps_left ?? 0}/${x.s.reps_right ?? 0}` : String(x.reps)));
  return { ...base, kind: 'beat', message: `Last: ${reps.join(' · ')}. Aim for one more rep on any set.` };
}

/**
 * The weight to pre-fill for one working set after an "add weight" call: last time's weight in
 * `unit` plus one increment (assisted: minus, never below 0). Null when there's nothing to bump.
 */
export function bumpedWeight(prev: StoredWeight, loadType: LoadType, unit: WeightUnit): number | null {
  const w = displayWeight(prev, unit);
  if (w == null) return null;
  const inc = WEIGHT_INCREMENT[unit];
  return loadType === 'assisted' ? Math.max(0, w - inc) : w + inc;
}
