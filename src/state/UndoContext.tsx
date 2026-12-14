import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { Dialog } from '@/components/Dialog';
import { Snackbar } from '@/components/Snackbar';

export const UNDO_MS = 5000;

interface Pending {
  message: string;
  undo: () => Promise<void> | void;
}

interface UndoValue {
  /**
   * Shows `message` with an Undo button for 5 seconds. Only one at a time: a new one replaces the
   * old, which then stays done. `undo` must only touch the database, not screen state: the screen
   * that asked may be gone by the time it runs.
   */
  showUndo: (message: string, undo: () => Promise<void> | void) => void;
}

const UndoContext = createContext<UndoValue | null>(null);

export function UndoProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setPending(null);
  }, []);

  const showUndo = useCallback(
    (message: string, undo: () => Promise<void> | void) => {
      if (timer.current) clearTimeout(timer.current);
      setPending({ message, undo });
      timer.current = setTimeout(clear, UNDO_MS);
    },
    [clear],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onAction = () => {
    const p = pending;
    clear();
    if (p) {
      void Promise.resolve(p.undo()).catch((e: unknown) =>
        Dialog.alert("Couldn't undo", e instanceof Error ? e.message : String(e)),
      );
    }
  };

  const value = useMemo(() => ({ showUndo }), [showUndo]);
  return (
    <UndoContext.Provider value={value}>
      {children}
      {pending ? <Snackbar message={pending.message} onAction={onAction} /> : null}
    </UndoContext.Provider>
  );
}

export function useUndo(): UndoValue {
  const ctx = useContext(UndoContext);
  if (!ctx) throw new Error('useUndo must be used inside UndoProvider');
  return ctx;
}
