/**
 * Movement ids, axis ids, axis values and bases are stored in users' custom exercises
 * (exercises.movement_id and exercises.axis_values), on their phones and in their backups and
 * shared routines. This list freezes them: adding a movement, an axis or a value is fine (add it
 * here too), but removing or renaming any of them would silently unjoin or change custom
 * exercises, so it fails. A base is frozen too: a custom that leaves an axis out is read as being
 * at its base.
 */
import { MOVEMENTS } from '@/data/exercises';

const RULE = "stored in users' custom exercises: never rename, add a new value instead";

type Frozen = Record<string, Record<string, { values: string[]; base?: string }>>;

// prettier-ignore
const FROZEN: Frozen = {
  'bench-press': {
    equipment: { values: ["Barbell", "Dumbbell", "Machine", "Plate-loaded", "Smith machine"] },
    angle: { values: ["Flat", "Decline", "Standing"], base: "Flat" },
    grip: { values: ["Standard", "Wide"], base: "Standard" },
  },
  'incline-press': {
    equipment: { values: ["Barbell", "Dumbbell", "Machine", "Plate-loaded", "Smith machine"] },
    angle: { values: ["Incline", "Super incline"], base: "Incline" },
  },
  'chest-fly': {
    equipment: { values: ["Cable", "Machine", "Plate-loaded", "Dumbbell"] },
    path: { values: ["Level", "High to low", "Low to high", "Incline"], base: "Level" },
  },
  'vertical-pull': {
    equipment: { values: ["Cable", "Machine", "Plate-loaded", "Bodyweight", "Assisted"] },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
    grip: { values: ["Wide", "Close", "Neutral", "Underhand"], base: "Wide" },
  },
  'row': {
    equipment: { values: ["Barbell", "Dumbbell", "Cable", "T-bar", "Machine", "Plate-loaded", "Landmine", "Bodyweight"] },
    style: { values: ["Bent-over", "Seated", "Chest-supported", "Pendlay", "Seal", "Inverted", "High", "Low", "Lever", "Vertical", "T-bar"], base: "Bent-over" },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
    grip: { values: ["Close", "Wide", "Overhand", "Neutral", "Underhand"] },
  },
  'overhead-press': {
    equipment: { values: ["Barbell", "Dumbbell", "Machine", "Plate-loaded", "Landmine", "Smith machine"] },
    style: { values: ["Standard", "Arnold", "Standing", "Push press", "Viking", "Jammer"], base: "Standard" },
  },
  'lateral-raise': {
    equipment: { values: ["Dumbbell", "Cable", "Machine", "Plate-loaded"] },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
    style: { values: ["Standing", "Seated", "Lean-away"], base: "Standing" },
  },
  'rear-delt': {
    equipment: { values: ["Cable", "Machine", "Dumbbell"] },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
    style: { values: ["Fly", "Face pull", "Crossover", "Row"], base: "Fly" },
  },
  'pullover': {
    equipment: { values: ["Machine", "Plate-loaded", "Cable", "Dumbbell"] },
    handle: { values: ["Bar", "Rope"] },
  },
  'biceps-curl': {
    equipment: { values: ["Barbell", "EZ bar", "Dumbbell", "Cable", "Machine", "Plate-loaded"] },
    grip: { values: ["Standard", "Hammer"], base: "Standard" },
    position: { values: ["Standing", "Incline", "Concentration", "Spider", "Bayesian", "Seated"], base: "Standing" },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
  },
  'preacher-curl': {
    equipment: { values: ["EZ bar", "Cable", "Machine", "Dumbbell"] },
    grip: { values: ["Standard", "Hammer"], base: "Standard" },
  },
  'reverse-curl': {
    equipment: { values: ["EZ bar", "Cable"] },
  },
  'triceps-extension': {
    equipment: { values: ["Cable", "Dumbbell", "EZ bar", "Machine"] },
    position: { values: ["Overhead", "Lying", "Kickback"] },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
  },
  'dip': {
    equipment: { values: ["Bodyweight", "Assisted", "Seated machine", "Plate-loaded"] },
  },
  'triceps-pushdown': {
    handle: { values: ["Bar", "Rope", "Reverse grip"] },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
  },
  'squat': {
    equipment: { values: ["Barbell", "Smith machine", "Dumbbell"] },
  },
  'machine-squat': {
    machine: { values: ["Pendulum", "Belt", "V-squat", "Hip hack", "Reverse V", "Power", "Ground-base"] },
  },
  'lunge': {
    style: { values: ["Walking", "Step-up", "Reverse", "Forward"], base: "Walking" },
    equipment: { values: ["Dumbbell", "Smith machine", "Plate-loaded"] },
  },
  'front-squat': {
    equipment: { values: ["Barbell"] },
  },
  'leg-press': {
    machine: { values: ["Leg press", "Horizontal", "Vertical", "Hack squat"] },
    legs: { values: ["Both legs", "One leg"], base: "Both legs" },
  },
  'deadlift': {
    equipment: { values: ["Barbell", "Trap bar", "Plate-loaded"] },
    style: { values: ["Conventional", "Sumo"], base: "Conventional" },
  },
  'romanian-deadlift': {
    equipment: { values: ["Barbell", "Dumbbell", "Smith machine"] },
    legs: { values: ["Both legs", "One leg"], base: "Both legs" },
    style: { values: ["Romanian", "Stiff-legged"], base: "Romanian" },
  },
  'hip-thrust': {
    equipment: { values: ["Barbell", "Dumbbell", "Machine", "Plate-loaded", "Smith machine"] },
    position: { values: ["Bench", "Floor", "Kneeling"], base: "Bench" },
    legs: { values: ["Both legs", "One leg"], base: "Both legs" },
  },
  'split-squat': {
    equipment: { values: ["Dumbbell", "Smith machine", "Plate-loaded"] },
  },
  'calf-raise': {
    equipment: { values: ["Machine", "Smith machine", "Dumbbell"] },
    position: { values: ["Standing", "Seated", "Leg press", "Donkey", "Horizontal"], base: "Standing" },
    legs: { values: ["Both legs", "One leg"], base: "Both legs" },
  },
  'leg-curl': {
    position: { values: ["Seated", "Lying", "Standing", "Kneeling", "Nordic", "Assisted nordic", "Glute-ham"], base: "Seated" },
    legs: { values: ["Both legs", "One leg"], base: "Both legs" },
  },
  'shrug': {
    equipment: { values: ["Dumbbell", "Barbell", "Trap bar", "Smith machine", "Cable", "Machine", "Plate-loaded"] },
  },
  'crunch': {
    equipment: { values: ["Cable", "Machine", "Bodyweight", "Weighted"] },
    style: { values: ["Crunch", "Oblique", "Decline sit-up"], base: "Crunch" },
  },
  'carry': {
    equipment: { values: ["Dumbbell", "Kettlebell", "Sandbag"] },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
  },
  'leg-raise': {
    style: { values: ["Hanging", "Hanging knee", "Captain's chair", "Lying"] },
  },
  'woodchop': {
    style: { values: ["High to low", "Low to high", "Machine"] },
  },
  'leg-extension': {
    equipment: { values: ["Machine", "Plate-loaded"] },
    legs: { values: ["Both legs", "One leg"], base: "Both legs" },
  },
  'glute-kickback': {
    equipment: { values: ["Cable", "Machine"] },
  },
  'sissy-squat': {
    equipment: { values: ["Bodyweight", "Machine"] },
  },
  'hip-abduction': {
    position: { values: ["Seated", "Standing", "Lying"], base: "Seated" },
    equipment: { values: ["Machine", "Cable"] },
  },
  'close-grip-bench-press': {
    equipment: { values: ["Barbell", "Smith machine"] },
  },
  'jm-press': {
    equipment: { values: ["Barbell", "Smith machine"] },
  },
  'cable-chest-press': {
    position: { values: ["Standing", "Seated"], base: "Standing" },
    arms: { values: ["Both arms", "One arm"], base: "Both arms" },
  },
  'push-up': {
    angle: { values: ["Flat", "Incline"], base: "Flat" },
  },
  'upright-row': {
    equipment: { values: ["Cable", "Barbell", "Smith machine"] },
  },
  'front-raise': {
    equipment: { values: ["Dumbbell", "Cable", "Plate"] },
  },
  'y-raise': {
    equipment: { values: ["Cable", "Dumbbell"] },
  },
  'back-extension': {
    angle: { values: ["45°", "Horizontal"], base: "45°" },
    type: { values: ["Standard", "Loaded", "Reverse hyper", "Machine", "Posterior chain"], base: "Standard" },
  },
};

