import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  connectHealth,
  getHealthStatus,
  readHealthDay,
  type HealthDay,
  type HealthRecordType,
  type HealthStatus,
} from '@/health/healthConnect';

/**
 * Health Connect status and today's data. Read on mount and whenever the app returns to the
 * foreground; `refresh` is for screen focus and pull-to-refresh. Used once, by HealthProvider.
 */
export function useHealth() {
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [day, setDay] = useState<HealthDay | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);

  const refresh = useCallback(() => {
    // Focus + foreground can fire together; share one read instead of racing two.
    inFlight.current ??= (async () => {
      try {
        const s = await getHealthStatus();
        setStatus(s);
        if (s.kind === 'available' && s.granted.length > 0) {
          setDay(await readHealthDay(s.granted));
          setUpdatedAt(new Date());
        } else {
          setDay(null);
        }
      } finally {
        inFlight.current = null;
      }
    })();
    return inFlight.current;
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const connect = useCallback(async () => {
    setStatus(await connectHealth());
    await refresh();
  }, [refresh]);

  // One object per change, so HealthProvider's consumers only re-render when something did change.
  return useMemo(() => {
    const granted: readonly HealthRecordType[] = status?.kind === 'available' ? status.granted : [];
    const history = status?.kind === 'available' ? status.history : false;
    return { status, day, updatedAt, granted, history, connected: granted.length > 0, refresh, connect };
  }, [status, day, updatedAt, refresh, connect]);
}
