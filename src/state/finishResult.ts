/**
 * Hands the summary screen what it can't read back after Finish: the workout's shape before
 * unticked sets were dropped (the "update routine?" card compares what was set up, not what got
 * ticked). Keyed by workout id, cleared once the card is answered. Lost on an app restart,
 * which only hides the card.
 */
import type { DraftExercise } from '@/db/routines';

const shapes = new Map<string, DraftExercise[]>();

export const finishResult = {
  set(workoutId: string, shape: DraftExercise[]) {
    shapes.set(workoutId, shape);
  },
  peek(workoutId: string): DraftExercise[] | null {
    return shapes.get(workoutId) ?? null;
  },
  clear(workoutId: string) {
    shapes.delete(workoutId);
  },
};
