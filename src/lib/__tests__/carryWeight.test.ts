import type { SetRow } from '@/db/workouts';

import { carryWeight } from '../carryWeight';

const set = (id: string, over: Partial<SetRow> = {}) =>
  ({
    id, type: 'working', completed: 0, weight_kg: null, weight_input: null, input_unit: null, right_weight_kg: null,
    reps: null, reps_left: null, reps_right: null, duration_s: null, distance_m: null, ...over,
  }) as SetRow;

const typed = { weight_kg: 60, weight_input: 60, input_unit: 'kg' as const };
const ids = (sets: SetRow[], id = 'a') => carryWeight(sets, id, typed).map((c) => c.id);

describe('carryWeight', () => {
  it('fills the blank working sets below', () => {
    expect(carryWeight([set('a'), set('b'), set('c')], 'a', typed)).toEqual([
      { id: 'b', patch: typed },
      { id: 'c', patch: typed },
    ]);
  });

  it('follows sets holding the same weight, and leaves a different one', () => {
    expect(ids([set('a', { weight_kg: 50 }), set('b', { weight_kg: 50 }), set('c', { weight_kg: 70 })])).toEqual(['b']);
  });

  it('leaves done, filled, warm-up and earlier sets alone', () => {
    const sets = [set('z'), set('a'), set('b', { completed: 1 }), set('c', { reps: 5 }), set('d', { type: 'warmup' }), set('e')];
    expect(ids(sets)).toEqual(['e']);
  });

  it('does nothing for other fields or from a warm-up', () => {
    expect(carryWeight([set('a'), set('b')], 'a', { reps: 5 })).toEqual([]);
    expect(ids([set('a', { type: 'warmup' }), set('b')])).toEqual([]);
  });

  it('also fills rest-pause sets below, and carries from one', () => {
    expect(ids([set('a'), set('b', { type: 'rest_pause' })])).toEqual(['b']);
    expect(ids([set('a', { type: 'rest_pause' }), set('b', { type: 'rest_pause' })])).toEqual(['b']);
  });

  it('stops at a drop set and never fills or starts from one', () => {
    expect(ids([set('a'), set('b'), set('d', { type: 'drop' }), set('c')])).toEqual(['b']);
    expect(ids([set('a', { type: 'drop' }), set('b')])).toEqual([]);
  });
});
