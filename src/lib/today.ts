/** What Today suggests training next (plan D4). Pure: src/db/today.ts feeds it. */

export interface RoutineLite {
  id: string;
  name: string;
  folder: string | null;
  position: number;
  created_at: string;
}

export interface DoneWorkoutLite {
  routine_id: string | null;
  started_at: string;
}

export type WorkoutSuggestion =
  | { kind: 'program'; folder: string; routines: RoutineLite[] }
  | { kind: 'rotation'; routines: RoutineLite[] }
  | { kind: 'none' };

const byOrder = (a: RoutineLite, b: RoutineLite) => a.position - b.position || a.created_at.localeCompare(b.created_at);

/**
 * If the most recent finished workout came from a routine in a folder (a program), the next
 * routine in that folder by position (wrapping round). Otherwise the two routines done longest
 * ago (never done first). `done` is any order.
 */
export function nextWorkoutSuggestion(
  routines: readonly RoutineLite[],
  done: readonly DoneWorkoutLite[],
): WorkoutSuggestion {
  if (routines.length === 0) return { kind: 'none' };
  const byId = new Map(routines.map((r) => [r.id, r]));
  const recent = [...done].sort((a, b) => b.started_at.localeCompare(a.started_at));

  const last = recent.find((w) => w.routine_id != null && byId.has(w.routine_id));
  const lastRoutine = last ? byId.get(last.routine_id!)! : null;
  if (lastRoutine?.folder) {
    const inFolder = routines.filter((r) => r.folder === lastRoutine.folder).sort(byOrder);
    const i = inFolder.findIndex((r) => r.id === lastRoutine.id);
    return { kind: 'program', folder: lastRoutine.folder, routines: [inFolder[(i + 1) % inFolder.length]] };
  }

  const lastDone = new Map<string, string>();
  for (const w of recent) {
    if (w.routine_id && !lastDone.has(w.routine_id)) lastDone.set(w.routine_id, w.started_at);
  }
  const ranked = [...routines].sort((a, b) => {
    const da = lastDone.get(a.id) ?? '';
    const db = lastDone.get(b.id) ?? '';
    return da.localeCompare(db) || (a.folder ?? '').localeCompare(b.folder ?? '') || byOrder(a, b);
  });
  return { kind: 'rotation', routines: ranked.slice(0, 2) };
}
