/**
 * The exercise lists (picker, library) show a movement once ("Row · 7 ways") and the ways under
 * it when it is opened, instead of listing every near-duplicate flat. A search lists every match
 * flat, so typing a way's name still finds it directly.
 */
import { MOVEMENTS, seedExerciseId } from '@/data/exercises';

export type ListRow<E extends { id: string }> =
  | { kind: 'exercise'; exercise: E; /** Set on a way listed under its opened movement. */ way?: string }
  | { kind: 'movement'; name: string; ways: { label: string; exercise: E }[]; open: boolean };

const MOVEMENT_OF = new Map<string, { name: string; label: string }>();
for (const m of MOVEMENTS) for (const o of m.options) MOVEMENT_OF.set(seedExerciseId(o.slug), { name: m.name, label: o.label });

/**
 * `shown` is the already filtered, name-sorted list. With `group` off (a search is active) it
 * comes back flat. A movement with a single way in the list stays a plain exercise.
 */
export function movementRows<E extends { id: string }>(shown: readonly E[], opened: ReadonlySet<string>, group: boolean): ListRow<E>[] {
  if (!group) return shown.map((exercise) => ({ kind: 'exercise', exercise }));
  const byMovement = new Map<string, { label: string; exercise: E }[]>();
  for (const e of shown) {
    const m = MOVEMENT_OF.get(e.id);
    if (m) byMovement.set(m.name, [...(byMovement.get(m.name) ?? []), { label: m.label, exercise: e }]);
  }
  const rows: ListRow<E>[] = [];
  const done = new Set<string>();
  for (const e of shown) {
    const m = MOVEMENT_OF.get(e.id);
    const ways = m ? byMovement.get(m.name)! : null;
    if (!m || !ways || ways.length < 2) {
      rows.push({ kind: 'exercise', exercise: e });
      continue;
    }
    if (done.has(m.name)) continue;
    done.add(m.name);
    const open = opened.has(m.name);
    rows.push({ kind: 'movement', name: m.name, ways, open });
    if (open) for (const w of ways) rows.push({ kind: 'exercise', exercise: w.exercise, way: w.label });
  }
  return rows;
}
