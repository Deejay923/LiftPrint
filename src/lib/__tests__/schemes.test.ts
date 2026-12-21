import { MOVEMENTS, SEED_EXERCISES, seedExerciseId } from '@/data/exercises';
import { SEED_VIEW } from '@/lib/movementView';
import {
  BUILTIN_SCHEMES,
  describeSets,
  expandScheme,
  FAILURE_CAUTION_SLUGS,
  failureWindow,
  guidedLine,
  timedKind,
  resolveScheme,
  rirText,
  SCHEME_IDS,
  timeCostMinutes,
  describeTimed,
  type GuidedSet,
  type Scheme,
} from '@/lib/schemes';

const flags = { is_compound: 0, compound_override: null, is_unilateral: 0, unilateral_override: null };
const defaults = { compoundSchemeId: SCHEME_IDS.heavy, isolationSchemeId: SCHEME_IDS.straight };
const custom: Scheme = { id: 'c1', name: 'Mine', builtin: false, sets: [{ type: 'working', rep_min: 5, rep_max: 5, to_failure: false, rest_after_s: 90 }] };
const all = [...BUILTIN_SCHEMES, custom];

describe('built-in schemes', () => {
  it('every built-in has every guide field filled', () => {
    for (const s of BUILTIN_SCHEMES) {
      expect(s.guide).toBeDefined();
      for (const v of Object.values(s.guide!)) expect(v.trim().length).toBeGreaterThan(3);
      expect(s.sets.some((x) => x.type !== 'warmup')).toBe(true);
    }
  });

  it('match the plan table', () => {
    expect(describeSets(BUILTIN_SCHEMES.find((s) => s.id === SCHEME_IDS.straight)!.sets)).toBe('3 × 8–12');
    expect(describeSets(BUILTIN_SCHEMES.find((s) => s.id === SCHEME_IDS.heavy)!.sets)).toBe('4 × 5–8');
    expect(describeSets(BUILTIN_SCHEMES.find((s) => s.id === SCHEME_IDS.restPause)!.sets)).toBe('2 × F + 1 × RP');
    expect(describeSets(BUILTIN_SCHEMES.find((s) => s.id === SCHEME_IDS.myo)!.sets)).toBe('1 × 12–20 + 5 × mini');
    expect(describeSets(BUILTIN_SCHEMES.find((s) => s.id === SCHEME_IDS.drop)!.sets)).toBe('2 × 8–12 + 1 × F + 1 × drop');
  });

  it('estimates time from sets and rests', () => {
    // 3 × (40 s + 120 s) = 8 min
    expect(timeCostMinutes(BUILTIN_SCHEMES[0].sets)).toBe(8);
    expect(timeCostMinutes([{ rest_after_s: null }])).toBe(1);
  });

  it('expands to planned sets', () => {
    const p = expandScheme(BUILTIN_SCHEMES.find((s) => s.id === SCHEME_IDS.restPause)!.sets);
    expect(p.map((x) => [x.type, x.target_to_failure, x.rest_after_s])).toEqual([
      ['working', true, 120],
      ['working', true, 30],
      ['rest_pause', true, 120],
    ]);
  });
});

describe('resolveScheme', () => {
  it('uses the exercise default, then compound/isolation default, then straight sets', () => {
    expect(resolveScheme({ ...flags, default_scheme_id: 'c1' }, defaults, all).id).toBe('c1');
    expect(resolveScheme({ ...flags, is_compound: 1, default_scheme_id: null }, defaults, all).id).toBe(SCHEME_IDS.heavy);
    expect(resolveScheme({ ...flags, default_scheme_id: null }, defaults, all).id).toBe(SCHEME_IDS.straight);
    // The user's override wins over the seed flag.
    expect(resolveScheme({ ...flags, is_compound: 1, compound_override: 0, default_scheme_id: null }, defaults, all).id).toBe(SCHEME_IDS.straight);
  });

  it('falls through when a scheme was deleted', () => {
    expect(resolveScheme({ ...flags, default_scheme_id: 'gone' }, { ...defaults, isolationSchemeId: 'gone' }, all).id).toBe(SCHEME_IDS.straight);
  });
});

const g = (over: Partial<GuidedSet>): GuidedSet => ({
  type: 'working',
  target_rep_min: 8,
  target_rep_max: 12,
  target_to_failure: 0,
  target_rir: 2,
  completed: 0,
  ...over,
});

