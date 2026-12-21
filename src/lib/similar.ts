/**
 * Exercises to suggest when swapping one out (machine taken, sore joint): same primary muscle,
 * ranked by how closely they match the original's role and the other muscles they work.
 */
import { isCompound, type ExerciseFlags } from '@/lib/exercise';
import { SEED_VIEW, type MovementView } from '@/lib/movementView';

export interface SimilarCandidate extends Pick<ExerciseFlags, 'is_compound' | 'compound_override' | 'log_type'> {
  id: string;
  name: string;
  primary_muscle: string;
  secondary_muscles: string;
  equipment: string;
}

function secondaries(e: SimilarCandidate): Set<string> {
  try {
    const v = JSON.parse(e.secondary_muscles);
    return new Set(Array.isArray(v) ? v : []);
  } catch {
    return new Set();
  }
}

/** `view` gives the same-movement ways (built-ins only by default; screens pass the one with joined customs). */
export function similarExercises<E extends SimilarCandidate>(target: SimilarCandidate, all: readonly E[], limit = 6, view: MovementView = SEED_VIEW): E[] {
  const tSec = secondaries(target);
  const variants = new Set(view.variantIds(target.id));
  const tCompound = isCompound(target);
  return all
    .filter((e) => e.id !== target.id && (e.primary_muscle === target.primary_muscle || variants.has(e.id)))
    .map((e) => {
      // The same movement on other equipment always comes first.
      let score = variants.has(e.id) ? 100 : 0;
      if (isCompound(e) === tCompound) score += 3;
      if (e.log_type === target.log_type) score += 2;
      for (const m of secondaries(e)) if (tSec.has(m)) score += 1;
      // A different tool for the same job is usually what's wanted when a machine is taken.
      if (e.equipment !== target.equipment) score += 0.5;
      return { e, score };
    })
    .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name))
    .slice(0, limit)
    .map((x) => x.e);
}
