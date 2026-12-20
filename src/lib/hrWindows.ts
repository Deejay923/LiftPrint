/**
 * Heart rate per exercise in a workout done in this app. An exercise's window runs from the
 * previous exercise's last ticked set (or the workout's start) to its own last ticked set. No
 * watch data is stored: the screen reads Health Connect's per-minute aggregate and these functions
 * cut it into windows. Pure.
 */
import type { HeartBucket } from '@/health/healthConnect';

export interface WindowExercise {
  key: string;
  /** In workout order. */
  sets: readonly { completed: number | boolean; completed_at: string | null }[];
}

export interface HrWindow {
  /** The exercises in this block: more than one when their windows overlapped (supersets, switching back and forth). */
  keys: string[];
  start: number;
  end: number;
}

/**
 * The window of each exercise that has a timed set, in order, with overlapping ones merged into one
 * block. A set ticked at the exact moment the workout ended was stamped by Finish (typed but never
 * ticked) and says nothing about when it was done, so it doesn't count.
 */
export function exerciseWindows(
  workout: { started_at: string; ended_at: string | null },
  exercises: readonly WindowExercise[],
): HrWindow[] {
  const startMs = Date.parse(workout.started_at);
  const endIso = workout.ended_at;
  const raw: HrWindow[] = [];
  let cursor = startMs;
  for (const ex of exercises) {
    const times = ex.sets
      .filter((s) => s.completed && s.completed_at && s.completed_at !== endIso)
      .map((s) => Date.parse(s.completed_at!))
      .filter(Number.isFinite);
    if (times.length === 0) continue;
    const last = Math.max(...times);
    // Ticked earlier than where the previous exercise ended: its window reaches back and overlaps it.
    raw.push({ keys: [ex.key], start: Math.min(cursor, last), end: Math.max(cursor, last) });
    cursor = Math.max(cursor, last);
  }
  const merged: HrWindow[] = [];
  for (const w of raw) {
    const prev = merged[merged.length - 1];
    if (prev && w.start < prev.end) {
      prev.keys.push(...w.keys);
      prev.end = Math.max(prev.end, w.end);
      prev.start = Math.min(prev.start, w.start);
    } else merged.push({ ...w });
  }
  return merged;
}

export interface HrStats {
  avg: number;
  peak: number;
}

/** Average of the bucket averages and the highest bucket peak inside [start, end), or null with no data. */
export function hrStats(buckets: readonly HeartBucket[], start: number, end: number): HrStats | null {
  const inside = buckets.filter((b) => {
    const t = Date.parse(b.time);
    return t >= start && t < end;
  });
  if (inside.length === 0) return null;
  return {
    avg: Math.round(inside.reduce((s, b) => s + b.avg, 0) / inside.length),
    peak: Math.round(Math.max(...inside.map((b) => b.max))),
  };
}
