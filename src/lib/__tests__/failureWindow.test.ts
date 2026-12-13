import { failureFeedback, isFirstFailure, progressionFor, type ProgressionSet } from '@/lib/progression';

const ex = { log_type: 'weight_reps' as const, load_type: 'total' as const };
const window = { min: 5, max: 10 };
const set = (reps: number, over: Partial<ProgressionSet> = {}): ProgressionSet => ({
  type: 'working',
  completed: 1,
  weight_kg: 100 * 0.45359237,
  weight_input: 100,
  input_unit: 'lb',
  right_weight_kg: null,
  right_weight_input: null,
  reps,
  reps_left: null,
  reps_right: null,
  target_rep_min: null,
  target_rep_max: null,
  target_to_failure: 1,
  ...over,
});

describe('failure window in progression', () => {
  it('to-failure sets above the window earn added weight', () => {
    expect(progressionFor(ex, [set(11)], null, 'lb', window)?.kind).toBe('add_weight');
  });

  it('below the window says drop the weight', () => {
    const p = progressionFor(ex, [set(3)], null, 'lb', window)!;
    expect(p.kind).toBe('drop_weight');
    expect(p.message).toBe('↓ 3 reps to failure is under the 5–10 window. Drop to about 95 lb.');
  });

  it('never says "drop to 0"; assisted at 0 assistance suggests adding some', () => {
    const light = set(3, { weight_kg: 5 * 0.45359237, weight_input: 5 });
    expect(progressionFor(ex, [light], null, 'lb', window)!.message).toMatch(/Use a lighter weight\.$/);
    const loaded = { log_type: 'weight_reps' as const, load_type: 'bodyweight_plus' as const };
    expect(progressionFor(loaded, [light], null, 'lb', window)!.message).toMatch(/Drop the added weight\.$/);
    const assisted = { log_type: 'weight_reps' as const, load_type: 'assisted' as const };
    const p = progressionFor(assisted, [set(3, { weight_kg: 0, weight_input: 0 })], null, 'lb', window)!;
    expect(p.kind).toBe('drop_weight');
    expect(p.message).toMatch(/Add 5 lb assistance\.$/);
  });

  it('only the first set of a to-failure run counts; rest-pause and drops never do', () => {
    const prev = [set(8), set(3), set(2, { type: 'rest_pause' }), set(1, { type: 'drop' })];
    expect(progressionFor(ex, prev, null, 'lb', window)?.kind).toBe('beat');
  });

  it('gives feedback right after a to-failure set', () => {
    expect(failureFeedback(set(12), window, true)?.kind).toBe('above');
    expect(failureFeedback(set(4), window, true)).toEqual({ kind: 'below', message: '4 reps: under the 5–10 window. Drop the weight next time.' });
    expect(failureFeedback(set(7), window, true)?.kind).toBe('in');
    // A later set in the run: fewer reps is expected, so only "too light" is said.
    expect(failureFeedback(set(4), window, false)).toBeNull();
    expect(failureFeedback(set(12), window, false)?.kind).toBe('above');
    expect(failureFeedback(set(12, { type: 'rest_pause' }), window, true)).toBeNull();
    expect(failureFeedback(set(12, { completed: 0 }), window, true)).toBeNull();
    expect(failureFeedback(set(12, { target_to_failure: 0 }), window, true)).toBeNull();
  });

  it('knows the first of a run', () => {
    const s = [set(8, { target_to_failure: 0 }), set(8), set(8, { type: 'warmup' }), set(8)];
    expect([0, 1, 3].map((i) => isFirstFailure(s, i))).toEqual([true, true, false]);
  });
});
