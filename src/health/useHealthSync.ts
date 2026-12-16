import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef } from 'react';

import { type HealthRecordType } from '@/health/healthConnect';
import { syncHealthType } from '@/health/syncHealth';
import { logError } from '@/lib/errorLog';

const MIN_GAP_MS = 10 * 60 * 1000;

/**
 * Copies Health Connect data (weight, steps, active calories, sleep, resting heart rate, body fat,
 * VO2 max) into the app's own history. Read-only: nothing is written to Health Connect. Only granted
 * types are read. Each type gets a full-history import once per launch (and again right after past
 * data is allowed or the type is first allowed); after that only the last 7 days, at most every
 * 10 minutes. Runs when `trigger` changes (the Health Connect refresh stamp). `onDone` fires when
 * days were added or changed. The returned `syncNow` (pull-to-refresh) skips the 10-minute wait and
 * resolves when the sync is over.
 *
 * A grant that arrives while a sync is running isn't dropped: the sync goes round once more when it
 * ends. A full import that started before past data was allowed doesn't count as done (it could only
 * see the last 30 days).
 */
export function useHealthSync(granted: readonly HealthRecordType[], trigger: unknown, onDone: () => void, history = false) {
  const db = useSQLiteContext();
  const last = useRef(0);
  const hadHistory = useRef(history);
  /** Types whose full import has succeeded since the app started (or since history was granted). */
  const fullDone = useRef(new Set<HealthRecordType>());
  /** Bumped when past data is allowed, so a full import already under way isn't marked done. */
  const generation = useRef(0);
  /** Types seen granted so far: a new one is worth an import right away. */
  const seen = useRef(new Set<HealthRecordType>());
  /** The granted types the running sync should read (it re-reads this on each round). */
  const types = useRef<HealthRecordType[]>([]);
  /** The sync under way, if any. */
  const running = useRef<Promise<void> | null>(null);
  /** Something urgent (a new grant, a pull-to-refresh) arrived while a sync was running. */
  const again = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const run = useCallback(() => {
    running.current = (async () => {
      let changed = 0;
      do {
        again.current = false;
        last.current = Date.now();
        for (const type of types.current) {
          const gen = generation.current;
          const full = !fullDone.current.has(type);
          const n = await syncHealthType(db, type, full);
          if (n === null) continue;
          if (full && gen === generation.current) fullDone.current.add(type);
          changed += n;
        }
      } while (again.current);
      if (changed > 0) done.current();
    })()
      .catch((e: unknown) => {
        logError('health sync', e);
        last.current = 0;
      })
      .finally(() => {
        running.current = null;
        again.current = false;
      });
    return running.current;
  }, [db]);
  const syncNow = useCallback((): Promise<void> => {
    if (running.current) {
      again.current = true;
      return running.current;
    }
    return types.current.length === 0 ? Promise.resolve() : run();
  }, [run]);
  const grantedKey = granted.join(',');
  useEffect(() => {
    const list = grantedKey ? (grantedKey.split(',') as HealthRecordType[]) : [];
    types.current = list;
    const justGranted = history && !hadHistory.current;
    hadHistory.current = history;
    if (justGranted) {
      fullDone.current.clear();
      generation.current++;
    }
    const newType = list.some((t) => !seen.current.has(t));
    for (const t of list) seen.current.add(t);
    const urgent = justGranted || newType;
    if (list.length === 0) return;
    if (running.current) {
      if (urgent) again.current = true;
      return;
    }
    if (!urgent && Date.now() - last.current < MIN_GAP_MS) return;
    void run();
  }, [run, grantedKey, trigger, history]);
  return syncNow;
}
