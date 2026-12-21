import {
  EQUIPMENT_LABEL,
  MOVEMENTS,
  MUSCLE_GROUP,
  MUSCLE_LABEL,
  STANDALONE_SLUGS,
  seedAliases,
  SEED_EXERCISES,
  seedExerciseId,
  seedFlags,
  type Muscle,
} from '../exercises';
import { SEED_VIEW } from '@/lib/movementView';

const LOG_TYPES = ['weight_reps', 'bodyweight_reps', 'duration', 'distance_duration', 'weight_duration'];

describe('built-in exercise library', () => {
  it('has a reasonable number of exercises', () => {
    expect(SEED_EXERCISES.length).toBeGreaterThanOrEqual(70);
  });

  it('uses unique slugs and unique names', () => {
    const slugs = SEED_EXERCISES.map((e) => e.slug);
    const names = SEED_EXERCISES.map((e) => e.name.toLowerCase());
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('uses url-safe slugs (they are permanent ids)', () => {
    for (const e of SEED_EXERCISES) {
      expect(e.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    expect(seedExerciseId('deadlift')).toBe('seed:deadlift');
  });

  it('only references known muscles, equipment and log types', () => {
    const muscles = Object.keys(MUSCLE_LABEL);
    for (const e of SEED_EXERCISES) {
      expect(muscles).toContain(e.primary);
      for (const m of e.secondary ?? []) expect(muscles).toContain(m);
      expect(Object.keys(EQUIPMENT_LABEL)).toContain(e.equipment);
      if (e.logType) expect(LOG_TYPES).toContain(e.logType);
    }
  });

  it('never lists the primary muscle as a secondary one', () => {
    for (const e of SEED_EXERCISES) {
      expect(e.secondary ?? []).not.toContain(e.primary);
    }
  });

  it('maps every muscle to a group', () => {
    for (const m of Object.keys(MUSCLE_LABEL) as Muscle[]) {
      expect(MUSCLE_GROUP[m]).toBeDefined();
    }
  });

  it('gives every exercise a full write-up (steps + cues + mistakes)', () => {
    const missing = SEED_EXERCISES.filter((e) => !(e.steps?.length && e.cues?.length && e.mistakes?.length)).map((e) => e.slug);
    expect(missing).toEqual([]);
    for (const e of SEED_EXERCISES) {
      expect(e.steps!.length).toBeGreaterThanOrEqual(3);
      for (const line of [...e.steps!, ...e.cues!, ...e.mistakes!]) {
        expect(line.trim().length).toBeGreaterThan(3);
      }
    }
  });

  it('covers every muscle group a commercial gym trains', () => {
    const groups = new Set(SEED_EXERCISES.map((e) => MUSCLE_GROUP[e.primary]));
    for (const g of ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio']) {
      expect(groups).toContain(g);
    }
  });

  it('logs cardio by time/distance and planks by time', () => {
    for (const e of SEED_EXERCISES.filter((x) => x.primary === 'cardio')) {
      expect(['duration', 'distance_duration']).toContain(e.logType);
    }
    const plank = SEED_EXERCISES.find((e) => e.slug === 'plank');
    expect(plank?.logType).toBe('duration');
  });

  it('includes the big compound lifts', () => {
    const slugs = SEED_EXERCISES.map((e) => e.slug);
    for (const s of ['back-squat', 'barbell-bench-press', 'deadlift', 'overhead-press', 'barbell-row', 'pull-up']) {
      expect(slugs).toContain(s);
    }
  });

  it('writes a loadType only where it differs from the equipment default', () => {
    for (const e of SEED_EXERCISES.filter((x) => x.loadType)) {
      const byEquipment = e.equipment === 'dumbbell' || e.equipment === 'kettlebell' ? 'per_hand' : 'total';
      expect([e.slug, e.loadType]).not.toEqual([e.slug, byEquipment]);
    }
  });

  it('marks landmine only on barbell seeds', () => {
    const landmine = SEED_EXERCISES.filter((e) => e.landmine);
    expect(landmine.map((e) => e.slug).sort()).toEqual(['landmine-press', 'meadows-row']);
    for (const e of landmine) expect(e.equipment).toBe('barbell');
  });

  it('marks the big lifts as compound and never cardio or core', () => {
    for (const s of ['back-squat', 'barbell-bench-press', 'deadlift', 'overhead-press', 'barbell-row', 'pull-up']) {
      expect(seedFlags(SEED_EXERCISES.find((e) => e.slug === s)!).isCompound).toBe(true);
    }
    for (const e of SEED_EXERCISES.filter((x) => ['Cardio', 'Core'].includes(MUSCLE_GROUP[x.primary]))) {
      expect(seedFlags(e).isCompound).toBe(false);
    }
  });

  it('gives sensible load types', () => {
    const flags = (slug: string) => seedFlags(SEED_EXERCISES.find((e) => e.slug === slug)!);
    expect(flags('dumbbell-bench-press').loadType).toBe('per_hand');
    expect(flags('goblet-squat').loadType).toBe('total'); // one dumbbell
    expect(flags('dumbbell-row').loadType).toBe('total'); // one dumbbell, one arm
    expect(flags('pull-up').loadType).toBe('bodyweight_plus');
    expect(flags('assisted-pull-up').loadType).toBe('assisted');
    expect(flags('back-squat').loadType).toBe('total');
  });

  it('includes single-arm and single-leg accessories, logged per side', () => {
    const unilateral = SEED_EXERCISES.filter((e) => seedFlags(e).isUnilateral);
    expect(unilateral.length).toBeGreaterThanOrEqual(12);
    for (const e of unilateral) expect(e.logType ?? 'weight_reps').toBe('weight_reps');
  });

  it('builds equipment dropdowns only from real exercises, each in one movement', () => {
    const slugs = new Set(SEED_EXERCISES.map((e) => e.slug));
    const listed = MOVEMENTS.flatMap((m) => m.options.map((o) => o.slug));
    for (const s of listed) expect(slugs).toContain(s);
    expect(new Set(listed).size).toBe(listed.length);
    for (const m of MOVEMENTS) expect(m.options.length).toBeGreaterThanOrEqual(1);
  });

  it('gives every movement valid axes and a unique combination per way', () => {
    for (const m of MOVEMENTS) {
      const axisIds = m.axes.map((a) => a.id);
      expect(new Set(axisIds).size).toBe(axisIds.length);
      for (const a of m.axes) {
        expect(a.values.length).toBeGreaterThan(0);
        expect(new Set(a.values).size).toBe(a.values.length);
        if (a.base) expect(a.values).toContain(a.base);
      }
      const combos = new Set<string>();
      for (const o of m.options) {
        for (const [axis, value] of Object.entries(o.values)) {
          expect(axisIds).toContain(axis);
          expect(m.axes.find((a) => a.id === axis)!.values).toContain(value);
        }
        const key = m.axes.map((a) => o.values[a.id] ?? '-').join('|');
        expect(combos.has(key)).toBe(false);
        combos.add(key);
        expect(o.label.length).toBeGreaterThan(0);
        expect(o.id).toBe(seedExerciseId(o.slug));
      }
    }
  });

  it('names the equipment on every way (an absent one would show a "Standard" equipment chip)', () => {
    for (const m of MOVEMENTS) {
      if (!m.axes.some((a) => a.id === 'equipment')) continue;
      const unnamed = m.options.filter((o) => o.values.equipment === undefined).map((o) => o.slug);
      expect({ movement: m.name, unnamed }).toEqual({ movement: m.name, unnamed: [] });
    }
  });

  it('puts every non-cardio exercise in a movement or on the standalone list, never both', () => {
    const inMovement = new Set(MOVEMENTS.flatMap((m) => m.options.map((o) => o.slug)));
    for (const s of STANDALONE_SLUGS) {
      expect(SEED_EXERCISES.map((e) => e.slug)).toContain(s);
      expect(inMovement.has(s)).toBe(false);
    }
    const loose = SEED_EXERCISES.filter((e) => e.primary !== 'cardio' && !inMovement.has(e.slug) && !STANDALONE_SLUGS.has(e.slug)).map((e) => e.slug);
    expect(loose).toEqual([]);
  });

  it('derives way labels from the axes, leaving the plain value out', () => {
    const label = (slug: string) => MOVEMENTS.flatMap((m) => m.options).find((o) => o.slug === slug)!.label;
    expect(label('barbell-bench-press')).toBe('Barbell');
    expect(label('decline-bench-press')).toBe('Barbell · Decline');
    expect(label('single-arm-lat-pulldown')).toBe('Cable · One arm');
    expect(label('close-grip-lat-pulldown')).toBe('Cable · Close');
    expect(label('leg-extension')).toBe('Machine');
    expect(label('single-leg-extension')).toBe('Machine · One leg');
    expect(label('single-leg-press')).toBe('Leg press · One leg');
  });

  it('joins the one-offs to their movements and keeps Leg press apart from Squat', () => {
    const movementOf = (slug: string) => MOVEMENTS.find((m) => m.options.some((o) => o.slug === slug))?.name;
    expect(movementOf('chin-up')).toBe('Vertical pull');
    expect(movementOf('arnold-press')).toBe('Overhead press');
    expect(movementOf('hammer-curl')).toBe('Biceps curl');
    expect(movementOf('single-leg-press')).toBe('Leg press');
    expect(movementOf('hack-squat')).toBe('Leg press');
    expect(movementOf('back-squat')).toBe('Squat');
    expect(movementOf('front-squat')).toBe('Front squat');
    expect(movementOf('back-extension')).toBe('Back extension');
  });

  it('offers a way chip only where there is more than one way', () => {
    expect(SEED_VIEW.variantIds(seedExerciseId('front-squat'))).toEqual([]);
    expect(SEED_VIEW.variantIds(seedExerciseId('back-squat'))).toHaveLength(2);
    expect(SEED_VIEW.wayOf(seedExerciseId('back-squat'))?.movement.options).toHaveLength(3);
  });

  it('places the daily-lift seeds in their movements', () => {
    const movementOf = (slug: string) => MOVEMENTS.find((m) => m.options.some((o) => o.slug === slug))?.name;
    expect(movementOf('pendulum-squat')).toBe('Machine squat');
    expect(movementOf('pendulum-reverse-lunge')).toBe('Lunge');
    expect(movementOf('walking-lunge')).toBe('Lunge');
    expect(movementOf('pendulum-hip-press')).toBe('Hip thrust');
    expect(movementOf('reverse-grip-lat-pulldown')).toBe('Vertical pull');
    expect(movementOf('wide-grip-seated-row')).toBe('Row');
    expect(movementOf('rope-pushdown')).toBe('Triceps pushdown');
    expect(movementOf('reverse-hyper')).toBe('Back extension');
    const label = (slug: string) => MOVEMENTS.flatMap((m) => m.options).find((o) => o.slug === slug)!.label;
    expect(label('rope-pushdown')).toBe('Rope');
    expect(label('back-extension')).toBe('45°');
    expect(label('horizontal-back-extension')).toBe('Horizontal');
    expect(label('reverse-grip-lat-pulldown')).toBe('Cable · Underhand');
  });

  it('places the chest and shoulder seeds in their movements', () => {
    const movementOf = (slug: string) => MOVEMENTS.find((m) => m.options.some((o) => o.slug === slug))?.name;
    expect(movementOf('plate-loaded-chest-press')).toBe('Bench press');
    expect(movementOf('super-incline-press-plate-loaded')).toBe('Incline press');
    expect(movementOf('incline-cable-fly')).toBe('Chest fly');
    expect(movementOf('single-arm-cable-chest-press')).toBe('Cable chest press');
    expect(movementOf('incline-push-up')).toBe('Push-up');
    expect(movementOf('push-up')).toBe('Push-up');
    expect(movementOf('smith-upright-row')).toBe('Upright row');
    expect(movementOf('front-raise')).toBe('Front raise');
    expect(movementOf('viking-press')).toBe('Overhead press');
    expect(movementOf('lean-away-cable-lateral-raise')).toBe('Lateral raise');
    expect(movementOf('reverse-cable-crossover')).toBe('Rear delt');
    expect(movementOf('cable-y-raise')).toBe('Y-raise');
  });

  it('places the back seeds in their movements', () => {
    const movementOf = (slug: string) => MOVEMENTS.find((m) => m.options.some((o) => o.slug === slug))?.name;
    for (const s of ['pendlay-row', 'meadows-row', 'inverted-row', 'lever-row-plate-loaded', 'machine-row-underhand', 'one-arm-underhand-row-plate-loaded']) {
      expect(movementOf(s)).toBe('Row');
    }
    for (const s of ['dumbbell-pullover', 'rope-straight-arm-pulldown', 'plate-loaded-pullover']) expect(movementOf(s)).toBe('Pullover');
    for (const s of ['cable-shrug', 'trap-bar-shrug', 'plate-loaded-shrug']) expect(movementOf(s)).toBe('Shrug');
    expect(movementOf('loaded-hip-extension')).toBe('Back extension');
  });

  it('places the arm seeds in their movements', () => {
    const movementOf = (slug: string) => MOVEMENTS.find((m) => m.options.some((o) => o.slug === slug))?.name;
    for (const s of ['ez-bar-curl', 'bayesian-cable-curl', 'spider-curl', 'rope-hammer-curl', 'plate-loaded-seated-curl', 'single-arm-machine-curl']) {
      expect(movementOf(s)).toBe('Biceps curl');
    }
    expect(movementOf('reverse-cable-curl')).toBe('Reverse curl');
    expect(movementOf('hammer-preacher-curl')).toBe('Preacher curl');
    expect(movementOf('reverse-grip-pushdown')).toBe('Triceps pushdown');
    for (const s of ['dumbbell-skull-crusher', 'cable-triceps-kickback', 'single-arm-machine-triceps-extension']) {
      expect(movementOf(s)).toBe('Triceps extension');
    }
    expect(movementOf('smith-jm-press')).toBe('JM press');
    expect(movementOf('close-grip-bench-press')).toBe('Close-grip bench press');
    expect(movementOf('plate-loaded-seated-dip')).toBe('Dip');
  });

  it('places the leg seeds in their movements', () => {
    const movementOf = (slug: string) => MOVEMENTS.find((m) => m.options.some((o) => o.slug === slug))?.name;
    expect(movementOf('vertical-leg-press')).toBe('Leg press');
    for (const s of ['reverse-lunge', 'smith-reverse-lunge', 'machine-lunge', 'machine-step-up']) expect(movementOf(s)).toBe('Lunge');
    expect(movementOf('stiff-legged-deadlift')).toBe('Romanian deadlift');
    expect(movementOf('plate-loaded-deadlift')).toBe('Deadlift');
    expect(movementOf('machine-glute-kickback')).toBe('Glute kickback');
    for (const s of ['glute-bridge', 'single-leg-hip-thrust', 'kneeling-hip-thrust']) expect(movementOf(s)).toBe('Hip thrust');
    for (const s of ['standing-leg-curl', 'nordic-curl', 'glute-ham-raise', 'assisted-nordic-curl']) expect(movementOf(s)).toBe('Leg curl');
    expect(movementOf('donkey-calf-raise')).toBe('Calf raise');
    expect(movementOf('machine-sissy-squat')).toBe('Sissy squat');
    expect(movementOf('standing-cable-hip-abduction')).toBe('Hip abduction');
    expect(movementOf('hip-abduction')).toBe('Hip abduction');
    expect(movementOf('plate-loaded-leg-extension')).toBe('Leg extension');
    expect(movementOf('machine-bulgarian-split-squat')).toBe('Split squat');
  });

  it('places the core seeds in their movements', () => {
    const movementOf = (slug: string) => MOVEMENTS.find((m) => m.options.some((o) => o.slug === slug))?.name;
    for (const s of ['hanging-leg-raise', 'hanging-knee-raise', 'captains-chair-leg-raise', 'lying-leg-raise']) expect(movementOf(s)).toBe('Leg raise');
    for (const s of ['decline-sit-up', 'weighted-crunch', 'oblique-crunch-machine']) expect(movementOf(s)).toBe('Crunch');
    for (const s of ['cable-woodchop-high-to-low', 'rotational-twist-machine']) expect(movementOf(s)).toBe('Woodchop');
    expect(movementOf('suitcase-carry')).toBe('Carry');
    expect(STANDALONE_SLUGS).toContain('pallof-press');
  });

  it('finds Weighted Push-Up through the plain push-up', () => {
    const p = SEED_EXERCISES.find((e) => e.slug === 'push-up')!;
    expect(p.aliases!.join(' ')).toContain('weighted push-up');
  });

  it('finds Back Extension by its aliases', () => {
    const be = SEED_EXERCISES.find((e) => e.slug === 'back-extension')!;
    for (const w of ['45', 'hyperextension', 'roman chair']) expect(be.aliases!.join(' ')).toContain(w);
    expect(seedAliases(seedExerciseId('back-extension'))).toEqual(be.aliases);
    expect(seedAliases('custom-id')).toEqual([]);
  });

  it('knows the plate-loaded equipment type', () => {
    expect(EQUIPMENT_LABEL.plate_loaded).toBe('Plate-loaded');
    const row = SEED_EXERCISES.find((e) => e.slug === 'plate-loaded-chest-supported-row')!;
    expect(row.equipment).toBe('plate_loaded');
    expect(seedFlags(row).loadType).toBe('total');
  });

  it('offers machine or Smith options for the common free-weight lifts', () => {
    const labels = (name: string) => MOVEMENTS.find((m) => m.name === name)!.options.map((o) => o.label);
    expect(labels('Incline press')).toEqual(expect.arrayContaining(['Machine', 'Smith machine']));
    expect(labels('Overhead press')).toContain('Smith machine');
    expect(labels('Romanian deadlift')).toContain('Smith machine');
    expect(labels('Hip thrust')).toContain('Machine');
    expect(labels('Shrug')).toEqual(expect.arrayContaining(['Barbell', 'Machine']));
  });
});
