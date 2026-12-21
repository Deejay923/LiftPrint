/**
 * The movement view every screen shares: built-in movements plus the custom exercises that joined
 * one (src/lib/movementView.ts). Loaded once at launch, reloaded by refresh() after a join or
 * leave on screen and by exerciseEvents after an import. Outside the provider (screen tests) it
 * is the built-in view, so nothing needs wrapping just to render.
 */
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { listJoinedCustoms } from '@/db/exercises';
import { logError } from '@/lib/errorLog';
import { movementView, SEED_VIEW, type JoinRow, type MovementView } from '@/lib/movementView';
import { exerciseEvents } from '@/state/events';

interface MovementsValue {
  view: MovementView;
  /** Reloads the joined customs; await it before relying on a join you just saved. */
  refresh: () => Promise<void>;
}

const MovementsContext = createContext<MovementsValue>({ view: SEED_VIEW, refresh: async () => {} });

export function MovementsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [rows, setRows] = useState<readonly JoinRow[]>([]);
  const latest = useRef(0);

  // Never rejects: on a failed load the built-in movements still work and joined customs show as
  // plain rows until the next one. Only the latest of overlapping loads is applied.
  const refresh = useCallback(() => {
    const n = ++latest.current;
    return listJoinedCustoms(db).then(
      (loaded) => {
        if (n === latest.current) setRows(loaded);
      },
      (e: unknown) => logError('movement view', e),
    );
  }, [db]);

  useEffect(() => {
    void refresh();
    return exerciseEvents.subscribe(() => void refresh());
  }, [refresh]);

  const value = useMemo(() => ({ view: movementView(rows), refresh }), [rows, refresh]);
  return <MovementsContext.Provider value={value}>{children}</MovementsContext.Provider>;
}

/** The movement view (built-in plus joined customs). */
export function useMovementView(): MovementView {
  return useContext(MovementsContext).view;
}

/** Reload the movement view after a join, a leave or a new joined custom. */
export function useRefreshMovements(): () => Promise<void> {
  return useContext(MovementsContext).refresh;
}
