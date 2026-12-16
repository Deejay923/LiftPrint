/**
 * How the routine builder saves retyping: a new exercise starts like the closest earlier one of the
 * same kind, and a change to one planned set carries down to the sets below that still matched it.
 */
import type { ExerciseFlags } from '@/lib/exercise';
import { hasReps, isCompound } from '@/lib/exercise';
import type { SchemeSet } from '@/lib/schemes';

/** The fields that carry down. Failure doesn't: on or off, every unmarked set would "match". */
export type FlowField = 'rep_min' | 'rep_max' | 'rest_after_s' | 'target_duration_s';

/**
 * The sets that follow a change to `field` of set j: those below that had the same value, or none.
 * Warm-ups neither pass a change on nor take one.
 */
export function followers(sets: readonly SchemeSet[], j: number, field: FlowField): number[] {
  if (!sets[j] || sets[j].type === 'warmup') return [];
  const old = sets[j][field] ?? null;
  return sets.flatMap((s, k) => (k > j && s.type !== 'warmup' && (s[field] == null || s[field] === old) ? [k] : []));
}

type Kind = 'timed' | 'compound' | 'isolation';

const movementKind = (ex: ExerciseFlags): Kind => (!hasReps(ex) ? 'timed' : isCompound(ex) ? 'compound' : 'isolation');

/**
 * The plan to copy for a new exercise: the working sets and scheme label of the closest earlier
 * exercise of the same kind. Warm-ups stay behind (they depend on the lift). Null when there is none.
 */
export function planFromSameKind<S extends SchemeSet>(
  added: ExerciseFlags,
  earlier: readonly { exercise_id: string; scheme_id?: string | null; sets: readonly S[] }[],
  rows: Readonly<Record<string, ExerciseFlags | undefined>>,
): { scheme_id: string | null; sets: S[] } | null {
  const kind = movementKind(added);
  for (let i = earlier.length - 1; i >= 0; i--) {
    const row = rows[earlier[i].exercise_id];
    if (!row || movementKind(row) !== kind) continue;
    const sets = earlier[i].sets.filter((s) => s.type !== 'warmup').map((s) => ({ ...s }));
    if (sets.length > 0) return { scheme_id: earlier[i].scheme_id ?? null, sets };
  }
  return null;
}
