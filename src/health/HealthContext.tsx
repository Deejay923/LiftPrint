import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, type ReactNode } from 'react';

import { useHealth } from '@/health/useHealth';
import { useHealthSync } from '@/health/useHealthSync';
import { weightEvents } from '@/state/events';

type HealthState = ReturnType<typeof useHealth> & {
  /** Pull-to-refresh: re-reads today and copies recent days into the app now, without the 10-minute wait. */
  syncNow: () => Promise<void>;
};

const HealthContext = createContext<HealthState | null>(null);

/**
 * The app's one Health Connect state and sync, so data arrives whichever tab the app is open on.
 * Today, Health and Progress hear about new days through weightEvents.
 */
export function HealthProvider({ children }: { children: ReactNode }) {
  const health = useHealth();
  const { refresh } = health;
  const sync = useHealthSync(health.granted, health.updatedAt, () => weightEvents.emit(), health.history);
  const syncNow = useCallback(async () => {
    await refresh();
    await sync();
  }, [refresh, sync]);
  return <HealthContext.Provider value={{ ...health, syncNow }}>{children}</HealthContext.Provider>;
}

/** The shared Health state, re-read whenever the calling screen gains focus. */
export function useHealthOnFocus(): HealthState {
  const health = useContext(HealthContext);
  if (!health) throw new Error('useHealthOnFocus needs a HealthProvider');
  const { refresh } = health;
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  return health;
}
