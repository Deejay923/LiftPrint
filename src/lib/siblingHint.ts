import { SEED_VIEW, type MovementView } from '@/lib/movementView';
import { chipLabel, GRIP_AXES, siblingGrips, valueOn } from '@/lib/wayChooser';

/** Exercise ids of the same movement on another grip/handle, everything else equal (none outside a movement). */
export function siblingGripIds(exerciseId: string, view: MovementView = SEED_VIEW): string[] {
  const mine = view.wayOf(exerciseId);
  return mine ? siblingGrips(mine.movement, mine.movement.options, mine.way).map((w) => w.id) : [];
}

/** "wide grip", "rope", "standard handle": how a sibling way reads on the grip/handle axis. */
export function gripPhrase(siblingId: string, view: MovementView = SEED_VIEW): string {
  const found = view.wayOf(siblingId);
  const axis = found?.movement.axes.find((a) => GRIP_AXES.includes(a.id));
  if (!found || !axis) return 'another grip';
  const label = chipLabel(axis, valueOn(found.way, axis)).toLowerCase();
  return axis.id === 'grip' || label === 'standard' ? `${label} ${axis.id}` : label;
}
