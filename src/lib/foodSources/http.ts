import Constants from 'expo-constants';

import { FoodSourceError } from './types';

export const OFF_USER_AGENT = `LiftPrint/${Constants.expoConfig?.version ?? '1.0'} (personal, non-commercial)`;
export const TIMEOUT_MS = 8000;

/** GET JSON with a timeout; maps failures to FoodSourceError so screens can explain them. */
export async function getJson(url: string, opts: { signal?: AbortSignal; headers?: Record<string, string>; allow404?: boolean } = {}): Promise<unknown> {
  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctl.abort();
  }, TIMEOUT_MS);
  const onAbort = () => ctl.abort();
  if (opts.signal?.aborted) ctl.abort();
  else opts.signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json', ...opts.headers } });
    if (res.status === 429) throw new FoodSourceError('limit', 'Too many requests', 60_000);
    if (res.status === 404 && opts.allow404) return null;
    if (res.status >= 500) throw new FoodSourceError('busy', `Server error ${res.status}`);
    if (!res.ok) throw new FoodSourceError('error', `Request failed (${res.status})`);
    try {
      return await res.json();
    } catch (e) {
      if (ctl.signal.aborted) throw e; // timed out or cancelled mid-body: handled below
      // The server answered, just not with JSON (e.g. an HTML error page): not a connection problem.
      throw new FoodSourceError('error', 'Unexpected response');
    }
  } catch (e) {
    if (e instanceof FoodSourceError) throw e;
    if (opts.signal?.aborted) throw e; // the caller cancelled: let it see the abort
    if (timedOut) throw new FoodSourceError('timeout', 'Timed out');
    throw new FoodSourceError('offline', 'No connection');
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}
