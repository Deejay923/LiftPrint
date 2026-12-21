import { seedExerciseId } from './types';

/* ───────── Movements and their axes ─────────
 * One movement, several ways to do it. The movement stays fixed; each axis (equipment, one or
 * both arms, grip, position…) is a small choice, so a taken rack or machine is one tap. Every
 * way is its own exercise (its own history and weights), because dumbbell numbers don't carry
 * over from a barbell and a wide grip isn't a close grip.
 *
 * A way names the values it has on some axes; an axis it leaves out doesn't apply to it (a
 * machine row has no grip). No two ways of a movement may have the same values.
 */
export interface Axis {
  id: string;
  label: string;
  values: string[];
  /** The plain value of this axis ("Both arms", "Flat", "Standing"): left out of a way's label. */
  base?: string;
}

export interface MovementWay {
  /** The seed's slug; null for a custom exercise that joined the movement (src/lib/movementView.ts). */
  slug: string | null;
  /** The way's exercise id (seedExerciseId(slug), or a custom's id): what the chooser, search and history key on. */
  id: string;
  values: Record<string, string>;
  /** Derived from the values: "Cable · One arm". */
  label: string;
}

/** A built-in way: always a seed. */
export interface SeedWay extends MovementWay {
  slug: string;
}

export interface Movement<W extends MovementWay = MovementWay> {
  /**
   * Permanent id, stored in custom exercises (exercises.movement_id): never rename or reuse one.
   * The name is free to change. movementIds.test.ts freezes ids, axis ids and values.
   */
  id: string;
  name: string;
  axes: Axis[];
  options: W[];
}

export type SeedMovement = Movement<SeedWay>;

const eq = (values: string[]): Axis => ({ id: 'equipment', label: 'Equipment', values });
const arms: Axis = { id: 'arms', label: 'Arms', values: ['Both arms', 'One arm'], base: 'Both arms' };
const legs: Axis = { id: 'legs', label: 'Legs', values: ['Both legs', 'One leg'], base: 'Both legs' };

/** "Cable · One arm": the way's values in axis order, the plain ones left out. */
export function wayLabel(axes: readonly Axis[], values: Record<string, string>): string {
  const present = axes.filter((a) => values[a.id] !== undefined);
  const shown = present.filter((a) => values[a.id] !== a.base).map((a) => values[a.id]);
  return (shown.length ? shown : present.slice(0, 1).map((a) => values[a.id])).join(' · ');
}

type WayDef = [slug: string, values: Record<string, string>];

function movement(id: string, name: string, axes: Axis[], ways: WayDef[]): SeedMovement {
  return { id, name, axes, options: ways.map(([slug, values]) => ({ slug, id: seedExerciseId(slug), values, label: wayLabel(axes, values) })) };
}

