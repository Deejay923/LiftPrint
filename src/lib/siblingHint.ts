import { GRIP_AXES, wayOf } from '@/data/exercises';

/** "wide grip", "rope": how a sibling way differs from this one on the grip/handle axis. */
export function gripPhrase(siblingId: string): string {
  const found = wayOf(siblingId);
  if (!found) return 'another grip';
  const axis = found.movement.axes.find((a) => GRIP_AXES.includes(a.id));
  if (!axis) return 'another grip';
  const value = (found.way.values[axis.id] ?? axis.base ?? 'standard').toLowerCase();
  return axis.id === 'grip' ? `${value} grip` : value;
}
