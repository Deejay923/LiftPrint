import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';

import { importHealthWeights } from '@/db/bodyweight';
import { readWeightHistory, type HealthRecordType } from '@/health/healthConnect';

/**
 * How far back the full import asks. Health Connect answers only with what it may share: the 30 days
 * before access was first allowed, or everything once the history permission is granted.
 */
const FIRST_YEAR = 2010;
/** Later syncs only look this far back: old readings rarely change, and years of them are slow to re-read. */
const RECENT_DAYS = 30;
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
  /** Whether a full-history import has succeeded since the app started (or history was granted). */
  const fullDone = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    // Allowing full history is worth an import right away, not after the 10-minute gap.
    const justGranted = history && !hadHistory.current;
    hadHistory.current = history;
    if (justGranted) fullDone.current = false;
    if (!canRead || (!justGranted && Date.now() - last.current < MIN_GAP_MS)) return;
    last.current = Date.now();
    const full = !fullDone.current;
    void (async () => {
      const since = full ? new Date(FIRST_YEAR, 0, 1) : new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000);
      const records = await readWeightHistory(since);
      if (!records) return;
      const changed = await importHealthWeights(db, records);
      if (full) fullDone.current = true;
      if (changed > 0) done.current();
    })().catch(() => {
      last.current = 0;
    });
  }, [db, canRead, trigger, history]);
}
