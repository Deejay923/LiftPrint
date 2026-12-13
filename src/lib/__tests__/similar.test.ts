import { seedExerciseId } from '@/data/exercises';
import { similarExercises, type SimilarCandidate } from '@/lib/similar';

const ex = (slug: string, primary: string, equipment: string, compound = 0, secondary: string[] = []): SimilarCandidate => ({
  id: seedExerciseId(slug),
  name: slug,
  primary_muscle: primary,
  secondary_muscles: JSON.stringify(secondary),
  equipment,
  is_compound: compound,
  compound_override: null,
  log_type: 'weight_reps',
});

describe('similarExercises', () => {
  const bench = ex('barbell-bench-press', 'chest', 'barbell', 1, ['triceps']);
  const all = [
    bench,
    ex('pec-deck', 'chest', 'machine'),
    ex('dumbbell-bench-press', 'chest', 'dumbbell', 1, ['triceps']),
    ex('dips', 'chest', 'bodyweight', 1, ['triceps']),
    ex('barbell-curl', 'biceps', 'barbell'),
  ];

  it('puts the same movement on other equipment first, then the closest matches, and never itself', () => {
    const out = similarExercises(bench, all);
    expect(out[0].name).toBe('dumbbell-bench-press');
    expect(out.map((e) => e.name)).toEqual(['dumbbell-bench-press', 'dips', 'pec-deck']);
  });
});
