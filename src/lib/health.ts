/**
 * Pure maths for the Health history (stage 7e): which local day a reading belongs to, sleep
 * minutes per wake date, and per-bucket averages for the Progress charts. No React, no database.
 */
import { toLocalDate } from '@/lib/dates';
import { bucketKey, buckets, type BucketMode, type BucketValue } from '@/lib/progressStats';

/**
 * The latest item of each local day (by its time). Invalid times are skipped. Shared by weight,
 * body fat and VO2 max: "a reading is a reading, the last one of the day wins".
 */
export function latestPerDay<T>(items: readonly T[], timeOf: (item: T) => string): Map<string, T> {
  const out = new Map<string, { item: T; ms: number }>();
  for (const item of items) {
    const ms = new Date(timeOf(item)).getTime();
    if (Number.isNaN(ms)) continue;
    const date = toLocalDate(new Date(ms));
    const prev = out.get(date);
    if (!prev || prev.ms < ms) out.set(date, { item, ms });
  }
  return new Map([...out].map(([date, v]) => [date, v.item]));
}

/** Health Connect's SleepStageType values that are not sleep (AWAKE, OUT_OF_BED). */
const NOT_ASLEEP_STAGES = new Set([1, 3]);

export interface SleepStageLike {
  startTime: string;
  endTime: string;
  stage: number;
}

export interface SleepSessionLike {
  startTime: string;
  endTime: string;
  stages?: readonly SleepStageLike[];
}

type Interval = [start: number, end: number];

/** The session's span minus its awake / out-of-bed stages (the whole span when it has no stages). */
export function asleepIntervals(s: SleepSessionLike): Interval[] {
  const start = new Date(s.startTime).getTime();
  const end = new Date(s.endTime).getTime();
  if (!(end > start)) return [];
  const awake: Interval[] = (s.stages ?? [])
    .filter((st) => NOT_ASLEEP_STAGES.has(st.stage))
    .map((st): Interval => [new Date(st.startTime).getTime(), new Date(st.endTime).getTime()])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const out: Interval[] = [];
  let cursor = start;
  for (const [a, b] of awake) {
    if (a > cursor) out.push([cursor, Math.min(a, end)]);
    cursor = Math.max(cursor, b);
    if (cursor >= end) break;
  }
  if (cursor < end) out.push([cursor, end]);
  return out.filter(([a, b]) => b > a);
}

/** Total length of the union of intervals, in ms. */
function unionMs(intervals: Interval[]): number {
  const sorted = [...intervals].sort((x, y) => x[0] - y[0]);
  let total = 0;
  let curStart = 0;
  let curEnd = -Infinity;
  for (const [a, b] of sorted) {
    if (a > curEnd) {
      if (curEnd > curStart) total += curEnd - curStart;
      curStart = a;
      curEnd = b;
    } else if (b > curEnd) {
      curEnd = b;
    }
  }
  if (curEnd > curStart) total += curEnd - curStart;
  return total;
}

/**
 * Minutes slept per local date, counted on the day you WAKE UP (the local date of each session's end).
 * Awake stages inside a session don't count. Sessions ending on the same date that overlap (two apps
 * recording one night) are merged as a union of intervals, so a nap adds up but a duplicate doesn't.
 * Dates with no sleep are left out.
 */
export function sleepByWakeDate(sessions: readonly SleepSessionLike[]): Record<string, number> {
  const byDate = new Map<string, Interval[]>();
  for (const s of sessions) {
    const endMs = new Date(s.endTime).getTime();
    if (Number.isNaN(endMs)) continue;
    const intervals = asleepIntervals(s);
    if (intervals.length === 0) continue;
    const date = toLocalDate(new Date(endMs));
    const list = byDate.get(date);
    if (list) list.push(...intervals);
    else byDate.set(date, intervals);
  }
  const out: Record<string, number> = {};
  for (const [date, intervals] of byDate) {
    const minutes = Math.round(unionMs(intervals) / 60000);
    if (minutes > 0) out[date] = minutes;
  }
  return out;
}

export interface HealthDayValue {
  date: string;
  /** null = no data that day (never 0). */
  value: number | null;
}

/**
 * Average per bucket over the days that have data (a gap is null, not 0). Days on or after
 * `excludeFrom` are left out: used for steps and active calories, because today isn't over (F11).
 */
export function healthSeries(
  days: readonly HealthDayValue[],
  mode: BucketMode,
  weekStart: number,
  from: string,
  to: string,
  excludeFrom?: string,
): BucketValue[] {
  const sums = new Map<string, { sum: number; n: number }>();
  for (const d of days) {
    if (d.value === null || !Number.isFinite(d.value) || d.date < from || d.date > to) continue;
    if (excludeFrom !== undefined && d.date >= excludeFrom) continue;
    const k = bucketKey(d.date, mode, weekStart);
    const cur = sums.get(k) ?? { sum: 0, n: 0 };
    cur.sum += d.value;
    cur.n++;
    sums.set(k, cur);
  }
  return buckets(from, to, mode, weekStart).map((key) => {
    const s = sums.get(key);
    return { key, value: s ? s.sum / s.n : null };
  });
}

/**
 * Average over the days with data in from..to (days on or after `excludeFrom` left out, F11), and how
 * many days that was. Average is null when no day counts.
 */
export function healthSummary(
  days: readonly HealthDayValue[],
  from: string,
  to: string,
  excludeFrom?: string,
): { average: number | null; count: number } {
  let sum = 0;
  let count = 0;
  for (const d of days) {
    if (d.value === null || !Number.isFinite(d.value) || d.date < from || d.date > to) continue;
    if (excludeFrom !== undefined && d.date >= excludeFrom) continue;
    sum += d.value;
    count++;
  }
  return { average: count > 0 ? sum / count : null, count };
}

/** "7 h 24 min" for minutes of sleep. */
export function formatSleep(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${h} h` : h === 0 ? `${m} min` : `${h} h ${m} min`;
}
