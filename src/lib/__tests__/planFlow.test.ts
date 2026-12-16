import type { ExerciseFlags } from '../exercise';
import { followers, planFromSameKind } from '../planFlow';
import type { SchemeSet } from '../schemes';

const set = (over: Partial<SchemeSet> = {}): SchemeSet => ({ type: 'working', rep_min: 5, rep_max: 8, to_failure: false, rest_after_s: 180, ...over });
const flags = (over: Partial<ExerciseFlags>): ExerciseFlags => ({
  log_type: 'weight_reps',
  load_type: 'total',
  is_compound: 0,
  compound_override: null,
  is_unilateral: 0,
  unilateral_override: null,
  ...over,
});

describe('followers', () => {
  it('takes the sets below that matched, leaving a different last set alone', () => {
    const sets = [set(), set(), set(), set({ rest_after_s: 120 })];
    expect(followers(sets, 0, 'rest_after_s')).toEqual([1, 2]);
    expect(followers(sets, 2, 'rest_after_s')).toEqual([]);
  });

  it('takes blank sets, and skips warm-ups both ways', () => {
    const sets = [set({ type: 'warmup' }), set({ target_duration_s: 30 }), set({ type: 'warmup' }), set()];
    expect(followers(sets, 1, 'target_duration_s')).toEqual([3]);
    expect(followers(sets, 0, 'rest_after_s')).toEqual([]);
  });
});

describe('planFromSameKind', () => {
  const rows = { bench: flags({ is_compound: 1 }), curl: flags({}), plank: flags({ log_type: 'duration' }) };
  const earlier = [
    { exercise_id: 'bench', scheme_id: 'heavy', sets: [set({ type: 'warmup' }), set({ rep_min: 3 })] },
    { exercise_id: 'curl', scheme_id: null, sets: [set({ rep_min: 10 })] },
  ];

  it('copies the closest earlier movement of the same kind, without its warm-ups', () => {
    expect(planFromSameKind(flags({ is_compound: 1 }), earlier, rows)).toEqual({ scheme_id: 'heavy', sets: [set({ rep_min: 3 })] });
    expect(planFromSameKind(flags({}), earlier, rows)?.sets[0].rep_min).toBe(10);
  });

  it('has nothing to copy for the first of a kind', () => {
    expect(planFromSameKind(flags({ log_type: 'duration' }), earlier, rows)).toBeNull();
  });
});