export const MOVEMENTS: SeedMovement[] = [
  movement(
    'bench-press', 'Bench press',
    [
      eq(['Barbell', 'Dumbbell', 'Machine', 'Plate-loaded', 'Smith machine']),
      { id: 'angle', label: 'Angle', values: ['Flat', 'Decline', 'Standing'], base: 'Flat' },
      { id: 'grip', label: 'Grip', values: ['Standard', 'Wide'], base: 'Standard' },
    ],
    [
      ['barbell-bench-press', { equipment: 'Barbell', angle: 'Flat' }],
      ['dumbbell-bench-press', { equipment: 'Dumbbell', angle: 'Flat' }],
      ['machine-chest-press', { equipment: 'Machine', angle: 'Flat' }],
      ['smith-bench-press', { equipment: 'Smith machine', angle: 'Flat' }],
      ['decline-bench-press', { equipment: 'Barbell', angle: 'Decline' }],
      ['plate-loaded-chest-press', { equipment: 'Plate-loaded', angle: 'Flat' }],
      ['wide-chest-press-plate-loaded', { equipment: 'Plate-loaded', angle: 'Flat', grip: 'Wide' }],
      ['decline-chest-press-plate-loaded', { equipment: 'Plate-loaded', angle: 'Decline' }],
      ['standing-chest-press-plate-loaded', { equipment: 'Plate-loaded', angle: 'Standing' }],
    ],
  ),
  movement(
    'incline-press', 'Incline press',
    [eq(['Barbell', 'Dumbbell', 'Machine', 'Plate-loaded', 'Smith machine']), { id: 'angle', label: 'Angle', values: ['Incline', 'Super incline'], base: 'Incline' }],
    [
      ['incline-barbell-bench-press', { equipment: 'Barbell' }],
      ['incline-dumbbell-press', { equipment: 'Dumbbell' }],
      ['machine-incline-press', { equipment: 'Machine' }],
      ['smith-incline-press', { equipment: 'Smith machine' }],
      ['plate-loaded-incline-press', { equipment: 'Plate-loaded', angle: 'Incline' }],
      ['super-incline-press-plate-loaded', { equipment: 'Plate-loaded', angle: 'Super incline' }],
    ],
  ),
  movement(
    'chest-fly', 'Chest fly',
    [eq(['Cable', 'Machine', 'Plate-loaded', 'Dumbbell']), { id: 'path', label: 'Path', values: ['Level', 'High to low', 'Low to high', 'Incline'], base: 'Level' }],
    [
      ['cable-fly', { equipment: 'Cable', path: 'Level' }],
      ['high-to-low-cable-fly', { equipment: 'Cable', path: 'High to low' }],
      ['low-to-high-cable-fly', { equipment: 'Cable', path: 'Low to high' }],
      ['pec-deck', { equipment: 'Machine', path: 'Level' }],
      ['dumbbell-fly', { equipment: 'Dumbbell', path: 'Level' }],
      ['incline-dumbbell-fly', { equipment: 'Dumbbell', path: 'Incline' }],
      ['incline-cable-fly', { equipment: 'Cable', path: 'Incline' }],
      ['plate-loaded-fly', { equipment: 'Plate-loaded', path: 'Level' }],
      ['incline-plate-loaded-fly', { equipment: 'Plate-loaded', path: 'Incline' }],
    ],
  ),
  movement(
    'vertical-pull', 'Vertical pull',
    [
      eq(['Cable', 'Machine', 'Plate-loaded', 'Bodyweight', 'Assisted']),
      arms,
      { id: 'grip', label: 'Grip', values: ['Wide', 'Close', 'Neutral', 'Underhand'], base: 'Wide' },
    ],
    [
      ['lat-pulldown', { equipment: 'Cable', arms: 'Both arms', grip: 'Wide' }],
      ['close-grip-lat-pulldown', { equipment: 'Cable', arms: 'Both arms', grip: 'Close' }],
      ['single-arm-lat-pulldown', { equipment: 'Cable', arms: 'One arm', grip: 'Wide' }],
      ['pull-up', { equipment: 'Bodyweight', arms: 'Both arms', grip: 'Wide' }],
      ['chin-up', { equipment: 'Bodyweight', arms: 'Both arms', grip: 'Underhand' }],
      ['machine-lat-pulldown', { equipment: 'Machine', arms: 'Both arms', grip: 'Wide' }],
      ['assisted-pull-up', { equipment: 'Assisted', arms: 'Both arms', grip: 'Wide' }],
      ['neutral-grip-lat-pulldown', { equipment: 'Cable', arms: 'Both arms', grip: 'Neutral' }],
      ['reverse-grip-lat-pulldown', { equipment: 'Cable', arms: 'Both arms', grip: 'Underhand' }],
      ['front-pulldown-plate-loaded', { equipment: 'Plate-loaded', arms: 'Both arms', grip: 'Neutral' }],
      ['wide-pulldown-plate-loaded', { equipment: 'Plate-loaded', arms: 'Both arms', grip: 'Wide' }],
      ['single-arm-front-pulldown-plate-loaded', { equipment: 'Plate-loaded', arms: 'One arm', grip: 'Neutral' }],
      ['single-arm-wide-pulldown-plate-loaded', { equipment: 'Plate-loaded', arms: 'One arm', grip: 'Wide' }],
    ],
  ),
  movement(
    'row', 'Row',
    [
      eq(['Barbell', 'Dumbbell', 'Cable', 'T-bar', 'Machine', 'Plate-loaded', 'Landmine', 'Bodyweight']),
      {
        id: 'style',
        label: 'Style',
        values: ['Bent-over', 'Seated', 'Chest-supported', 'Pendlay', 'Seal', 'Inverted', 'High', 'Low', 'Lever', 'Vertical', 'T-bar'],
        base: 'Bent-over',
      },
      arms,
      { id: 'grip', label: 'Grip', values: ['Close', 'Wide', 'Overhand', 'Neutral', 'Underhand'] },
    ],
    [
      ['barbell-row', { equipment: 'Barbell', style: 'Bent-over', arms: 'Both arms' }],
      ['dumbbell-row', { equipment: 'Dumbbell', style: 'Bent-over', arms: 'One arm' }],
      ['seated-cable-row', { equipment: 'Cable', style: 'Seated', arms: 'Both arms', grip: 'Close' }],
      ['single-arm-cable-row', { equipment: 'Cable', style: 'Seated', arms: 'One arm' }],
      ['t-bar-row', { equipment: 'T-bar', style: 'Bent-over', arms: 'Both arms' }],
      ['machine-row', { equipment: 'Machine', style: 'Seated', arms: 'Both arms' }],
      ['chest-supported-row', { equipment: 'Dumbbell', style: 'Chest-supported', arms: 'Both arms' }],
      ['plate-loaded-chest-supported-row', { equipment: 'Plate-loaded', style: 'Chest-supported', arms: 'Both arms' }],
      ['wide-grip-seated-row', { equipment: 'Cable', style: 'Seated', arms: 'Both arms', grip: 'Wide' }],
      ['pendlay-row', { equipment: 'Barbell', style: 'Pendlay', arms: 'Both arms' }],
      ['seal-row', { equipment: 'Barbell', style: 'Seal', arms: 'Both arms' }],
      ['meadows-row', { equipment: 'Landmine', style: 'Bent-over', arms: 'One arm' }],
      ['inverted-row', { equipment: 'Bodyweight', style: 'Inverted', arms: 'Both arms' }],
      ['high-row-plate-loaded', { equipment: 'Plate-loaded', style: 'High', arms: 'Both arms' }],
      ['low-row-plate-loaded', { equipment: 'Plate-loaded', style: 'Low', arms: 'Both arms' }],
      ['lever-row-plate-loaded', { equipment: 'Plate-loaded', style: 'Lever', arms: 'Both arms' }],
      ['vertical-row-plate-loaded', { equipment: 'Plate-loaded', style: 'Vertical', arms: 'Both arms' }],
      ['t-bar-row-plate-loaded', { equipment: 'Plate-loaded', style: 'T-bar', arms: 'Both arms' }],
      ['one-arm-row-plate-loaded', { equipment: 'Plate-loaded', style: 'Seated', arms: 'One arm' }],
      ['one-arm-underhand-row-plate-loaded', { equipment: 'Plate-loaded', style: 'Seated', arms: 'One arm', grip: 'Underhand' }],
      ['machine-row-overhand', { equipment: 'Machine', style: 'Seated', arms: 'Both arms', grip: 'Overhand' }],
      ['machine-row-neutral', { equipment: 'Machine', style: 'Seated', arms: 'Both arms', grip: 'Neutral' }],
      ['machine-row-underhand', { equipment: 'Machine', style: 'Seated', arms: 'Both arms', grip: 'Underhand' }],
    ],
  ),
  movement(
    'overhead-press', 'Overhead press',
    [
      eq(['Barbell', 'Dumbbell', 'Machine', 'Plate-loaded', 'Landmine', 'Smith machine']),
      { id: 'style', label: 'Style', values: ['Standard', 'Arnold', 'Standing', 'Push press', 'Viking', 'Jammer'], base: 'Standard' },
    ],
    [
      ['overhead-press', { equipment: 'Barbell', style: 'Standard' }],
      ['push-press', { equipment: 'Barbell', style: 'Push press' }],
      ['standing-dumbbell-press', { equipment: 'Dumbbell', style: 'Standing' }],
      ['landmine-press', { equipment: 'Landmine', style: 'Standard' }],
      ['plate-loaded-shoulder-press', { equipment: 'Plate-loaded', style: 'Standard' }],
      ['viking-press', { equipment: 'Plate-loaded', style: 'Viking' }],
      ['jammer-press', { equipment: 'Plate-loaded', style: 'Jammer' }],
      ['seated-dumbbell-press', { equipment: 'Dumbbell', style: 'Standard' }],
      ['arnold-press', { equipment: 'Dumbbell', style: 'Arnold' }],
      ['machine-shoulder-press', { equipment: 'Machine', style: 'Standard' }],
      ['smith-overhead-press', { equipment: 'Smith machine', style: 'Standard' }],
    ],
  ),
  movement(
    'lateral-raise', 'Lateral raise',
    [
      eq(['Dumbbell', 'Cable', 'Machine', 'Plate-loaded']),
      arms,
      { id: 'style', label: 'Style', values: ['Standing', 'Seated', 'Lean-away'], base: 'Standing' },
    ],
    [
      ['lateral-raise', { equipment: 'Dumbbell', arms: 'Both arms', style: 'Standing' }],
      ['single-arm-lateral-raise', { equipment: 'Dumbbell', arms: 'One arm', style: 'Standing' }],
      ['cable-lateral-raise', { equipment: 'Cable', arms: 'One arm', style: 'Standing' }],
      ['machine-lateral-raise', { equipment: 'Machine', arms: 'Both arms', style: 'Standing' }],
      ['seated-lateral-raise', { equipment: 'Dumbbell', arms: 'Both arms', style: 'Seated' }],
      ['lean-away-cable-lateral-raise', { equipment: 'Cable', arms: 'One arm', style: 'Lean-away' }],
      ['plate-loaded-lateral-raise', { equipment: 'Plate-loaded', arms: 'Both arms', style: 'Standing' }],
    ],
  ),
  movement(
    'rear-delt', 'Rear delt',
    [eq(['Cable', 'Machine', 'Dumbbell']), arms, { id: 'style', label: 'Style', values: ['Fly', 'Face pull', 'Crossover', 'Row'], base: 'Fly' }],
    [
      ['cable-rear-delt-fly', { equipment: 'Cable', arms: 'One arm', style: 'Fly' }],
      ['reverse-pec-deck', { equipment: 'Machine', arms: 'Both arms', style: 'Fly' }],
      ['reverse-dumbbell-fly', { equipment: 'Dumbbell', arms: 'Both arms', style: 'Fly' }],
      ['face-pull', { equipment: 'Cable', arms: 'Both arms', style: 'Face pull' }],
      ['reverse-cable-crossover', { equipment: 'Cable', arms: 'Both arms', style: 'Crossover' }],
      ['dumbbell-rear-delt-row', { equipment: 'Dumbbell', arms: 'Both arms', style: 'Row' }],
    ],
  ),
  movement('pullover', 'Pullover', [eq(['Machine', 'Plate-loaded', 'Cable', 'Dumbbell']), { id: 'handle', label: 'Handle', values: ['Bar', 'Rope'] }], [
    ['machine-pullover', { equipment: 'Machine' }],
    ['straight-arm-pulldown', { equipment: 'Cable' }],
    ['rope-straight-arm-pulldown', { equipment: 'Cable', handle: 'Rope' }],
    ['dumbbell-pullover', { equipment: 'Dumbbell' }],
    ['plate-loaded-pullover', { equipment: 'Plate-loaded' }],
  ]),
  movement(
    'biceps-curl', 'Biceps curl',
    [
      eq(['Barbell', 'EZ bar', 'Dumbbell', 'Cable', 'Machine', 'Plate-loaded']),
      { id: 'grip', label: 'Grip', values: ['Standard', 'Hammer'], base: 'Standard' },
      { id: 'position', label: 'Position', values: ['Standing', 'Incline', 'Concentration', 'Spider', 'Bayesian', 'Seated'], base: 'Standing' },
      arms,
    ],
    [
      ['barbell-curl', { equipment: 'Barbell', grip: 'Standard', position: 'Standing', arms: 'Both arms' }],
      ['dumbbell-curl', { equipment: 'Dumbbell', grip: 'Standard', position: 'Standing', arms: 'Both arms' }],
      ['hammer-curl', { equipment: 'Dumbbell', grip: 'Hammer', position: 'Standing', arms: 'Both arms' }],
      ['incline-dumbbell-curl', { equipment: 'Dumbbell', grip: 'Standard', position: 'Incline', arms: 'Both arms' }],
      ['concentration-curl', { equipment: 'Dumbbell', grip: 'Standard', position: 'Concentration', arms: 'One arm' }],
      ['cable-curl', { equipment: 'Cable', grip: 'Standard', position: 'Standing', arms: 'Both arms' }],
      ['single-arm-cable-curl', { equipment: 'Cable', grip: 'Standard', position: 'Standing', arms: 'One arm' }],
      ['machine-curl', { equipment: 'Machine', grip: 'Standard', position: 'Standing', arms: 'Both arms' }],
      ['ez-bar-curl', { equipment: 'EZ bar', grip: 'Standard', position: 'Standing', arms: 'Both arms' }],
      ['bayesian-cable-curl', { equipment: 'Cable', grip: 'Standard', position: 'Bayesian', arms: 'One arm' }],
      ['spider-curl', { equipment: 'Dumbbell', grip: 'Standard', position: 'Spider', arms: 'Both arms' }],
      ['rope-hammer-curl', { equipment: 'Cable', grip: 'Hammer', position: 'Standing', arms: 'Both arms' }],
      ['plate-loaded-seated-curl', { equipment: 'Plate-loaded', grip: 'Standard', position: 'Seated', arms: 'Both arms' }],
      ['single-arm-machine-curl', { equipment: 'Machine', grip: 'Standard', position: 'Standing', arms: 'One arm' }],
    ],
  ),
  movement(
    'preacher-curl', 'Preacher curl',
    [eq(['EZ bar', 'Cable', 'Machine', 'Dumbbell']), { id: 'grip', label: 'Grip', values: ['Standard', 'Hammer'], base: 'Standard' }],
    [
      ['preacher-curl', { equipment: 'EZ bar' }],
      ['machine-preacher-curl', { equipment: 'Machine' }],
      ['dumbbell-preacher-curl', { equipment: 'Dumbbell' }],
      ['cable-preacher-curl', { equipment: 'Cable' }],
      ['hammer-preacher-curl', { equipment: 'Dumbbell', grip: 'Hammer' }],
    ],
  ),
  movement('reverse-curl', 'Reverse curl', [eq(['EZ bar', 'Cable'])], [
    ['reverse-ez-curl', { equipment: 'EZ bar' }],
    ['reverse-cable-curl', { equipment: 'Cable' }],
  ]),
  movement(
    'triceps-extension', 'Triceps extension',
    [eq(['Cable', 'Dumbbell', 'EZ bar', 'Machine']), { id: 'position', label: 'Position', values: ['Overhead', 'Lying', 'Kickback'] }, arms],
    [
      ['overhead-cable-extension', { equipment: 'Cable', position: 'Overhead', arms: 'Both arms' }],
      ['dumbbell-overhead-extension', { equipment: 'Dumbbell', position: 'Overhead', arms: 'Both arms' }],
      ['skull-crusher', { equipment: 'EZ bar', position: 'Lying', arms: 'Both arms' }],
      ['machine-triceps-extension', { equipment: 'Machine', arms: 'Both arms' }],
      ['ez-bar-overhead-extension', { equipment: 'EZ bar', position: 'Overhead', arms: 'Both arms' }],
      ['dumbbell-skull-crusher', { equipment: 'Dumbbell', position: 'Lying', arms: 'Both arms' }],
      ['one-arm-overhead-cable-extension', { equipment: 'Cable', position: 'Overhead', arms: 'One arm' }],
      ['cable-triceps-kickback', { equipment: 'Cable', position: 'Kickback', arms: 'One arm' }],
      ['dumbbell-triceps-kickback', { equipment: 'Dumbbell', position: 'Kickback', arms: 'One arm' }],
      ['single-arm-machine-triceps-extension', { equipment: 'Machine', arms: 'One arm' }],
    ],
  ),
  movement('dip', 'Dip', [eq(['Bodyweight', 'Assisted', 'Seated machine', 'Plate-loaded'])], [
    ['dips', { equipment: 'Bodyweight' }],
    ['assisted-dip', { equipment: 'Assisted' }],
    ['seated-dip-machine', { equipment: 'Seated machine' }],
    ['plate-loaded-seated-dip', { equipment: 'Plate-loaded' }],
  ]),
  movement('triceps-pushdown', 'Triceps pushdown', [{ id: 'handle', label: 'Handle', values: ['Bar', 'Rope', 'Reverse grip'] }, arms], [
    ['tricep-pushdown', { handle: 'Bar', arms: 'Both arms' }],
    ['reverse-grip-pushdown', { handle: 'Reverse grip', arms: 'Both arms' }],
    ['rope-pushdown', { handle: 'Rope', arms: 'Both arms' }],
    ['single-arm-pushdown', { arms: 'One arm' }],
  ]),
  movement('squat', 'Squat', [eq(['Barbell', 'Smith machine', 'Dumbbell'])], [
    ['back-squat', { equipment: 'Barbell' }],
    ['smith-squat', { equipment: 'Smith machine' }],
    ['goblet-squat', { equipment: 'Dumbbell' }],
  ]),
  movement(
    'machine-squat', 'Machine squat',
    [{ id: 'machine', label: 'Machine', values: ['Pendulum', 'Belt', 'V-squat', 'Hip hack', 'Reverse V', 'Power', 'Ground-base'] }],
    [
      ['pendulum-squat', { machine: 'Pendulum' }],
      ['belt-squat', { machine: 'Belt' }],
      ['v-squat', { machine: 'V-squat' }],
      ['hip-hack-squat', { machine: 'Hip hack' }],
      ['reverse-v-squat', { machine: 'Reverse V' }],
      ['power-squat', { machine: 'Power' }],
      ['ground-base-squat', { machine: 'Ground-base' }],
    ],
  ),
  movement(
    'lunge', 'Lunge',
    [{ id: 'style', label: 'Style', values: ['Walking', 'Step-up', 'Reverse', 'Forward'], base: 'Walking' }, eq(['Dumbbell', 'Smith machine', 'Plate-loaded'])],
    [
      ['walking-lunge', { style: 'Walking', equipment: 'Dumbbell' }],
      ['step-up', { style: 'Step-up', equipment: 'Dumbbell' }],
      ['pendulum-reverse-lunge', { style: 'Reverse', equipment: 'Plate-loaded' }],
      ['reverse-lunge', { style: 'Reverse', equipment: 'Dumbbell' }],
      ['smith-reverse-lunge', { style: 'Reverse', equipment: 'Smith machine' }],
      ['machine-lunge', { style: 'Forward', equipment: 'Plate-loaded' }],
      ['machine-step-up', { style: 'Step-up', equipment: 'Plate-loaded' }],
    ],
  ),
  movement('front-squat', 'Front squat', [eq(['Barbell'])], [['front-squat', { equipment: 'Barbell' }]]),
  movement(
    'leg-press', 'Leg press',
    [{ id: 'machine', label: 'Machine', values: ['Leg press', 'Horizontal', 'Vertical', 'Hack squat'] }, legs],
    [
      ['leg-press', { machine: 'Leg press', legs: 'Both legs' }],
      ['horizontal-leg-press', { machine: 'Horizontal', legs: 'Both legs' }],
      ['vertical-leg-press', { machine: 'Vertical', legs: 'Both legs' }],
      ['single-leg-press', { machine: 'Leg press', legs: 'One leg' }],
      ['hack-squat', { machine: 'Hack squat', legs: 'Both legs' }],
    ],
  ),
  movement(
    'deadlift', 'Deadlift',
    [eq(['Barbell', 'Trap bar', 'Plate-loaded']), { id: 'style', label: 'Style', values: ['Conventional', 'Sumo'], base: 'Conventional' }],
    [
      ['deadlift', { equipment: 'Barbell', style: 'Conventional' }],
      ['sumo-deadlift', { equipment: 'Barbell', style: 'Sumo' }],
      ['trap-bar-deadlift', { equipment: 'Trap bar', style: 'Conventional' }],
      ['plate-loaded-deadlift', { equipment: 'Plate-loaded', style: 'Conventional' }],
    ],
  ),
  movement(
    'romanian-deadlift', 'Romanian deadlift',
    [eq(['Barbell', 'Dumbbell', 'Smith machine']), legs, { id: 'style', label: 'Style', values: ['Romanian', 'Stiff-legged'], base: 'Romanian' }],
    [
      ['romanian-deadlift', { equipment: 'Barbell', legs: 'Both legs', style: 'Romanian' }],
      ['dumbbell-romanian-deadlift', { equipment: 'Dumbbell', legs: 'Both legs', style: 'Romanian' }],
      ['smith-romanian-deadlift', { equipment: 'Smith machine', legs: 'Both legs', style: 'Romanian' }],
      ['single-leg-rdl', { equipment: 'Dumbbell', legs: 'One leg', style: 'Romanian' }],
      ['stiff-legged-deadlift', { equipment: 'Barbell', legs: 'Both legs', style: 'Stiff-legged' }],
    ],
  ),
  movement(
    'hip-thrust', 'Hip thrust',
    [
      eq(['Barbell', 'Dumbbell', 'Machine', 'Plate-loaded', 'Smith machine']),
      { id: 'position', label: 'Position', values: ['Bench', 'Floor', 'Kneeling'], base: 'Bench' },
      legs,
    ],
    [
      ['hip-thrust', { equipment: 'Barbell', position: 'Bench', legs: 'Both legs' }],
      ['machine-hip-thrust', { equipment: 'Machine', position: 'Bench', legs: 'Both legs' }],
      ['smith-hip-thrust', { equipment: 'Smith machine', position: 'Bench', legs: 'Both legs' }],
      ['pendulum-hip-press', { equipment: 'Plate-loaded', position: 'Bench', legs: 'Both legs' }],
      ['glute-bridge', { equipment: 'Barbell', position: 'Floor', legs: 'Both legs' }],
      ['single-leg-hip-thrust', { equipment: 'Dumbbell', position: 'Bench', legs: 'One leg' }],
      ['kneeling-hip-thrust', { equipment: 'Machine', position: 'Kneeling', legs: 'One leg' }],
    ],
  ),
  movement('split-squat', 'Split squat', [eq(['Dumbbell', 'Smith machine', 'Plate-loaded'])], [
    ['bulgarian-split-squat', { equipment: 'Dumbbell' }],
    ['smith-split-squat', { equipment: 'Smith machine' }],
    ['machine-bulgarian-split-squat', { equipment: 'Plate-loaded' }],
  ]),
  movement(
    'calf-raise', 'Calf raise',
    [eq(['Machine', 'Smith machine', 'Dumbbell']), { id: 'position', label: 'Position', values: ['Standing', 'Seated', 'Leg press', 'Donkey', 'Horizontal'], base: 'Standing' }, legs],
    [
      ['standing-calf-raise', { equipment: 'Machine', position: 'Standing', legs: 'Both legs' }],
      ['seated-calf-raise', { equipment: 'Machine', position: 'Seated', legs: 'Both legs' }],
      ['leg-press-calf-raise', { equipment: 'Machine', position: 'Leg press', legs: 'Both legs' }],
      ['smith-calf-raise', { equipment: 'Smith machine', position: 'Standing', legs: 'Both legs' }],
      ['single-leg-calf-raise', { equipment: 'Dumbbell', position: 'Standing', legs: 'One leg' }],
      ['donkey-calf-raise', { equipment: 'Machine', position: 'Donkey', legs: 'Both legs' }],
      ['horizontal-calf-press', { equipment: 'Machine', position: 'Horizontal', legs: 'Both legs' }],
    ],
  ),
  movement(
    'leg-curl', 'Leg curl',
    [{ id: 'position', label: 'Position', values: ['Seated', 'Lying', 'Standing', 'Kneeling', 'Nordic', 'Assisted nordic', 'Glute-ham'], base: 'Seated' }, legs],
    [
      ['leg-curl', { position: 'Seated', legs: 'Both legs' }],
      ['lying-leg-curl', { position: 'Lying', legs: 'Both legs' }],
      ['single-leg-curl', { position: 'Seated', legs: 'One leg' }],
      ['standing-leg-curl', { position: 'Standing', legs: 'One leg' }],
      ['kneeling-leg-curl', { position: 'Kneeling', legs: 'One leg' }],
      ['nordic-curl', { position: 'Nordic', legs: 'Both legs' }],
      ['assisted-nordic-curl', { position: 'Assisted nordic', legs: 'Both legs' }],
      ['glute-ham-raise', { position: 'Glute-ham', legs: 'Both legs' }],
    ],
  ),
  movement('shrug', 'Shrug', [eq(['Dumbbell', 'Barbell', 'Trap bar', 'Smith machine', 'Cable', 'Machine', 'Plate-loaded'])], [
    ['dumbbell-shrug', { equipment: 'Dumbbell' }],
    ['barbell-shrug', { equipment: 'Barbell' }],
    ['smith-shrug', { equipment: 'Smith machine' }],
    ['machine-shrug', { equipment: 'Machine' }],
    ['cable-shrug', { equipment: 'Cable' }],
    ['trap-bar-shrug', { equipment: 'Trap bar' }],
    ['plate-loaded-shrug', { equipment: 'Plate-loaded' }],
  ]),
  movement(
    'crunch', 'Crunch',
    [eq(['Cable', 'Machine', 'Bodyweight', 'Weighted']), { id: 'style', label: 'Style', values: ['Crunch', 'Oblique', 'Decline sit-up'], base: 'Crunch' }],
    [
      ['cable-crunch', { equipment: 'Cable' }],
      ['machine-crunch', { equipment: 'Machine' }],
      ['weighted-crunch', { equipment: 'Weighted' }],
      ['decline-sit-up', { equipment: 'Bodyweight', style: 'Decline sit-up' }],
      ['oblique-crunch-machine', { equipment: 'Machine', style: 'Oblique' }],
    ],
  ),
  movement('carry', 'Carry', [eq(['Dumbbell', 'Kettlebell', 'Sandbag']), arms], [
    ['farmers-carry', { equipment: 'Dumbbell' }],
    ['kettlebell-farmers-carry', { equipment: 'Kettlebell' }],
    ['sandbag-carry', { equipment: 'Sandbag' }],
    ['suitcase-carry', { equipment: 'Dumbbell', arms: 'One arm' }],
  ]),
  movement(
    'leg-raise', 'Leg raise',
    [{ id: 'style', label: 'Style', values: ['Hanging', 'Hanging knee', "Captain's chair", 'Lying'] }],
    [
      ['hanging-leg-raise', { style: 'Hanging' }],
      ['hanging-knee-raise', { style: 'Hanging knee' }],
      ['captains-chair-leg-raise', { style: "Captain's chair" }],
      ['lying-leg-raise', { style: 'Lying' }],
    ],
  ),
  movement('woodchop', 'Woodchop', [{ id: 'style', label: 'Style', values: ['High to low', 'Low to high', 'Machine'] }], [
    ['cable-woodchop-high-to-low', { style: 'High to low' }],
    ['cable-woodchop-low-to-high', { style: 'Low to high' }],
    ['rotational-twist-machine', { style: 'Machine' }],
  ]),
  movement('leg-extension', 'Leg extension', [eq(['Machine', 'Plate-loaded']), legs], [
    ['leg-extension', { equipment: 'Machine', legs: 'Both legs' }],
    ['single-leg-extension', { equipment: 'Machine', legs: 'One leg' }],
    ['plate-loaded-leg-extension', { equipment: 'Plate-loaded', legs: 'Both legs' }],
  ]),
  movement('glute-kickback', 'Glute kickback', [eq(['Cable', 'Machine'])], [
    ['cable-glute-kickback', { equipment: 'Cable' }],
    ['machine-glute-kickback', { equipment: 'Machine' }],
  ]),
  movement('sissy-squat', 'Sissy squat', [eq(['Bodyweight', 'Machine'])], [
    ['bodyweight-sissy-squat', { equipment: 'Bodyweight' }],
    ['machine-sissy-squat', { equipment: 'Machine' }],
  ]),
  movement(
    'hip-abduction', 'Hip abduction',
    [{ id: 'position', label: 'Position', values: ['Seated', 'Standing', 'Lying'], base: 'Seated' }, eq(['Machine', 'Cable'])],
    [
      ['hip-abduction', { position: 'Seated', equipment: 'Machine' }],
      ['standing-hip-abduction', { position: 'Standing', equipment: 'Machine' }],
      ['lying-hip-abduction', { position: 'Lying', equipment: 'Machine' }],
      ['standing-cable-hip-abduction', { position: 'Standing', equipment: 'Cable' }],
    ],
  ),
  movement('close-grip-bench-press', 'Close-grip bench press', [eq(['Barbell', 'Smith machine'])], [
    ['close-grip-bench-press', { equipment: 'Barbell' }],
    ['smith-close-grip-bench-press', { equipment: 'Smith machine' }],
  ]),
  movement('jm-press', 'JM press', [eq(['Barbell', 'Smith machine'])], [
    ['jm-press', { equipment: 'Barbell' }],
    ['smith-jm-press', { equipment: 'Smith machine' }],
  ]),
  movement('cable-chest-press', 'Cable chest press', [{ id: 'position', label: 'Position', values: ['Standing', 'Seated'], base: 'Standing' }, arms], [
    ['cable-chest-press', { position: 'Standing', arms: 'Both arms' }],
    ['seated-cable-chest-press', { position: 'Seated', arms: 'Both arms' }],
    ['single-arm-cable-chest-press', { position: 'Standing', arms: 'One arm' }],
  ]),
  movement('push-up', 'Push-up', [{ id: 'angle', label: 'Angle', values: ['Flat', 'Incline'], base: 'Flat' }], [
    ['push-up', { angle: 'Flat' }],
    ['incline-push-up', { angle: 'Incline' }],
  ]),
  movement('upright-row', 'Upright row', [eq(['Cable', 'Barbell', 'Smith machine'])], [
    ['cable-upright-row', { equipment: 'Cable' }],
    ['barbell-upright-row', { equipment: 'Barbell' }],
    ['smith-upright-row', { equipment: 'Smith machine' }],
  ]),
  movement('front-raise', 'Front raise', [eq(['Dumbbell', 'Cable', 'Plate'])], [
    ['front-raise', { equipment: 'Dumbbell' }],
    ['cable-front-raise', { equipment: 'Cable' }],
    ['plate-front-raise', { equipment: 'Plate' }],
  ]),
  movement('y-raise', 'Y-raise', [eq(['Cable', 'Dumbbell'])], [
    ['cable-y-raise', { equipment: 'Cable' }],
    ['incline-dumbbell-y-raise', { equipment: 'Dumbbell' }],
  ]),
  movement(
    'back-extension', 'Back extension',
    [
      { id: 'angle', label: 'Angle', values: ['45°', 'Horizontal'], base: '45°' },
      { id: 'type', label: 'Type', values: ['Standard', 'Loaded', 'Reverse hyper', 'Machine', 'Posterior chain'], base: 'Standard' },
    ],
    [
      ['back-extension', { angle: '45°', type: 'Standard' }],
      ['horizontal-back-extension', { angle: 'Horizontal', type: 'Standard' }],
      ['loaded-hip-extension', { angle: '45°', type: 'Loaded' }],
      ['reverse-hyper', { type: 'Reverse hyper' }],
      ['machine-back-extension', { type: 'Machine' }],
      ['posterior-chain-machine', { type: 'Posterior chain' }],
    ],
  ),
];

