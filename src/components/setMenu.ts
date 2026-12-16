/**
 * The set-number menu's type choices and "Went to failure" toggle, shared by the active workout
 * and the past-workout editor (each adds its own entries after these).
 */
import type { SheetOption } from '@/components/Sheet';
import { SET_TYPE_HELP, SET_TYPE_LABEL, SET_TYPES } from '@/db/types';
import type { SetPatch, SetRow } from '@/db/workouts';
import { hasReps, type ExerciseFlags } from '@/lib/exercise';

export function setTypeOptions(
  set: Pick<SetRow, 'type' | 'hit_failure'>,
  exercise: ExerciseFlags | undefined,
  patch: (p: SetPatch) => void,
): SheetOption[] {
  const opts: SheetOption[] = SET_TYPES.map((t) => ({
    label: SET_TYPE_LABEL[t],
    detail: SET_TYPE_HELP[t],
    selected: set.type === t,
    // A warm-up never counts as taken to failure.
    onPress: () => patch({ type: t, ...(t === 'warmup' ? { hit_failure: 0 } : {}) }),
  }));
  if (set.type !== 'warmup' && exercise && hasReps(exercise)) {
    const failed = set.hit_failure === 1;
    opts.push({ label: 'Went to failure', selected: failed, onPress: () => patch({ hit_failure: failed ? 0 : 1 }) });
  }
  return opts;
}
