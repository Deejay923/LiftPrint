import type { LoadType } from '@/db/types';
import type { SeedExercise } from './types';

/* ───────── Training flags ─────────
 * Kept as lists so they're easy to skim and correct. These are seed-owned: a seed update rewrites
 * them, but the user's own per-exercise overrides (compound_override, unilateral_override) survive.
 */

/** Multi-joint lifts. They get the "compound" scheme and failure window by default. */
export const COMPOUND_SLUGS = new Set<string>([
  'barbell-bench-press', 'incline-barbell-bench-press', 'dumbbell-bench-press', 'incline-dumbbell-press',
  'push-up', 'machine-chest-press', 'dips', 'decline-bench-press', 'smith-bench-press', 'close-grip-bench-press',
  'deadlift', 'rack-pull', 'pull-up', 'chin-up', 'lat-pulldown', 'assisted-pull-up', 'barbell-row', 'dumbbell-row',
  'seated-cable-row', 't-bar-row', 'chest-supported-row', 'machine-row', 'single-arm-cable-row', 'single-arm-lat-pulldown',
  'overhead-press', 'seated-dumbbell-press', 'arnold-press', 'machine-shoulder-press',
  'back-squat', 'front-squat', 'smith-squat', 'hack-squat', 'goblet-squat', 'leg-press', 'single-leg-press',
  'romanian-deadlift', 'single-leg-rdl', 'sumo-deadlift', 'trap-bar-deadlift', 'good-morning', 'hip-thrust',
  'bulgarian-split-squat', 'walking-lunge', 'step-up',
  'machine-incline-press', 'smith-incline-press', 'smith-overhead-press', 'machine-lat-pulldown', 'seated-dip-machine',
  'assisted-dip', 'machine-hip-thrust', 'smith-hip-thrust', 'dumbbell-romanian-deadlift', 'smith-romanian-deadlift',
  'smith-split-squat',
  'pendulum-squat', 'belt-squat', 'v-squat', 'hip-hack-squat', 'reverse-v-squat', 'power-squat', 'ground-base-squat',
  'pendulum-reverse-lunge', 'pendulum-hip-press', 'neutral-grip-lat-pulldown', 'reverse-grip-lat-pulldown',
  'front-pulldown-plate-loaded', 'wide-pulldown-plate-loaded',
  'single-arm-front-pulldown-plate-loaded', 'single-arm-wide-pulldown-plate-loaded', 'wide-grip-seated-row',
  'plate-loaded-chest-press', 'wide-chest-press-plate-loaded', 'decline-chest-press-plate-loaded', 'standing-chest-press-plate-loaded',
  'plate-loaded-incline-press', 'super-incline-press-plate-loaded', 'cable-chest-press', 'seated-cable-chest-press',
  'single-arm-cable-chest-press', 'incline-push-up', 'cable-upright-row', 'barbell-upright-row', 'smith-upright-row',
  'pendlay-row', 'seal-row', 'meadows-row', 'inverted-row', 'high-row-plate-loaded', 'low-row-plate-loaded',
  'lever-row-plate-loaded', 'vertical-row-plate-loaded', 't-bar-row-plate-loaded', 'one-arm-row-plate-loaded',
  'one-arm-underhand-row-plate-loaded', 'machine-row-overhand', 'machine-row-neutral', 'machine-row-underhand',
  'smith-close-grip-bench-press', 'jm-press', 'smith-jm-press', 'plate-loaded-seated-dip',
  'horizontal-leg-press', 'vertical-leg-press', 'reverse-lunge', 'smith-reverse-lunge', 'machine-lunge', 'machine-step-up',
  'stiff-legged-deadlift', 'glute-bridge', 'single-leg-hip-thrust', 'machine-bulgarian-split-squat', 'plate-loaded-deadlift',
  'standing-dumbbell-press', 'push-press', 'landmine-press', 'plate-loaded-shoulder-press', 'viking-press', 'jammer-press',
]);

