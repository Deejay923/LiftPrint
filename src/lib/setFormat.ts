import type { SetType } from '@/db/types';
import type { SetPatch, SetRow } from '@/db/workouts';
import { formatDuration } from '@/lib/dates';
import { isPerSide } from '@/lib/load';
import { displayWeight, distanceUnitFor, formatNumber, metresTo, type WeightUnit } from '@/lib/units';

import { formatMachine } from './cardio';

import type { ExerciseFlags } from './exercise';

type LabelledSet = SetType | { type: SetType; to_failure?: number | boolean; rep_max?: number | null };

/**
 * Row labels: working sets are numbered; others get a short tag. A rest-pause set that stops
 * short of failure with a small rep target is a myo-reps mini-set: "M" rather than "RP".
 */
export function setLabels(sets: LabelledSet[]): string[] {
  let n = 0;
  return sets.map((x) => {
    const t = typeof x === 'string' ? x : x.type;
    if (t === 'warmup') return 'W';
    if (t === 'drop') return 'D';
    if (t === 'rest_pause') return typeof x !== 'string' && isMiniSet(x) ? 'M' : 'RP';
    n += 1;
    return String(n);
  });
}

function weightText(set: Pick<SetRow, 'weight_kg' | 'weight_input' | 'input_unit'>, unit: WeightUnit): string {
  const w = displayWeight(set, unit);
  return w == null ? '' : formatNumber(w);
}

function rightWeightText(set: SetRow, unit: WeightUnit): string {
  return weightText(
    { weight_kg: set.right_weight_kg, weight_input: set.right_weight_input, input_unit: set.input_unit },
    unit,
  );
}

/** " · F" after a set that went to failure; nothing when it didn't, or on sets from before this was logged. */
const failureMark = (set: Pick<SetRow, 'hit_failure' | 'type'>): string => (set.hit_failure === 1 && set.type !== 'warmup' ? ' · F' : '');

/** Compact "last time" text, e.g. "100 × 5", "+10 × 8", "20 × 10/9 · F", "1:00". */
export function formatPrevious(set: SetRow | undefined, ex: Pick<ExerciseFlags, 'log_type' | 'load_type'>, unit: WeightUnit): string {
  if (!set) return '–';
  if (ex.log_type === 'duration') return set.duration_s != null ? formatDuration(set.duration_s) : '–';
  if (ex.log_type === 'weight_duration') {
    const t = set.duration_s != null ? formatDuration(set.duration_s) : '';
    return [weightText(set, unit), t].filter(Boolean).join(' · ') || '–';
  }
  if (ex.log_type === 'distance_duration') {
    const du = distanceUnitFor(unit);
    const d = set.distance_m != null ? `${formatNumber(metresTo(set.distance_m, du), 2)} ${du}` : '';
    const t = set.duration_s != null ? formatDuration(set.duration_s) : '';
    return [d, t].filter(Boolean).join(' · ') || '–';
  }
  const w = weightText(set, unit);
  const rw = set.right_weight_kg != null ? rightWeightText(set, unit) : '';
  const reps = isPerSide(set) ? `${set.reps_left ?? 0}/${set.reps_right ?? 0}` : String(set.reps ?? 0);
  const bodyweight = ex.load_type === 'bodyweight_plus' || ex.log_type === 'bodyweight_reps';
  const assisted = ex.load_type === 'assisted';
  let load = w;
  if (rw && rw !== w) load = `${w}/${rw}`;
  if (bodyweight) load = w && Number(w) !== 0 ? `+${load}` : 'BW';
  if (assisted) load = w ? `−${load}` : 'BW';
  return (load ? `${load} × ${reps}` : `× ${reps}`) + failureMark(set);
}

/** A logged set with units, for reading back: "100 kg × 5", "BW +10 kg × 8", "20 kg assist × 8". */
export function formatLoggedSet(
  set: SetRow,
  ex: Pick<ExerciseFlags, 'log_type' | 'load_type'> & { id?: string },
  unit: WeightUnit,
): string {
  if (ex.log_type === 'duration' || ex.log_type === 'distance_duration') {
    const machine = ex.id ? formatMachine(set, ex.id, distanceUnitFor(unit)) : '';
    return [formatPrevious(set, ex, unit), machine].filter((x) => x && x !== '–').join(' · ') || '–';
  }
  if (ex.log_type === 'weight_duration') {
    const w = weightText(set, unit);
    const t = set.duration_s != null ? formatDuration(set.duration_s) : '';
    return [w ? `${w} ${unit}` : '', t].filter(Boolean).join(' · ') || '–';
  }
  const w = weightText(set, unit);
  const rw = set.right_weight_kg != null ? rightWeightText(set, unit) : '';
  const weights = rw && rw !== w ? `${w}/${rw}` : w;
  const reps = isPerSide(set) ? `${set.reps_left ?? 0}/${set.reps_right ?? 0}` : String(set.reps ?? 0);
  const added = w !== '' && Number(w) !== 0;
  let load: string;
  if (ex.load_type === 'assisted') load = added ? `${weights} ${unit} assist` : 'BW';
  else if (ex.load_type === 'bodyweight_plus' || ex.log_type === 'bodyweight_reps') load = added ? `BW +${weights} ${unit}` : 'BW';
  else load = w ? `${weights} ${unit}` : '';
  return (load ? `${load} × ${reps}` : `${reps} reps`) + failureMark(set);
}

/** The values to copy from last time's set into this one (targets and type stay as planned). */
export function copyFromPrevious(prev: SetRow): SetPatch {
  return {
    weight_kg: prev.weight_kg,
    weight_input: prev.weight_input,
    input_unit: prev.input_unit,
    right_weight_kg: prev.right_weight_kg,
    right_weight_input: prev.right_weight_input,
    reps: prev.reps,
    reps_left: prev.reps_left,
    reps_right: prev.reps_right,
    duration_s: prev.duration_s,
    distance_m: prev.distance_m,
    incline_pct: prev.incline_pct,
    speed_kmh: prev.speed_kmh,
    resistance: prev.resistance,
  };
}

/** Placeholder for the reps field: the target, e.g. "8–12" or "F" for to failure. */
export function repTarget(set: Pick<SetRow, 'target_rep_min' | 'target_rep_max' | 'target_to_failure'>): string {
  if (set.target_to_failure) return 'F';
  const { target_rep_min: a, target_rep_max: b } = set;
  if (a != null && b != null) return a === b ? String(a) : `${a}–${b}`;
  return String(a ?? b ?? '');
}

/** Myo-reps mini-set: rest-pause, not to failure, small rep target (≤ 6). */
function isMiniSet(s: { to_failure?: number | boolean; rep_max?: number | null }): boolean {
  return !s.to_failure && s.rep_max != null && s.rep_max <= 6;
}
