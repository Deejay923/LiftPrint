import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { SOURCES, failureOf, onlineKey, usdaEnabled, type FailureInfo, type LiveSourceId, type OnlineFood } from '@/lib/foodSources';
import { BUNDLE_MIN_CHARS, openBundle, searchBundled, type BundledFood } from '@/lib/foodSources/bundled';
import { mergeOnline } from '@/lib/foodSources/merge';
import { RESTAURANT_MIN_CHARS, searchRestaurants, type ChainInfo, type RestaurantFood } from '@/lib/foodSources/restaurants';
import { setGenericOffline } from '@/lib/foodSources/usda';
import { logError } from '@/lib/errorLog';

// Live USDA search skips generic foods when the bundle is there to answer them (or asks for them all if it can't open).
setGenericOffline(async () => (await openBundle()) != null);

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
const keyOf = (s: LiveSourceId, q: string) => `${s}|${q.toLowerCase()}`;
const cached = (s: LiveSourceId, q: string) => {
  const hit = cache.get(keyOf(s, q));
  return hit && Date.now() - hit.at < TTL_MS ? hit.foods : null;
};
export const clearOnlineCache = () => cache.clear();

/**
 * Food search beyond your own foods:
 * - `generic`: USDA generic foods from the bundled offline database, as you type (2+ characters, no
 *   pause, no network);
 * - `restaurants`: chain menu items from the same bundle, as you type too; `restaurantChain` is the chain
 *   the query names, if any ("mcd big mac");
 * - `foods`: online. USDA branded as you type (after a pause, 3+ characters); Open Food Facts only
 *   when `searchOff()` is called, because it allows 10 searches a minute and bans over-users.
 * `have` holds "source:id" of foods already saved locally, so they aren't listed twice.
 */
export function useOnlineSearch(query: string, have: ReadonlySet<string>) {
  const q = query.trim();
  const [usda, setUsda] = useState<SourceResult>({ q: '', foods: [], status: IDLE });
  const [off, setOff] = useState<SourceResult>({ q: '', foods: [], status: IDLE });
  const [bundled, setBundled] = useState<{ q: string; foods: BundledFood[] }>({ q: '', foods: [] });
  const [restaurant, setRestaurant] = useState<{ q: string; chain: ChainInfo | null; foods: RestaurantFood[] }>({ q: '', chain: null, foods: [] });
  const usdaCtl = useRef<AbortController | null>(null);
  const offCtl = useRef<AbortController | null>(null);

  const run = useCallback(async (source: LiveSourceId, text: string) => {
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
      const failure = failureOf(e);
      if (failure.kind !== 'offline') logError('online food search', e);
      set({ q: text, foods: [], status: { state: 'error', failure } });
    }
  }, []);

  useEffect(() => {
    if (q.length < BUNDLE_MIN_CHARS) return;
    let stale = false;
    void (async () => {
      const db = await openBundle();
      if (!db || stale) return;
      const foods = await searchBundled(db, q).catch((e: unknown) => {
        logError('generic food search', e);
        return [];
      });
      if (!stale) setBundled({ q, foods });
    })();
    return () => {
      stale = true;
    };
  }, [q]);

  useEffect(() => {
    if (q.length < RESTAURANT_MIN_CHARS) return;
    let stale = false;
    void (async () => {
      const db = await openBundle();
      if (!db || stale) return;
      const r = await searchRestaurants(db, q).catch((e: unknown) => {
        logError('restaurant search', e);
        return null;
      });
      if (r && !stale) setRestaurant({ q, chain: r.chain, foods: r.foods });
    })();
    return () => {
      stale = true;
    };
  }, [q]);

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
  // Generic foods you already saved (from any source) are in your own list, not here; and online skips what's listed here.
  const generic = useMemo(() => (bundled.q === q ? bundled.foods.filter((f) => !have.has(onlineKey(f))) : []), [bundled, q, have]);
  const restaurants = useMemo(() => (restaurant.q === q ? restaurant.foods.filter((f) => !have.has(onlineKey(f))) : []), [restaurant, q, have]);
  const restaurantChain = restaurant.q === q ? restaurant.chain : null;
  const seen = useMemo(() => new Set([...have, ...generic.map(onlineKey)]), [have, generic]);
  const foods = useMemo(() => mergeOnline([usdaNow.foods, offNow.foods], q, seen), [usdaNow.foods, offNow.foods, q, seen]);

  return { generic, restaurants, restaurantChain, foods, usda: usdaNow.status, off: offNow.status, searchOff, retryUsda };
}
