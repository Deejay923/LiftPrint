/**
 * Pure maths for line charts (src/components/LineChart.tsx): scales, "nice" axis ticks and time
 * ranges. Kept free of React so it is easy to test, and reused by the Progress tab later.
 */

import { addDays } from '@/lib/dates';

export interface Point {
  /** Time in ms (or any x value). */
  x: number;
  y: number;
}

export type TimeRange = '4w' | '3m' | '1y' | 'all';

const DAY = 24 * 60 * 60 * 1000;
const RANGE_DAYS: Record<Exclude<TimeRange, 'all'>, number> = { '4w': 28, '3m': 91, '1y': 365 };

/** Points inside the range, ending now. */
export function inRange<P extends Point>(points: readonly P[], range: TimeRange, now = Date.now()): P[] {
  if (range === 'all') return [...points];
  const from = now - RANGE_DAYS[range] * DAY;
  return points.filter((p) => p.x >= from);
}

/** First local date (YYYY-MM-DD) of a range ending today; null for 'all'. */
export function rangeStart(range: TimeRange, today: string): string | null {
  if (range === 'all') return null;
  return addDays(today, -(RANGE_DAYS[range] - 1));
}

/** Maps a value in [d0, d1] onto [r0, r1]. A zero-width domain maps to the middle. */
export function linearScale(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  if (d1 === d0) return () => (r0 + r1) / 2;
  const k = (r1 - r0) / (d1 - d0);
  return (v) => r0 + (v - d0) * k;
}

/** A round step (1, 2, 2.5 or 5 × 10ⁿ) that splits `span` into about `count` parts. */
export function niceStep(span: number, count: number): number {
  if (!(span > 0) || count < 1) return 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * pow;
}

/**
 * Axis bounds and ticks covering [min, max] with round numbers. A flat series (every session
 * the same) still gets some height. Values never go below zero when the data doesn't.
 */
export function niceAxis(min: number, max: number, count = 4): { lo: number; hi: number; ticks: number[] } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { lo: 0, hi: 1, ticks: [0, 1] };
  let a = Math.min(min, max);
  let b = Math.max(min, max);
  if (a === b) {
    const pad = Math.abs(a) * 0.1 || 1;
    a -= pad;
    b += pad;
  }
  if (min >= 0) a = Math.max(0, a);
  const step = niceStep(b - a, count);
  const lo = Math.floor(a / step) * step;
  const hi = Math.ceil(b / step) * step;
  const ticks: number[] = [];
  // Round each tick to the step's precision to avoid 0.30000000000000004.
  const digits = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(digits)));
  return { lo, hi, ticks };
}

/** Whether `y` falls inside the axis that the values already need (a goal line is only drawn then). */
export function fitsAxis(values: readonly number[], y: number): boolean {
  if (values.length === 0) return false;
  const a = niceAxis(Math.min(...values), Math.max(...values));
  return y >= a.lo && y <= a.hi;
}

/** An SVG path through the points (already in screen coordinates). */
export function linePath(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${round1(p.x)},${round1(p.y)}`).join(' ');
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
