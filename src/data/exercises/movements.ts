import { seedExerciseId } from './types';

/* ───────── Equipment options ─────────
 * One movement, several tools. The movement stays fixed on the exercise card; the equipment is a
 * small dropdown, so a taken rack or machine is one tap. Each option is its own exercise (its
 * own history and weights), because dumbbell numbers don't carry over from a barbell.
 */
export interface Movement {
  name: string;
  options: { label: string; slug: string }[];
}

export const MOVEMENTS: Movement[] = [
  { name: 'Bench press', options: [{ label: 'Barbell', slug: 'barbell-bench-press' }, { label: 'Dumbbell', slug: 'dumbbell-bench-press' }, { label: 'Machine', slug: 'machine-chest-press' }, { label: 'Smith machine', slug: 'smith-bench-press' }] },
  { name: 'Incline press', options: [{ label: 'Barbell', slug: 'incline-barbell-bench-press' }, { label: 'Dumbbell', slug: 'incline-dumbbell-press' }, { label: 'Machine', slug: 'machine-incline-press' }, { label: 'Smith machine', slug: 'smith-incline-press' }] },
  { name: 'Chest fly', options: [{ label: 'Cable', slug: 'cable-fly' }, { label: 'Cable (high to low)', slug: 'high-to-low-cable-fly' }, { label: 'Cable (low to high)', slug: 'low-to-high-cable-fly' }, { label: 'Machine', slug: 'pec-deck' }, { label: 'Dumbbell', slug: 'dumbbell-fly' }] },
  { name: 'Vertical pull', options: [{ label: 'Cable', slug: 'lat-pulldown' }, { label: 'Cable (close grip)', slug: 'close-grip-lat-pulldown' }, { label: 'Bodyweight', slug: 'pull-up' }, { label: 'Machine', slug: 'machine-lat-pulldown' }, { label: 'Assisted machine', slug: 'assisted-pull-up' }] },
  { name: 'Row', options: [{ label: 'Barbell', slug: 'barbell-row' }, { label: 'Dumbbell', slug: 'dumbbell-row' }, { label: 'Cable', slug: 'seated-cable-row' }, { label: 'T-bar', slug: 't-bar-row' }, { label: 'Chest-supported', slug: 'chest-supported-row' }, { label: 'Machine', slug: 'machine-row' }, { label: 'Chest-supported (plate)', slug: 'plate-loaded-chest-supported-row' }] },
  { name: 'Overhead press', options: [{ label: 'Barbell', slug: 'overhead-press' }, { label: 'Dumbbell', slug: 'seated-dumbbell-press' }, { label: 'Machine', slug: 'machine-shoulder-press' }, { label: 'Smith machine', slug: 'smith-overhead-press' }] },
  { name: 'Lateral raise', options: [{ label: 'Dumbbell', slug: 'lateral-raise' }, { label: 'Cable', slug: 'cable-lateral-raise' }, { label: 'Machine', slug: 'machine-lateral-raise' }, { label: 'One-arm dumbbell', slug: 'single-arm-lateral-raise' }] },
  { name: 'Rear delt', options: [{ label: 'Cable (single arm)', slug: 'cable-rear-delt-fly' }, { label: 'Machine', slug: 'reverse-pec-deck' }, { label: 'Dumbbell', slug: 'reverse-dumbbell-fly' }, { label: 'Cable (face pull)', slug: 'face-pull' }] },
  { name: 'Pullover', options: [{ label: 'Machine', slug: 'machine-pullover' }, { label: 'Cable', slug: 'straight-arm-pulldown' }] },
  { name: 'Biceps curl', options: [{ label: 'Barbell', slug: 'barbell-curl' }, { label: 'Dumbbell', slug: 'dumbbell-curl' }, { label: 'Cable', slug: 'cable-curl' }, { label: 'Machine', slug: 'machine-curl' }] },
  { name: 'Preacher curl', options: [{ label: 'EZ bar', slug: 'preacher-curl' }, { label: 'Machine', slug: 'machine-preacher-curl' }, { label: 'One-arm dumbbell', slug: 'dumbbell-preacher-curl' }] },
  { name: 'Triceps extension', options: [{ label: 'Cable (overhead)', slug: 'overhead-cable-extension' }, { label: 'Dumbbell (overhead)', slug: 'dumbbell-overhead-extension' }, { label: 'EZ bar (lying)', slug: 'skull-crusher' }, { label: 'Machine', slug: 'machine-triceps-extension' }] },
  { name: 'Dip', options: [{ label: 'Bodyweight', slug: 'dips' }, { label: 'Assisted machine', slug: 'assisted-dip' }, { label: 'Seated machine', slug: 'seated-dip-machine' }] },
  { name: 'Triceps pushdown', options: [{ label: 'Cable', slug: 'tricep-pushdown' }, { label: 'One-arm cable', slug: 'single-arm-pushdown' }] },
  { name: 'Squat', options: [{ label: 'Barbell', slug: 'back-squat' }, { label: 'Smith machine', slug: 'smith-squat' }, { label: 'Hack squat', slug: 'hack-squat' }, { label: 'Leg press', slug: 'leg-press' }, { label: 'Dumbbell (goblet)', slug: 'goblet-squat' }] },
  { name: 'Deadlift', options: [{ label: 'Barbell', slug: 'deadlift' }, { label: 'Trap bar', slug: 'trap-bar-deadlift' }, { label: 'Sumo', slug: 'sumo-deadlift' }] },
  { name: 'Romanian deadlift', options: [{ label: 'Barbell', slug: 'romanian-deadlift' }, { label: 'Dumbbell', slug: 'dumbbell-romanian-deadlift' }, { label: 'Smith machine', slug: 'smith-romanian-deadlift' }, { label: 'One-leg dumbbell', slug: 'single-leg-rdl' }] },
  { name: 'Hip thrust', options: [{ label: 'Barbell', slug: 'hip-thrust' }, { label: 'Machine', slug: 'machine-hip-thrust' }, { label: 'Smith machine', slug: 'smith-hip-thrust' }] },
  { name: 'Split squat', options: [{ label: 'Dumbbell', slug: 'bulgarian-split-squat' }, { label: 'Smith machine', slug: 'smith-split-squat' }] },
  { name: 'Calf raise', options: [{ label: 'Standing machine', slug: 'standing-calf-raise' }, { label: 'Seated machine', slug: 'seated-calf-raise' }, { label: 'Leg press', slug: 'leg-press-calf-raise' }, { label: 'Smith machine', slug: 'smith-calf-raise' }, { label: 'One-leg dumbbell', slug: 'single-leg-calf-raise' }] },
  { name: 'Leg curl', options: [{ label: 'Seated machine', slug: 'leg-curl' }, { label: 'Lying machine', slug: 'lying-leg-curl' }, { label: 'One-leg machine', slug: 'single-leg-curl' }] },
  { name: 'Shrug', options: [{ label: 'Dumbbell', slug: 'dumbbell-shrug' }, { label: 'Barbell', slug: 'barbell-shrug' }, { label: 'Smith machine', slug: 'smith-shrug' }, { label: 'Machine', slug: 'machine-shrug' }] },
  { name: 'Crunch', options: [{ label: 'Cable', slug: 'cable-crunch' }, { label: 'Machine', slug: 'machine-crunch' }] },
  { name: 'Carry', options: [{ label: 'Dumbbell', slug: 'farmers-carry' }, { label: 'Kettlebell', slug: 'kettlebell-farmers-carry' }, { label: 'Sandbag (bear hug)', slug: 'sandbag-carry' }] },
  { name: 'Leg extension', options: [{ label: 'Machine', slug: 'leg-extension' }, { label: 'One-leg machine', slug: 'single-leg-extension' }] },
];

export interface EquipmentChoice {
  movement: string;
  /** The label of the exercise's own option, e.g. "Barbell". */
  current: string;
  options: { label: string; exerciseId: string }[];
}

/** The movement an exercise belongs to and its equipment options; null for custom or one-off exercises. */
export function equipmentChoice(exerciseId: string): EquipmentChoice | null {
  for (const m of MOVEMENTS) {
    const mine = m.options.find((o) => seedExerciseId(o.slug) === exerciseId);
    if (mine) {
      return { movement: m.name, current: mine.label, options: m.options.map((o) => ({ label: o.label, exerciseId: seedExerciseId(o.slug) })) };
    }
  }
  return null;
}

/** Exercise ids of the same movement on other equipment. */
export function variantIds(exerciseId: string): string[] {
  return (equipmentChoice(exerciseId)?.options ?? []).map((o) => o.exerciseId).filter((id) => id !== exerciseId);
}
