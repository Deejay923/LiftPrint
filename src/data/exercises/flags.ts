import type { LoadType } from '@/db/types';
import type { SeedExercise } from './types';

/* ───────── Training flags ─────────
 * Written on each seed (compound, unilateral, loadType), next to its equipment, so a new seed's
 * flags are set where it is written rather than on a separate list. These are seed-owned: a seed update rewrites them, but the user's own
 * per-exercise overrides (compound_override, unilateral_override) survive.
 */

export interface SeedFlags {
  isCompound: boolean;
  isUnilateral: boolean;
  loadType: LoadType;
}

export function seedFlags(ex: SeedExercise): SeedFlags {
  const byEquipment: LoadType = ex.equipment === 'dumbbell' || ex.equipment === 'kettlebell' ? 'per_hand' : 'total';
  return {
    isCompound: ex.compound === true,
    isUnilateral: ex.unilateral === true,
    loadType: ex.loadType ?? byEquipment,
  };
}

