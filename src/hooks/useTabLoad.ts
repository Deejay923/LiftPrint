import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Loads a tab's data for a tab that mounts at launch (lazy: false): once on mount, again whenever
 * `load` changes (a new day or range), and again each time the tab comes back into focus, to pick up
 * changes no event reports. A focus that lands in the same commit as a mount or `load` change is
 * skipped, so one change never loads twice.
 */
export function useTabLoad(load: () => Promise<unknown>): void {
  const latest = useRef(load);
  const justLoaded = useRef(false);

  // Declared before the focus effect: React runs effects in order, so both refs are set when it runs.
  useEffect(() => {
    latest.current = load;
    justLoaded.current = true;
    // Cleared after this commit's effects, so only a focus in the same commit is skipped.
    queueMicrotask(() => {
      justLoaded.current = false;
    });
    // From a promise callback: the hooks lint reads a direct call as a sync setState.
    void Promise.resolve().then(load);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (justLoaded.current) return;
      void latest.current();
    }, []),
  );
}
