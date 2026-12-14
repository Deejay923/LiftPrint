import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';

import { importHealthWeights } from '@/db/bodyweight';
import { readWeightHistory, type HealthRecordType } from '@/health/healthConnect';

/**
 * How far back we ask. Health Connect answers only with what it may share: the last 30 days, or
 * everything once the history permission is granted. Later imports only change days whose reading changed.
 */
const FIRST_YEAR = 2010;
const MIN_GAP_MS = 10 * 60 * 1000;

/**
 * Copies Health Connect weigh-ins into the app's own history (read-only: nothing is written to
 * Health Connect). Runs when Weight is granted and `trigger` changes (the Today screen's refresh
 * stamp), at most every 10 minutes. `onDone` fires when days were added or changed.
 */
export function useWeightSync(granted: readonly HealthRecordType[], trigger: unknown, onDone: () => void, history = false) {
  const db = useSQLiteContext();
  const last = useRef(0);
  const canRead = granted.includes('Weight');
  const hadHistory = useRef(history);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    // Allowing full history is worth an import right away, not after the 10-minute gap.
    const justGranted = history && !hadHistory.current;
    hadHistory.current = history;
    if (!canRead || (!justGranted && Date.now() - last.current < MIN_GAP_MS)) return;
    last.current = Date.now();
    void (async () => {
      const since = new Date(FIRST_YEAR, 0, 1);
      const records = await readWeightHistory(since);
      if (!records) return;
      if ((await importHealthWeights(db, records)) > 0) done.current();
    })().catch(() => {
      last.current = 0;
    });
  }, [db, canRead, trigger, history]);
}
