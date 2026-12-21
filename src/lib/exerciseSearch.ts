import { MUSCLE_LABEL, type Muscle } from '@/data/exercises';
import { matchesSearch } from '@/lib/search';

/** Extra words that mean a muscle, on top of its label ("core" finds both abs and obliques). */
const MUSCLE_ALIASES: Partial<Record<Muscle, string[]>> = {
  abs: ['ab', 'abs', 'abdominal', 'core'],
  obliques: ['oblique', 'core'],
};

/** What the search needs from an exercise row (ExerciseRow has it; tests pass bare objects). */
export interface SearchExercise {
  id: string;
  name: string;
  primary_muscle: Muscle;
}

/**
 * One row of the picker / library list. A movement row stands for several ways of one movement
 * ("Row · 23 ways"); its ways are never also listed as exercise rows.
 */
export type ExerciseListRow<E extends SearchExercise> =
  | { kind: 'exercise'; exercise: E }
  | {
      kind: 'movement';
      /** The movement's name, as in MOVEMENTS ("Row"). */
      name: string;
      /** The movement's ways in `all` that the query matched (every way in `all` with no query). */
      ways: E[];
      /** True when the query left out some of the movement's ways that are in `all`. */
      scoped: boolean;
      /** Axis values the query named that every way in `ways` has: the chooser opens with them set. */
      preset: Readonly<Record<string, string>>;
      /** The most recently done of `ways` (from lastDone), for the quick-add +; null if none done. */
      last: E | null;
    };

/**
 * Every exercise in `all` that the query matches, best first (see the spec in
 * __tests__/exerciseSearchSpec.test.ts for matching and ranking). An empty query matches nothing.
 * TODO pass 1: build it; the stub only exists so the spec typechecks.
 */
export function rankExercises<E extends SearchExercise>(all: readonly E[], query: string): E[] {
  void all;
  void query;
  return [];
}

/**
 * The list rows for the picker and library. `all` is already narrowed by the muscle-group chip.
 * No query: every exercise, a movement with 2+ ways in `all` as one full movement row, sorted by
 * the row's shown name. With a query: the matches in rankExercises order, grouped per movement
 * (one way left → that exercise alone; more → a movement row at its best way's place).
 * `lastDone` maps exercise id → when it was last done (any increasing number, e.g. ms).
 * TODO pass 1: build it; the stub only exists so the spec typechecks.
 */
export function exerciseListRows<E extends SearchExercise>(
  all: readonly E[],
  query: string,
  lastDone: ReadonlyMap<string, number> = new Map(),
): ExerciseListRow<E>[] {
  void all;
  void query;
  void lastDone;
  return [];
}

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