describe('guidedLine', () => {
  it('describes the next working set', () => {
    expect(guidedLine([g({ completed: 1 }), g({}), g({})])).toBe('Set 2 of 3: aim for 8–12 reps, stop with 1–2 left.');
    expect(guidedLine([g({ completed: 1 })])).toBeNull();
  });

  it('handles failure, rest-pause, myo mini-sets, drops and warm-ups', () => {
    const fail = g({ target_to_failure: 1, target_rep_min: null, target_rep_max: null, target_rir: null });
    expect(guidedLine([fail, fail], { min: 8, max: 15 })).toBe('Set 1 of 2: go to failure. Aim for 8–15 reps.');
    expect(guidedLine([{ ...fail, completed: 1 }, fail])).toBe('Set 2 of 2: same weight, go to failure. Fewer reps is expected.');
    expect(guidedLine([{ ...fail, completed: 1 }, { ...fail, type: 'rest_pause' }])).toMatch(/^Rest-pause: same weight/);
    const mini = g({ type: 'rest_pause', target_rep_min: 3, target_rep_max: 5, target_rir: null });
    expect(guidedLine([g({ completed: 1 }), { ...mini, completed: 1 }, mini])).toBe(
      "Mini-set 2: 3–5 reps, same weight. Stop the sequence if you can't get 3.",
    );
    expect(guidedLine([g({ type: 'drop' })])).toMatch(/^Drop set/);
    expect(guidedLine([g({ type: 'warmup', target_rep_min: 5, target_rep_max: 5 })])).toMatch(/^Warm-up × 5/);
  });

  it('says during warm-ups which working sets go to failure', () => {
    const warm = g({ type: 'warmup', target_rep_min: 5, target_rep_max: 5 });
    const work = g({});
    const fail = g({ target_to_failure: 1 });
    expect(guidedLine([warm, work, work, fail])).toMatch(/Don't tire yourself\. Then 3 working sets, the last to failure\.$/);
    expect(guidedLine([warm, work, fail, fail])).toMatch(/Then 3 working sets, the last 2 to failure\.$/);
    expect(guidedLine([warm, fail, fail])).toMatch(/Then 2 working sets, all to failure\.$/);
    expect(guidedLine([warm, fail, work])).toMatch(/Then 2 working sets, 1 of them to failure\.$/);
    expect(guidedLine([warm, fail])).toMatch(/Then 1 working set to failure\.$/);
    expect(guidedLine([warm, work])).toMatch(/Don't tire yourself\.$/);
  });

  it('words RIR', () => {
    expect(rirText(2)).toBe('stop with 1–2 left');
    expect(rirText(1)).toBe('stop with 1 left');
    expect(rirText(null)).toBeNull();
  });
});

describe('failureWindow', () => {
  it('compound 5–10, isolation 8–15, small or one-side 10–20', () => {
    expect(failureWindow({ ...flags, is_compound: 1, primary_muscle: 'chest' })).toEqual({ min: 5, max: 10 });
    expect(failureWindow({ ...flags, primary_muscle: 'chest' })).toEqual({ min: 8, max: 15 });
    expect(failureWindow({ ...flags, primary_muscle: 'biceps' })).toEqual({ min: 10, max: 20 });
    expect(failureWindow({ ...flags, is_unilateral: 1, primary_muscle: 'quads' })).toEqual({ min: 10, max: 20 });
  });
});

describe('exercise lists', () => {
  const slugs = new Set(SEED_EXERCISES.map((e) => e.slug));
  it('every caution and movement slug exists', () => {
    for (const s of FAILURE_CAUTION_SLUGS) expect(slugs).toContain(s);
    for (const m of MOVEMENTS) for (const o of m.options) expect(slugs).toContain(o.slug);
  });

  it('no exercise is in two movements, and labels are unique per movement', () => {
    const seen = new Set<string>();
    for (const m of MOVEMENTS) {
      expect(new Set(m.options.map((o) => o.label)).size).toBe(m.options.length);
      for (const o of m.options) {
        expect(seen.has(o.slug)).toBe(false);
        seen.add(o.slug);
      }
    }
  });

  it('finds the equipment options for an exercise', () => {
    const c = SEED_VIEW.wayOf(seedExerciseId('dumbbell-bench-press'))!;
    expect(c.movement.name).toBe('Bench press');
    expect(c.way.label).toBe('Dumbbell');
    expect(SEED_VIEW.variantIds(seedExerciseId('dumbbell-bench-press'))).toContain(seedExerciseId('barbell-bench-press'));
    expect(SEED_VIEW.wayOf('custom-id')).toBeNull();
  });
});

describe('timed plans', () => {
  it('reads "3 × 1:00" only when every set has the same target', () => {
    expect(describeTimed([{ target_duration_s: 60 }, { target_duration_s: 60 }, { target_duration_s: 60 }])).toBe('3 × 1:00');
    expect(describeTimed([{ target_duration_s: 60 }, { target_duration_s: null }])).toBe('2 sets');
    expect(describeTimed([{}])).toBe('1 set');
  });

  it('uses the target time for the estimate', () => {
    expect(timeCostMinutes([{ rest_after_s: 60, target_duration_s: 1800 }])).toBe(31);
  });
});

describe('guidedLine on timed exercises', () => {
  const t = (over: Partial<GuidedSet> = {}) => g({ target_rep_min: null, target_rep_max: null, target_rir: null, ...over });
  it('names the target time, never reps', () => {
    expect(guidedLine([t({ target_duration_s: 45 }), t({ target_duration_s: 45 }), t({ target_duration_s: 45 })], null, 'grip')).toBe('Set 1 of 3: aim for 0:45.');
  });
  it('says what to go until when there is no target', () => {
    expect(guidedLine([t(), t(), t()], null, 'grip')).toBe('Set 1 of 3: go until your grip is about to give.');
    expect(guidedLine([t(), t()], null, 'form')).toBe('Set 1 of 2: go until your form slips.');
    expect(guidedLine([t()], null, 'form')).toBe('Set 1: go until your form slips.');
  });
  it('drops the rep parts of warm-up, drop and rest-pause lines', () => {
    for (const type of ['warmup', 'drop', 'rest_pause'] as const) {
      expect(guidedLine([t({ type, target_rep_min: 5, target_rep_max: 5, target_rir: 2 })], null, 'form')).not.toMatch(/rep|left|failure/i);
    }
  });
  it('tells carries from other timed moves by slug, and skips rep exercises', () => {
    expect(timedKind({ log_type: 'weight_duration', slug: 'farmers-carry' })).toBe('grip');
    expect(timedKind({ log_type: 'duration', slug: 'plank' })).toBe('form');
    expect(timedKind({ log_type: 'distance_duration', slug: 'treadmill' })).toBe('form');
    expect(timedKind({ log_type: 'weight_reps', slug: 'back-squat' })).toBeNull();
  });
});
