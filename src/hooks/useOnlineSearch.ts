import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { SOURCES, failureOf, usdaEnabled, type FailureInfo, type OnlineFood, type OnlineSourceId } from '@/lib/foodSources';
import { mergeOnline } from '@/lib/foodSources/merge';

export interface SourceStatus {
  state: 'idle' | 'loading' | 'done' | 'error';
  failure?: FailureInfo;
}

/** One source's results, tagged with the query they answer. */
interface SourceResult {
  q: string;
  foods: OnlineFood[];
  status: SourceStatus;
}

const IDLE: SourceStatus = { state: 'idle' };
const DEBOUNCE_MS = 600;
const MIN_CHARS = 3;
const TTL_MS = 10 * 60_000;

/** The same query within 10 minutes reuses its results: no network call. */
const cache = new Map<string, { at: number; foods: OnlineFood[] }>();
const keyOf = (s: OnlineSourceId, q: string) => `${s}|${q.toLowerCase()}`;
const cached = (s: OnlineSourceId, q: string) => {
  const hit = cache.get(keyOf(s, q));
  return hit && Date.now() - hit.at < TTL_MS ? hit.foods : null;
};
export const clearOnlineCache = () => cache.clear();

/**
 * Online food search. USDA runs as you type (after a pause, 3+ characters); Open Food Facts only
 * when `searchOff()` is called, because it allows 10 searches a minute and bans over-users.
 * `have` holds "source:id" of foods already saved locally, so they aren't listed twice.
 */
export function useOnlineSearch(query: string, have: ReadonlySet<string>) {
  const q = query.trim();
  const [usda, setUsda] = useState<SourceResult>({ q: '', foods: [], status: IDLE });
  const [off, setOff] = useState<SourceResult>({ q: '', foods: [], status: IDLE });
  const usdaCtl = useRef<AbortController | null>(null);
  const offCtl = useRef<AbortController | null>(null);

  const run = useCallback(async (source: OnlineSourceId, text: string) => {
    const set = source === 'usda' ? setUsda : setOff;
    const ctl = source === 'usda' ? usdaCtl : offCtl;
    ctl.current?.abort();
    const hit = cached(source, text);
    if (hit) return set({ q: text, foods: hit, status: { state: 'done' } });
    const mine = new AbortController();
    ctl.current = mine;
    set({ q: text, foods: [], status: { state: 'loading' } });
    try {
      const foods = await SOURCES[source].search(text, mine.signal);
      if (mine.signal.aborted) return;
      cache.set(keyOf(source, text), { at: Date.now(), foods });
      set({ q: text, foods, status: { state: 'done' } });
    } catch (e) {
      if (mine.signal.aborted) return;
      set({ q: text, foods: [], status: { state: 'error', failure: failureOf(e) } });
    }
  }, []);

  useEffect(() => {
    if (!usdaEnabled() || q.length < MIN_CHARS) {
      usdaCtl.current?.abort();
      return;
    }
    const t = setTimeout(() => void run('usda', q), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [q, run]);

  // Open Food Facts results belong to the query they were asked for (offNow below ignores stale ones);
  // a new query cancels one still in flight.
  useEffect(() => () => offCtl.current?.abort(), [q]);

  useEffect(
    () => () => {
      usdaCtl.current?.abort();
      offCtl.current?.abort();
    },
    [],
  );

  const searchOff = useCallback(() => {
    if (q.length > 0) void run('off', q);
  }, [q, run]);
  const retryUsda = useCallback(() => {
    if (q.length >= MIN_CHARS) void run('usda', q);
  }, [q, run]);

  // Until a source answers this query, show it as loading (USDA, about to run) or idle (OFF, waits for a tap).
  const usdaNow: SourceResult = usda.q === q ? usda : { q, foods: [], status: q.length >= MIN_CHARS && usdaEnabled() ? { state: 'loading' } : IDLE };
  const offNow: SourceResult = off.q === q ? off : { q, foods: [], status: IDLE };
  const foods = useMemo(() => mergeOnline([usdaNow.foods, offNow.foods], q, have), [usdaNow.foods, offNow.foods, q, have]);

  return { foods, usda: usdaNow.status, off: offNow.status, searchOff, retryUsda };
}
