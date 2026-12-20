import { seedExerciseId } from '@/data/exercises';
import { movementRows } from '@/lib/movementRows';

const ex = (slug: string) => ({ id: seedExerciseId(slug) });

describe('movementRows', () => {
  const list = [ex('barbell-row'), ex('dumbbell-row'), ex('plank'), ex('seated-cable-row')];
  it('collapses ways of one movement into a single row at the first way', () => {
    const rows = movementRows(list, new Set(), true);
    expect(rows.map((r) => r.kind)).toEqual(['movement', 'exercise']);
    expect(rows[0]).toMatchObject({ kind: 'movement', name: 'Row' });
    expect((rows[0] as { ways: unknown[] }).ways).toHaveLength(3);
  });
  it('lists the ways under an opened movement', () => {
    const rows = movementRows(list, new Set(['Row']), true);
    expect(rows.map((r) => r.kind)).toEqual(['movement', 'exercise', 'exercise', 'exercise', 'exercise']);
    expect(rows[1]).toMatchObject({ way: 'Barbell' });
  });
  it('stays flat while searching', () => {
    expect(movementRows(list, new Set(), false)).toHaveLength(4);
  });
  it('keeps a lone way as a plain exercise', () => {
    expect(movementRows([ex('barbell-row')], new Set(), true).map((r) => r.kind)).toEqual(['exercise']);
  });
});
