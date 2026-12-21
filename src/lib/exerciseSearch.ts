import { MUSCLE_LABEL, type Muscle } from '@/data/exercises';
import { matchesSearch } from '@/lib/search';

/** Extra words that mean a muscle, on top of its label ("core" finds both abs and obliques). */
const MUSCLE_ALIASES: Partial<Record<Muscle, string[]>> = {
  abs: ['ab', 'abs', 'abdominal', 'core'],
  obliques: ['oblique', 'core'],
};

/**
 * Exercise search: each word matches the name (as in matchesSearch, which stays name-only for
 * foods too) or the primary muscle. The muscle side is whole words only, so "ab" means abs and
 * doesn't also pull in every Abductors move through its label. A seed's aliases count as part of its
 * name ("hyperextension" finds Back Extension).
 */
export function matchesExercise(name: string, muscle: Muscle, query: string, aliases: readonly string[] = []): boolean {
  const named = aliases.length ? `${name} ${aliases.join(' ')}` : name;
  const words = [...MUSCLE_LABEL[muscle].toLowerCase().split(/\s+/), ...(MUSCLE_ALIASES[muscle] ?? [])];
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => words.includes(w) || matchesSearch(named, w));
}
