/**
 * Typing a weight fills the sets below it, so it isn't typed once per set. A later set follows
 * only while it's untouched: a working set, not ticked, no reps yet, and either blank or holding
 * the same weight as the edited set did (which is what keeps it following keystroke by keystroke).
 * A different weight the user (or last session's pyramid) put there stays.
 */
import type { SetPatch, SetRow } from '@/db/workouts';
import { isEmptySet } from '@/lib/load';

export function carryWeight(sets: readonly SetRow[], setId: string, patch: SetPatch): { id: string; patch: SetPatch }[] {
  const i = sets.findIndex((s) => s.id === setId);
  const source = sets[i];
  if (!source || source.type !== 'working' || !('weight_kg' in patch)) return [];
  const same = (w: number) => source.weight_kg != null && Math.abs(w - source.weight_kg) < 0.001;
  const carried: SetPatch = { weight_kg: patch.weight_kg, weight_input: patch.weight_input, input_unit: patch.input_unit };
  return sets
    .slice(i + 1)
    .filter(
      (s) =>
        s.type === 'working' && !s.completed && isEmptySet(s) && s.right_weight_kg == null && (s.weight_kg == null || same(s.weight_kg)),
    )
    .map((s) => ({ id: s.id, patch: carried }));
}
