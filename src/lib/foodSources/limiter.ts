/** A sliding-window limiter: at most `max` calls per `windowMs`. Used so OFF's IP limit is never reached. */
export function createLimiter(max: number, windowMs: number, now: () => number = Date.now) {
  let stamps: number[] = [];
  return {
    /** Records a call if there's room; otherwise says how long until there is. */
    tryAcquire(): { ok: true } | { ok: false; retryInMs: number } {
      const t = now();
      stamps = stamps.filter((s) => t - s < windowMs);
      if (stamps.length >= max) return { ok: false, retryInMs: windowMs - (t - stamps[0]) };
      stamps.push(t);
      return { ok: true };
    },
  };
}
