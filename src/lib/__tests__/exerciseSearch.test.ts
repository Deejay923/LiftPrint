import { SEED_EXERCISES, seedExerciseId } from '@/data/exercises';
import { rankExercises, type SearchExercise } from '../exerciseSearch';

/** The real seeds as bare rows, so aliases and movements come from the data. */
const ALL: SearchExercise[] = SEED_EXERCISES.map((s) => ({ id: seedExerciseId(s.slug), name: s.name, primary_muscle: s.primary }));
const bySlug = (slug: string) => ALL.find((e) => e.id === seedExerciseId(slug))!;
const finds = (query: string, slug: string) => rankExercises(ALL, query).includes(bySlug(slug));

describe('rankExercises: muscle words', () => {
  it('finds abs moves by "ab", "abs", "abdominal" and "core"', () => {
    for (const q of ['ab', 'abs', 'abdominal', 'core']) {
      for (const slug of ['plank', 'hanging-leg-raise', 'cable-crunch']) expect(finds(q, slug)).toBe(true);
    }
    expect(finds('core', 'russian-twist')).toBe(true);
    expect(finds('oblique', 'russian-twist')).toBe(true);
  });

  it('does not match "ab" through another muscle label', () => {
    // Matched on its own words, "ab" would pull in Hip Abduction; by muscle label it must not.
    const sideLift: SearchExercise = { id: 'x', name: 'Side Lying Leg Lift', primary_muscle: 'abductors' };
    expect(rankExercises([sideLift], 'ab')).toEqual([]);
    expect(rankExercises([sideLift], 'abductors')).toEqual([sideLift]);
    expect(finds('core', 'barbell-bench-press')).toBe(false);
  });

  it('still matches names, and combines name and muscle words', () => {
    expect(finds('db row', 'dumbbell-row')).toBe(true);
    expect(finds('cable abs', 'cable-crunch')).toBe(true);
    expect(finds('cable abs', 'seated-cable-row')).toBe(false);
  });
});

describe('rankExercises: aliases', () => {
  it('finds Back Extension by its alias words', () => {
    for (const q of ['45', 'hyperextension', 'roman chair', '45 degree', 'hyper']) expect(finds(q, 'back-extension')).toBe(true);
  });
  it('does not find it by an unrelated word', () => {
    expect(finds('hyperextensions of doom', 'back-extension')).toBe(false);
  });
  it('an empty query matches nothing', () => {
    expect(rankExercises(ALL, '  ')).toEqual([]);
  });
});
