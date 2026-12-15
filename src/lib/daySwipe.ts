/** Sideways-swipe rules for paging a day-by-day screen. Pure, so it's tested without gestures. */

/** Past this share of the screen width, a slow drag still changes the day. */
export const SWIPE_DISTANCE_SHARE = 0.25;
/** A flick this fast (px/s) changes the day even when it's short... */
export const SWIPE_FLING_VELOCITY = 600;
/** ...as long as it travelled at least this far (px). */
export const SWIPE_FLING_MIN_DISTANCE = 40;

/**
 * dx/vx are the finger's horizontal travel and speed (right is positive).
 * Finger moving right reveals the previous day, like turning back a page.
 */
export function swipeOutcome(dx: number, vx: number, width: number): 'prev' | 'next' | 'cancel' {
  'worklet';
  const far = Math.abs(dx) > width * SWIPE_DISTANCE_SHARE;
  const fling = Math.abs(vx) > SWIPE_FLING_VELOCITY && Math.abs(dx) >= SWIPE_FLING_MIN_DISTANCE;
  // A flick back the other way at the end of a long drag means "never mind".
  const reversed = dx !== 0 && vx !== 0 && Math.sign(dx) !== Math.sign(vx) && Math.abs(vx) > SWIPE_FLING_VELOCITY;
  if (reversed || !(far || fling)) return 'cancel';
  return dx > 0 ? 'prev' : 'next';
}
