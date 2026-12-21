import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { loadHealthHub, type HealthHubData } from '@/db/healthHub';
import { toLocalDate } from '@/lib/dates';
import type { LiveDay } from '@/lib/healthCards';
import { weightEvents } from '@/state/events';
import type { HealthDay } from '@/health/healthConnect';

/**
 * One day's stored health data, re-read on focus and when a sync or a weigh-in changes it. `data` is
 * null until the chosen day has loaded. `live` is Health Connect's own count, for today only.
 */
export function useHealthHub(date: string, day: HealthDay | null, updatedAt: Date | null) {
  const db = useSQLiteContext();
  const [loaded, setLoaded] = useState<HealthHubData | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const id = ++latest.current;
    const data = await loadHealthHub(db, date);
    if (id === latest.current) setLoaded(data);
  }, [db, date]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  // Also on mount: the Health tab mounts at launch (lazy: false), so the day is ready before the first tap.
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => weightEvents.subscribe(() => void load()), [load]);

  const isToday = date === toLocalDate() && updatedAt != null && toLocalDate(updatedAt) === date;
  const live: LiveDay | null = isToday ? day : null;
  return { data: loaded?.date === date ? loaded : null, stale: loaded, live, reload: load };
}
