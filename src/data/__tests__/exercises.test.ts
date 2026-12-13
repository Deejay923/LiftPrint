import {
  EQUIPMENT_LABEL,
  MUSCLE_GROUP,
  MUSCLE_LABEL,
  SEED_EXERCISES,
  seedExerciseId,
  type Muscle,
} from '../exercises';

const LOG_TYPES = ['weight_reps', 'bodyweight_reps', 'duration', 'distance_duration'];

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

  it('gives full write-ups (steps + cues + mistakes) to at least 40 lifts', () => {
    const full = SEED_EXERCISES.filter((e) => e.steps?.length && e.cues?.length && e.mistakes?.length);
    expect(full.length).toBeGreaterThanOrEqual(40);
    for (const e of full) {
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
});
