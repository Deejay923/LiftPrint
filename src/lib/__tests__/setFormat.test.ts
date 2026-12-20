import type { SetRow } from '@/db/workouts';

import { copyFromPrevious, formatLoggedSet, formatPrevious, repTarget, setLabels } from '../setFormat';

const set = (p: Partial<SetRow>): SetRow => ({
  id: 's',
  workout_exercise_id: 'we',
  position: 0,
  type: 'working',
  weight_kg: null,
  weight_input: null,
  input_unit: null,
  right_weight_kg: null,
  right_weight_input: null,
  reps: null,
  reps_left: null,
  reps_right: null,
  bodyweight_kg: null,
  duration_s: null,
  distance_m: null,
  incline_pct: null,
  speed_kmh: null,
  resistance: null,
  target_rep_min: null,
  target_rep_max: null,
  target_to_failure: 0,
  target_rir: null,
  rest_after_s: null,
  completed: 1,
  completed_at: null,
  hit_failure: null,
  rpe: null,
  target_duration_s: null,
  ...p,
});

const lift = { log_type: 'weight_reps' as const, load_type: 'total' as const };

describe('set labels', () => {
  it('numbers working sets and tags the rest', () => {
    expect(setLabels(['warmup', 'warmup', 'working', 'working', 'rest_pause', 'drop'])).toEqual(['W', 'W', '1', '2', 'RP', 'D']);
    // Myo-reps mini-sets (rest-pause, short of failure, small target) read "M".
    expect(
      setLabels([
        { type: 'working', to_failure: 0, rep_max: 20 },
        { type: 'rest_pause', to_failure: 0, rep_max: 5 },
        { type: 'rest_pause', to_failure: 1, rep_max: null },
      ]),
    ).toEqual(['1', 'M', 'RP']);
  });
});

describe('previous column', () => {
  it('shows weight × reps exactly as typed', () => {
    expect(formatPrevious(set({ weight_kg: 102.06, weight_input: 225, input_unit: 'lb', reps: 5 }), lift, 'lb')).toBe('225 × 5');
  });

  it('converts when shown in the other unit', () => {
    expect(formatPrevious(set({ weight_kg: 100, weight_input: 100, input_unit: 'kg', reps: 5 }), lift, 'lb')).toBe('220.5 × 5');
  });

  it('shows both sides of a per-side set', () => {
    expect(formatPrevious(set({ weight_kg: 20, weight_input: 20, input_unit: 'kg', reps_left: 10, reps_right: 9 }), lift, 'kg')).toBe('20 × 10/9');
  });

  it('shows added weight or BW for bodyweight moves, and assistance as a minus', () => {
    const pullUp = { log_type: 'bodyweight_reps' as const, load_type: 'bodyweight_plus' as const };
    expect(formatPrevious(set({ weight_kg: 10, weight_input: 10, input_unit: 'kg', reps: 8 }), pullUp, 'kg')).toBe('+10 × 8');
    expect(formatPrevious(set({ reps: 8 }), pullUp, 'kg')).toBe('BW × 8');
    const assisted = { log_type: 'weight_reps' as const, load_type: 'assisted' as const };
    expect(formatPrevious(set({ weight_kg: 30, weight_input: 30, input_unit: 'kg', reps: 8 }), assisted, 'kg')).toBe('−30 × 8');
  });

  it('shows time and distance for cardio', () => {
    expect(formatPrevious(set({ duration_s: 60 }), { log_type: 'duration', load_type: 'total' }, 'kg')).toBe('1:00');
    expect(formatPrevious(set({ distance_m: 5000, duration_s: 1500 }), { log_type: 'distance_duration', load_type: 'total' }, 'kg')).toBe('5 km · 25:00');
  });

  it('is a dash when there was no previous set', () => {
    expect(formatPrevious(undefined, lift, 'kg')).toBe('–');
  });
});

describe('copy from previous', () => {
  it('copies what was done, not the targets', () => {
    const patch = copyFromPrevious(set({ weight_kg: 50, reps: 9, target_rep_max: 12, type: 'drop' }));
    expect(patch).toMatchObject({ weight_kg: 50, reps: 9 });
    expect(patch).not.toHaveProperty('type');
    expect(patch).not.toHaveProperty('target_rep_max');
  });
});

describe('rep target', () => {
  it('formats ranges and failure', () => {
    expect(repTarget({ target_rep_min: 8, target_rep_max: 12, target_to_failure: 0 })).toBe('8–12');
    expect(repTarget({ target_rep_min: 5, target_rep_max: 5, target_to_failure: 0 })).toBe('5');
    expect(repTarget({ target_rep_min: 8, target_rep_max: 12, target_to_failure: 1 })).toBe('F');
    expect(repTarget({ target_rep_min: null, target_rep_max: null, target_to_failure: 0 })).toBe('');
  });
});

describe('weight + time sets', () => {
  const carry = { log_type: 'weight_duration' as const, load_type: 'per_hand' as const };

  it('reads back as weight and time', () => {
    expect(formatPrevious(set({ weight_kg: 32, weight_input: 32, input_unit: 'kg', duration_s: 75 }), carry, 'kg')).toBe('32 · 1:15');
    expect(formatPrevious(set({ duration_s: 60 }), carry, 'kg')).toBe('1:00');
    expect(formatPrevious(set({}), carry, 'kg')).toBe('–');
  });
});

describe('went to failure', () => {
  const bench = { log_type: 'weight_reps', load_type: 'total' } as const;
  const logged = { weight_kg: 100, weight_input: 100, input_unit: 'kg', reps: 6 } as const;

  it('adds F when reading a set back, and nothing otherwise', () => {
    expect(formatLoggedSet(set({ ...logged, hit_failure: 1 }), bench, 'kg')).toBe('100 kg × 6 · F');
    expect(formatPrevious(set({ ...logged, hit_failure: 1 }), bench, 'kg')).toBe('100 × 6 · F');
    for (const hit_failure of [0, null]) expect(formatLoggedSet(set({ ...logged, hit_failure }), bench, 'kg')).toBe('100 kg × 6');
  });
});

describe('RPE and carry distance', () => {
  const carry = { log_type: 'weight_duration' as const, load_type: 'total' as const };
  it('shows a set rating instead of F', () => {
    const ex = { log_type: 'weight_reps' as const, load_type: 'total' as const };
    const s = set({ weight_kg: 100, reps: 5, hit_failure: 0, rpe: 8.5 });
    expect(formatPrevious(s, ex, 'kg')).toBe('100 × 5 · RPE 8.5');
    expect(formatPrevious({ ...s, rpe: null, hit_failure: 1 }, ex, 'kg')).toBe('100 × 5 · F');
  });
  it('reads a carry by its tracking mode', () => {
    const s = set({ weight_kg: 32, duration_s: 30, distance_m: 36.576 });
    expect(formatPrevious(s, carry, 'kg')).toBe('32 · 0:30');
    expect(formatPrevious(s, { ...carry, track_mode: 'distance' }, 'lb')).toContain('40 yd');
    expect(formatPrevious(s, { ...carry, track_mode: 'distance' }, 'kg')).not.toContain('0:30');
    expect(formatLoggedSet(s, { ...carry, track_mode: 'both' }, 'kg')).toContain('36.6 m');
    expect(formatLoggedSet(s, { ...carry, track_mode: 'both' }, 'kg')).toContain('0:30');
  });
});
