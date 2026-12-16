import { bumpedWeight, countedReps, failureFeedback, isFirstFailure, progressionFor, type ProgressionSet } from '../progression';

const ex = { log_type: 'weight_reps', load_type: 'total' } as const;

function set(reps: number | [number, number], weight: number | null = 185, extra: Partial<ProgressionSet> = {}): ProgressionSet {
  const perSide = Array.isArray(reps);
  return {
    type: 'working',
    completed: 1,
    weight_kg: weight == null ? null : weight * 0.45359237,
    weight_input: weight,
    input_unit: weight == null ? null : 'lb',
    right_weight_kg: null,
    right_weight_input: null,
    reps: perSide ? null : reps,
    reps_left: perSide ? reps[0] : null,
    reps_right: perSide ? reps[1] : null,
    target_rep_min: 8,
    target_rep_max: 12,
    target_to_failure: 0,
    ...extra,
  };
}

const range = { min: 8, max: 12 };

describe('progressionFor', () => {
  it('says nothing without history', () => {
    expect(progressionFor(ex, [], range, 'lb')).toBeNull();
  });

  it('adds weight when every working set hit the top', () => {
    const p = progressionFor(ex, [set(12), set(12), set(13)], range, 'lb')!;
    expect(p.kind).toBe('add_weight');
    expect(p.message).toBe('↑ You hit 12 on every set. Weight +5 lb, aim for 8+.');
    expect(p.lastWeight).toBe(185);
  });

  it('keeps the weight when a set fell below the bottom', () => {
    const p = progressionFor(ex, [set(10), set(9), set(7)], range, 'lb')!;
    expect(p.kind).toBe('stay');
    expect(p.message).toBe('Stay at 185 lb until you reach 8+ on every set.');
  });

  it('asks to beat last time when in range', () => {
    const p = progressionFor(ex, [set(10), set(9), set(8)], range, 'lb')!;
    expect(p.kind).toBe('beat');
    expect(p.message).toBe('Last: 10 · 9 · 8. Aim for one more rep on any set.');
  });

  it('ignores warm-ups, drop and rest-pause sets and unticked sets', () => {
    const prev = [
      set(5, 95, { type: 'warmup' }),
      set(12),
      set(12),
      set(6, 135, { type: 'drop' }),
      set(4, 185, { type: 'rest_pause' }),
      set(3, 185, { completed: 0 }),
    ];
    expect(progressionFor(ex, prev, range, 'lb')!.kind).toBe('add_weight');
  });

  it('says nothing when the workout had only warm-ups', () => {
    expect(progressionFor(ex, [set(10, 95, { type: 'warmup' })], range, 'lb')).toBeNull();
  });

  it('works with a single set', () => {
    expect(progressionFor(ex, [set(12)], range, 'lb')!.kind).toBe('add_weight');
  });

  it('uses each set’s own target, falling back to the plan’s', () => {
    const own = [set(8, 185, { target_rep_min: 5, target_rep_max: 8 })];
    expect(progressionFor(ex, own, range, 'lb')!.kind).toBe('add_weight');
    const none = [set(12, 185, { target_rep_min: null, target_rep_max: null })];
    expect(progressionFor(ex, none, range, 'lb')!.kind).toBe('add_weight');
    expect(progressionFor(ex, none, null, 'lb')).toBeNull();
  });

  it('uses the weaker side for unilateral sets', () => {
    expect(progressionFor(ex, [set([12, 11]), set([12, 12])], range, 'lb')!.kind).toBe('beat');
    expect(progressionFor(ex, [set([12, 7])], range, 'lb')!.kind).toBe('stay');
    expect(progressionFor(ex, [set([12, 12])], range, 'lb')!.message).toContain('Weight +5 lb');
    expect(countedReps({ reps: null, reps_left: 9, reps_right: 11 })).toBe(9);
  });

  it('skips timed and distance exercises', () => {
    expect(progressionFor({ log_type: 'duration', load_type: 'total' }, [set(12)], range, 'lb')).toBeNull();
    expect(progressionFor({ log_type: 'distance_duration', load_type: 'total' }, [set(12)], range, 'lb')).toBeNull();
  });

  it('uses kg increments for sets typed in kg', () => {
    const kg = set(12, null, { weight_kg: 80, weight_input: 80, input_unit: 'kg' });
    const p = progressionFor(ex, [kg], range, 'lb')!;
    expect(p.unit).toBe('kg');
    expect(p.message).toContain('Weight +2.5 kg');
  });

  it('per_hand adds one increment per dumbbell', () => {
    const p = progressionFor({ ...ex, load_type: 'per_hand' }, [set(12, 50)], range, 'lb')!;
    expect(p.kind).toBe('add_weight');
    expect(bumpedWeight(set(12, 50), 'per_hand', 'lb')).toBe(55);
  });

  it('assisted: less assistance, and add reps when none is left', () => {
    const a = { ...ex, load_type: 'assisted' } as const;
    const p = progressionFor(a, [set(12, 40)], range, 'lb')!;
    expect(p.message).toBe('↑ You hit 12 on every set. Assistance −5 lb, aim for 8+.');
    expect(bumpedWeight(set(12, 40), 'assisted', 'lb')).toBe(35);
    expect(bumpedWeight(set(12, 2.5), 'assisted', 'lb')).toBe(0);
    expect(progressionFor(a, [set(12, 0)], range, 'lb')!.kind).toBe('add_reps_or_weight');
    expect(progressionFor(a, [set(6, 40)], range, 'lb')!.message).toBe('Stay at 40 lb assistance until you reach 8+ on every set.');
  });

  it('bodyweight with nothing added: add reps or add weight', () => {
    const bw = { log_type: 'bodyweight_reps', load_type: 'bodyweight_plus' } as const;
    const p = progressionFor(bw, [set(12, null)], range, 'lb')!;
    expect(p.kind).toBe('add_reps_or_weight');
    expect(p.message).toBe('↑ You hit 12 on every set. Add reps, or add 5 lb.');
    expect(progressionFor(bw, [set(12, 25)], range, 'lb')!.kind).toBe('add_weight');
    expect(progressionFor(bw, [set(6, null)], range, 'lb')!.message).toBe('Stay here until you reach 8+ on every set.');
  });
});

describe('failure feedback follows what was logged', () => {
  const window = { min: 6, max: 10 };
  const done = { type: 'working', completed: 1, reps: 4, reps_left: null, reps_right: null } as const;

  it('judges a set marked as failed, not one you stopped short on', () => {
    expect(failureFeedback({ ...done, target_to_failure: 1, hit_failure: 0 }, window, true)).toBeNull();
    expect(failureFeedback({ ...done, target_to_failure: 0, hit_failure: 1 }, window, true)?.kind).toBe('below');
  });

  it('goes by the plan on sets from before it was logged', () => {
    expect(failureFeedback({ ...done, target_to_failure: 1, hit_failure: null }, window, true)?.kind).toBe('below');
  });

  it('counts the first set that actually failed as the first', () => {
    const sets = [
      { type: 'working', target_to_failure: 1, hit_failure: 0 },
      { type: 'working', target_to_failure: 1, hit_failure: 1 },
    ] as const;
    expect(isFirstFailure(sets, 1)).toBe(true);
  });
});
