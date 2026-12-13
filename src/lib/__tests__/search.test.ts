import { matchesSearch } from '../search';

describe('exercise search', () => {
  it('matches every word in any order, ignoring case and brackets', () => {
    expect(matchesSearch('One-Arm Row (Dumbbell)', 'row dumbbell')).toBe(true);
    expect(matchesSearch('Bench Press (Barbell)', 'PRESS bench')).toBe(true);
    expect(matchesSearch('Bench Press (Barbell)', 'squat')).toBe(false);
  });
  it('understands db and bb', () => {
    expect(matchesSearch('One-Arm Row (Dumbbell)', 'db row')).toBe(true);
    expect(matchesSearch('Bent Over Row (Barbell)', 'bb row')).toBe(true);
  });
});
