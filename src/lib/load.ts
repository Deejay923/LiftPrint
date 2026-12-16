/**
 * Effective load and volume. Stages 3 (PRs) and 7 (charts) build on these conventions, so they
 * live in one place:
 * - total: the typed weight is the whole load.
 * - per_hand: the typed weight is one of a pair. PR load = typed weight; volume counts both (×2).
 *   Exercises with a single implement (goblet squat, one-arm row) are `total`, not per_hand.
 * - bodyweight_plus: body weight + typed (added) weight; blank = nothing added.
 * - assisted: body weight − typed (assistance) weight; lower assistance is harder.
 * Warm-up sets and unfinished sets never count. Unilateral sets add up both sides.
 */
import type { LoadType, SetType } from '@/db/types';

export interface LoadSet {
  type: SetType;
  completed: number | boolean;
  weight_kg: number | null;
  right_weight_kg: number | null;
  reps: number | null;
  reps_left: number | null;
  reps_right: number | null;
  bodyweight_kg: number | null;
}

export type Side = 'left' | 'right';

export function needsBodyweight(loadType: LoadType): boolean {
  return loadType === 'bodyweight_plus' || loadType === 'assisted';
}

/** Whether the set was logged per side (left/right reps). */
export function isPerSide(set: Pick<LoadSet, 'reps_left' | 'reps_right'>): boolean {
  return set.reps_left != null || set.reps_right != null;
}

/** Load per rep in kg, as used for PRs and e1RM. Right side falls back to the left weight. */
export function effectiveLoadKg(set: LoadSet, loadType: LoadType, side: Side = 'left'): number | null {
  const typed = side === 'right' ? (set.right_weight_kg ?? set.weight_kg) : set.weight_kg;
  switch (loadType) {
    case 'total':
    case 'per_hand':
      return typed;
    case 'bodyweight_plus':
      return set.bodyweight_kg == null ? null : set.bodyweight_kg + (typed ?? 0);
    case 'assisted':
      return set.bodyweight_kg == null ? null : Math.max(0, set.bodyweight_kg - (typed ?? 0));
  }
}

/** Reps across both sides for a per-side set. */
export function totalReps(set: Pick<LoadSet, 'reps' | 'reps_left' | 'reps_right'>): number {
  if (isPerSide(set)) return (set.reps_left ?? 0) + (set.reps_right ?? 0);
  return set.reps ?? 0;
}

/** Counts towards volume, PRs and progression. */
export function countsAsWork(set: Pick<LoadSet, 'type' | 'completed'>): boolean {
  return Boolean(set.completed) && set.type !== 'warmup';
}

/**
 * Nothing was entered for the set. Weight doesn't count: it's pre-filled from last time, so it
 * says nothing about whether the set was done. Reps, time and distance are only ever typed.
 */
export function isEmptySet(
  s: Pick<LoadSet, 'reps' | 'reps_left' | 'reps_right'> & { duration_s: number | null; distance_m: number | null },
): boolean {
  return s.reps == null && s.reps_left == null && s.reps_right == null && s.duration_s == null && s.distance_m == null;
}

export function setVolumeKg(set: LoadSet, loadType: LoadType): number {
  if (!countsAsWork(set)) return 0;
  const pair = loadType === 'per_hand' ? 2 : 1;
  if (isPerSide(set)) {
    const left = (effectiveLoadKg(set, loadType, 'left') ?? 0) * (set.reps_left ?? 0);
    const right = (effectiveLoadKg(set, loadType, 'right') ?? 0) * (set.reps_right ?? 0);
    return (left + right) * pair;
  }
  return (effectiveLoadKg(set, loadType) ?? 0) * (set.reps ?? 0) * pair;
}
