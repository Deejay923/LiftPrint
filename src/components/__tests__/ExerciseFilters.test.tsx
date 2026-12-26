import { movementRowTitle } from '../ExerciseFilters';

describe('movementRowTitle', () => {
  const ways = (n: number) => Array.from({ length: n }, () => ({}) as never);

  it('formats an unscoped movement row with total ways', () => {
    expect(movementRowTitle({ name: 'Row', scoped: false, preset: {}, ways: ways(23), total: 23 })).toBe('Row · 23 ways');
  });

  it('formats a scoped movement row with a preset using the preset labels', () => {
    expect(movementRowTitle({ name: 'Row', scoped: true, preset: { equipment: 'Cable' }, ways: ways(3), total: 23 })).toBe('Row · Cable · 3 ways');
  });

  it('formats a scoped movement row without a preset as "X of Y ways"', () => {
    expect(movementRowTitle({ name: 'Row', scoped: true, preset: {}, ways: ways(10), total: 23 })).toBe('Row · 10 of 23 ways');
  });
});
