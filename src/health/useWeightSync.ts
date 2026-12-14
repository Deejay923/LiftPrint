import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';

import { importHealthWeights } from '@/db/bodyweight';
import { readWeightHistory, type HealthRecordType } from '@/health/healthConnect';

/** How far back the first import goes (and every later one: it only changes days whose reading changed). */
const HISTORY_DAYS = 365;
const MIN_GAP_MS = 10 * 60 * 1000;

/**
 * Copies Health Connect weigh-ins into the app's own history (read-only: nothing is written to
 * Health Connect). Runs when Weight is granted and `trigger` changes (the Today screen's refresh
 * stamp), at most every 10 minutes. `onDone` fires when days were added or changed.
 */
export function useWeightSync(granted: readonly HealthRecordType[], trigger: unknown, onDone: () => void) {
  const db = useSQLiteContext();
  const last = useRef(0);
  const canRead = granted.includes('Weight');
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (!canRead || Date.now() - last.current < MIN_GAP_MS) return;
    last.current = Date.now();
    void (async () => {
      const since = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000);
      const records = await readWeightHistory(since);
      if (!records) return;
      if ((await importHealthWeights(db, records)) > 0) done.current();
    })().catch(() => {
      last.current = 0;
    });
  }, [db, canRead, trigger]);
}
