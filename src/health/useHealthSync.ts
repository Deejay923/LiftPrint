import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';

import { type HealthRecordType } from '@/health/healthConnect';
import { syncHealthType } from '@/health/syncHealth';

const MIN_GAP_MS = 10 * 60 * 1000;

/**
 * Copies Health Connect data (weight, steps, active calories, sleep, resting heart rate, body fat,
 * VO2 max) into the app's own history. Read-only: nothing is written to Health Connect. Only granted
 * types are read. Each type gets a full-history import once per launch (and again right after past
 * data is allowed or the type is first allowed); after that only the last 7 days, at most every
 * 10 minutes. Runs when `trigger` changes (the Today screen's refresh stamp). `onDone` fires when
 * days were added or changed.
 */
export function useHealthSync(granted: readonly HealthRecordType[], trigger: unknown, onDone: () => void, history = false) {
  const db = useSQLiteContext();
  const last = useRef(0);
  const hadHistory = useRef(history);
  /** Types whose full import has succeeded since the app started (or since history was granted). */
  const fullDone = useRef(new Set<HealthRecordType>());
  /** Types seen granted so far: a new one is worth an import right away. */
  const seen = useRef(new Set<HealthRecordType>());
  const running = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const grantedKey = granted.join(',');
  useEffect(() => {
    const types = grantedKey ? (grantedKey.split(',') as HealthRecordType[]) : [];
    const justGranted = history && !hadHistory.current;
    hadHistory.current = history;
    if (justGranted) fullDone.current.clear();
    const newType = types.some((t) => !seen.current.has(t));
    for (const t of types) seen.current.add(t);
    if (types.length === 0 || running.current) return;
    if (!justGranted && !newType && Date.now() - last.current < MIN_GAP_MS) return;
    last.current = Date.now();
    running.current = true;
    void (async () => {
      let changed = 0;
      for (const type of types) {
        const full = !fullDone.current.has(type);
        const n = await syncHealthType(db, type, full);
        if (n === null) continue;
        if (full) fullDone.current.add(type);
        changed += n;
      }
      if (changed > 0) done.current();
    })()
      .catch(() => {
        last.current = 0;
      })
      .finally(() => {
        running.current = false;
      });
  }, [db, grantedKey, trigger, history]);
}