describe('movement ids are permanent', () => {
  it('every frozen movement, axis, value and base still exists', () => {
    const problems: string[] = [];
    for (const [id, axes] of Object.entries(FROZEN)) {
      const m = MOVEMENTS.find((x) => x.id === id);
      if (!m) {
        problems.push(`movement '${id}' is gone`);
        continue;
      }
      for (const [axisId, frozen] of Object.entries(axes)) {
        const axis = m.axes.find((a) => a.id === axisId);
        if (!axis) {
          problems.push(`${id}: axis '${axisId}' is gone`);
          continue;
        }
        for (const v of frozen.values) if (!axis.values.includes(v)) problems.push(`${id}.${axisId}: value '${v}' is gone`);
        if (axis.base !== frozen.base) problems.push(`${id}.${axisId}: base changed from ${JSON.stringify(frozen.base)} to ${JSON.stringify(axis.base)}`);
      }
    }
    expect(problems.map((p) => `${p} (${RULE})`)).toEqual([]);
  });

  it('every movement, axis and value is in the frozen list (add new ones to it)', () => {
    const missing: string[] = [];
    for (const m of MOVEMENTS) {
      const axes = FROZEN[m.id];
      if (!axes) {
        missing.push(m.id);
        continue;
      }
      for (const a of m.axes) for (const v of a.values) if (!axes[a.id]?.values.includes(v)) missing.push(`${m.id}.${a.id}: ${v}`);
    }
    expect(missing).toEqual([]);
  });

  it('ids are unique kebab-case', () => {
    const ids = MOVEMENTS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    for (const m of MOVEMENTS) {
      const axisIds = m.axes.map((a) => a.id);
      expect(new Set(axisIds).size).toBe(axisIds.length);
      for (const a of m.axes) expect(new Set(a.values.map((v) => v.toLowerCase())).size).toBe(a.values.length);
    }
  });
});
