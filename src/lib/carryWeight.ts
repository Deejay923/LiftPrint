/**
 * Typing a weight fills the sets below it, so it isn't typed once per set. A later set follows
 * only while it's untouched: a working or rest-pause set, not ticked, no reps yet, and either blank or holding
 * the same weight as the edited set did (which is what keeps it following keystroke by keystroke).
 * Warm-ups never take part, and a drop set ends the chain: it has its own lighter weight, so
 * nothing after it follows.
 * A different weight the user (or last session's pyramid) put there stays.
 */
import type { SetPatch, SetRow } from '@/db/workouts';
import { isEmptySet } from '@/lib/load';

export function carryWeight(sets: readonly SetRow[], setId: string, patch: SetPatch): { id: string; patch: SetPatch }[] {
  const i = sets.findIndex((s) => s.id === setId);
  const source = sets[i];
  if (!source || (source.type !== 'working' && source.type !== 'rest_pause') || !('weight_kg' in patch)) return [];
  const same = (w: number) => source.weight_kg != null && Math.abs(w - source.weight_kg) < 0.001;
  const carried: SetPatch = { weight_kg: patch.weight_kg, weight_input: patch.weight_input, input_unit: patch.input_unit };
  const after = sets.slice(i + 1);
  const drop = after.findIndex((s) => s.type === 'drop');
  return (drop < 0 ? after : after.slice(0, drop))
    .filter(
      (s) =>
        (s.type === 'working' || s.type === 'rest_pause') && !s.completed && isEmptySet(s) && s.right_weight_kg == null && (s.weight_kg == null || same(s.weight_kg)),
    )
    .map((s) => ({ id: s.id, patch: carried }));
}