/**
 * Seed exercises that deliberately sit in no movement (no sibling to swap with, or a different
 * lift people program on its own). A test fails for any other exercise outside a movement, so a
 * new seed has to be placed on purpose.
 */
export const STANDALONE_SLUGS = new Set<string>([
  'bench-dip', 'rack-pull', 'good-morning', 'hip-adduction', 'tibialis-raise', 'cable-pull-through',
  'plank', 'pallof-press', 'ab-wheel', 'russian-twist', 'side-plank',
  'dead-bug', 'rotary-torso-machine',
]);

const MOVEMENT_BY_ID = new Map<string, SeedMovement>(MOVEMENTS.map((m) => [m.id, m]));

/** A built-in movement by its permanent id (custom exercises store it). */
export function movementById(id: string): SeedMovement | undefined {
  return MOVEMENT_BY_ID.get(id);
}

const WAY_BY_ID = new Map<string, { movement: SeedMovement; way: SeedWay }>();
for (const m of MOVEMENTS) for (const w of m.options) WAY_BY_ID.set(w.id, { movement: m, way: w });

/**
 * The movement and way a seed exercise is (null for custom exercises and one-offs). Built-ins only:
 * screens use the MovementView from src/lib/movementView.ts, which adds joined custom exercises.
 */
export function wayOf(exerciseId: string): { movement: SeedMovement; way: SeedWay } | null {
  return WAY_BY_ID.get(exerciseId) ?? null;
}

/** Exercise ids of the same built-in movement in other ways (built-ins only, like wayOf). */
export function variantIds(exerciseId: string): string[] {
  const mine = WAY_BY_ID.get(exerciseId);
  return mine ? mine.movement.options.map((o) => o.id).filter((id) => id !== exerciseId) : [];
}
