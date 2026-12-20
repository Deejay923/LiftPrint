import { useEffect, useState } from 'react';

import { readHeartBuckets, type HeartBucket } from '@/health/healthConnect';

/**
 * Heart rate buckets for [start, end] (ms), read live from Health Connect: never stored. `null`
 * while loading or when access isn't granted; [] when the day has none.
 */
export function useHeartBuckets(start: number | null, end: number | null, minutes: number, enabled: boolean): HeartBucket[] | null {
  const [result, setResult] = useState<{ key: string; buckets: HeartBucket[] } | null>(null);
  const key = `${start}|${end}|${minutes}`;
  useEffect(() => {
    if (!enabled || start == null || end == null || end <= start) return;
    let cancelled = false;
    void readHeartBuckets(new Date(start), new Date(end), minutes).then((b) => {
      if (!cancelled) setResult({ key, buckets: b ?? [] });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, start, end, minutes, key]);
  return enabled && result?.key === key ? result.buckets : null;
}