/** One side at a time: logged as separate left and right reps. */
export const UNILATERAL_SLUGS = new Set<string>([
  'dumbbell-row', 'concentration-curl', 'cable-lateral-raise', 'bulgarian-split-squat', 'walking-lunge', 'step-up',
  'single-arm-cable-row', 'single-arm-lat-pulldown', 'single-arm-lateral-raise', 'single-arm-cable-curl',
  'single-arm-pushdown', 'single-leg-extension', 'single-leg-curl', 'single-leg-press', 'single-leg-rdl',
  'single-leg-calf-raise', 'dumbbell-preacher-curl', 'smith-split-squat', 'cable-rear-delt-fly',
  'pendulum-reverse-lunge', 'single-arm-front-pulldown-plate-loaded', 'single-arm-wide-pulldown-plate-loaded',
  'single-arm-cable-chest-press', 'landmine-press', 'meadows-row', 'one-arm-row-plate-loaded', 'one-arm-underhand-row-plate-loaded',
  'machine-lunge', 'machine-step-up', 'machine-bulgarian-split-squat', 'cable-glute-kickback', 'machine-glute-kickback',
  'single-leg-hip-thrust', 'kneeling-hip-thrust', 'standing-leg-curl', 'kneeling-leg-curl', 'standing-cable-hip-abduction',
  'bayesian-cable-curl', 'single-arm-machine-curl', 'hammer-preacher-curl', 'one-arm-overhead-cable-extension',
  'cable-triceps-kickback', 'dumbbell-triceps-kickback', 'single-arm-machine-triceps-extension', 'lean-away-cable-lateral-raise',
]);

/** Load types that differ from the equipment default (dumbbell/kettlebell → per_hand, else total). */
const LOAD_TYPE_OVERRIDES: Record<string, LoadType> = {
  // One dumbbell, typed weight is the whole load.
  'goblet-squat': 'total',
  'dumbbell-overhead-extension': 'total',
  'dumbbell-row': 'total',
  'concentration-curl': 'total',
  'single-arm-lateral-raise': 'total',
  'single-leg-rdl': 'total',
  'single-leg-calf-raise': 'total',
  'dumbbell-preacher-curl': 'total',
  'hammer-preacher-curl': 'total',
  'dumbbell-triceps-kickback': 'total',
  // Body weight plus optional added weight (belt, vest, plate).
  'push-up': 'bodyweight_plus',
  // One dumbbell carried in one hand: the typed weight is the whole load.
  'suitcase-carry': 'total',
  'incline-push-up': 'bodyweight_plus',
  'inverted-row': 'bodyweight_plus',
  'nordic-curl': 'bodyweight_plus',
  'glute-ham-raise': 'bodyweight_plus',
  'bodyweight-sissy-squat': 'bodyweight_plus',
  'tibialis-raise': 'bodyweight_plus',
  // One dumbbell on the hips.
  'single-leg-hip-thrust': 'total',
  // Assistance is subtracted from body weight.
  'assisted-nordic-curl': 'assisted',
  // A weight plate held in both hands: one load.
  'plate-front-raise': 'total',
  dips: 'bodyweight_plus',
  'pull-up': 'bodyweight_plus',
  'chin-up': 'bodyweight_plus',
  'bench-dip': 'bodyweight_plus',
  'back-extension': 'bodyweight_plus',
  'horizontal-back-extension': 'bodyweight_plus',
  // Assistance is subtracted from body weight.
  'assisted-pull-up': 'assisted',
  'assisted-dip': 'assisted',
};

export interface SeedFlags {
  isCompound: boolean;
  isUnilateral: boolean;
  loadType: LoadType;
}

export function seedFlags(ex: SeedExercise): SeedFlags {
  const byEquipment: LoadType = ex.equipment === 'dumbbell' || ex.equipment === 'kettlebell' ? 'per_hand' : 'total';
  return {
    isCompound: COMPOUND_SLUGS.has(ex.slug),
    isUnilateral: UNILATERAL_SLUGS.has(ex.slug),
    loadType: LOAD_TYPE_OVERRIDES[ex.slug] ?? byEquipment,
  };
}

/** Exported for tests: every slug a flag list mentions must exist. */
export const FLAGGED_SLUGS = [...COMPOUND_SLUGS, ...UNILATERAL_SLUGS, ...Object.keys(LOAD_TYPE_OVERRIDES)];
