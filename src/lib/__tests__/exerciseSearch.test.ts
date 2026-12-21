import { matchesExercise } from '../exerciseSearch';

describe('matchesExercise', () => {
  it('finds abs moves by "ab", "abs", "abdominal" and "core"', () => {
    for (const q of ['ab', 'abs', 'abdominal', 'core']) {
      expect(matchesExercise('Plank', 'abs', q)).toBe(true);
      expect(matchesExercise('Hanging Leg Raise', 'abs', q)).toBe(true);
      expect(matchesExercise('Crunch (Machine)', 'abs', q)).toBe(true);
    }
    expect(matchesExercise('Russian Twist', 'obliques', 'core')).toBe(true);
    expect(matchesExercise('Russian Twist', 'obliques', 'oblique')).toBe(true);
  });

  it('does not match "ab" through another muscle label', () => {
    expect(matchesExercise('Side Lying Leg Lift', 'abductors', 'ab')).toBe(false);
    expect(matchesExercise('Bench Press', 'chest', 'core')).toBe(false);
  });

  it('still matches names, and combines name and muscle words', () => {
    expect(matchesExercise('Row (Dumbbell)', 'lats', 'db row')).toBe(true);
    expect(matchesExercise('Cable Crunch', 'abs', 'cable abs')).toBe(true);
    expect(matchesExercise('Cable Row', 'upper_back', 'cable abs')).toBe(false);
  });
});

describe('matchesExercise with aliases', () => {
  const aliases = ['45', '45 degree', 'hyperextension', 'roman chair'];
  it('finds a seed by its alias words', () => {
    for (const q of ['45', 'hyperextension', 'roman chair', '45 degree', 'hyper']) {
      expect(matchesExercise('Back Extension', 'lower_back', q, aliases)).toBe(true);
    }
  });
  it('does not match them without the aliases', () => {
    expect(matchesExercise('Back Extension', 'lower_back', '45')).toBe(false);
    expect(matchesExercise('Back Extension', 'lower_back', 'hyperextension')).toBe(false);
  });
});
