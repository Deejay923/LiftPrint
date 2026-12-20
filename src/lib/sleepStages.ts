/**
 * One night's sleep stages for the Sleep detail screen: the night that ends on a date (counted on
 * the wake day, like everywhere else), its stage totals and where each stage sits. Pure.
 */
import { toLocalDate } from '@/lib/dates';
import type { SleepSessionLike } from '@/lib/health';

export type StageKind = 'deep' | 'light' | 'rem' | 'awake';

/** Health Connect's SleepStageType numbers: 1 awake, 3 out of bed, 4 light, 5 deep, 6 REM (2 "sleeping" and 0 unknown are unstaged sleep). */
function kindOf(stage: number): StageKind | null {
  if (stage === 5) return 'deep';
  if (stage === 6) return 'rem';
  if (stage === 1 || stage === 3) return 'awake';
  if (stage === 4 || stage === 2 || stage === 0) return 'light';
  return null;
}

export interface StageSegment {
  kind: StageKind;
  start: number;
  end: number;
}

export interface SleepNight {
  /** Bedtime and wake time, in ms. */
  start: number;
  end: number;
  segments: StageSegment[];
  /** Minutes per stage; empty when the app wrote no stages. */
  minutes: Partial<Record<StageKind, number>>;
  staged: boolean;
}

/** The sessions ending on `date` as one night (earliest start, latest end). Null when there was none. */
export function sleepNight(sessions: readonly SleepSessionLike[], date: string): SleepNight | null {
  const mine = sessions.filter((s) => toLocalDate(new Date(s.endTime)) === date);
  if (mine.length === 0) return null;
  const start = Math.min(...mine.map((s) => Date.parse(s.startTime)));
  const end = Math.max(...mine.map((s) => Date.parse(s.endTime)));
  const segments: StageSegment[] = [];
  for (const s of mine) {
    for (const st of s.stages ?? []) {
      const kind = kindOf(st.stage);
      const a = Date.parse(st.startTime);
      const b = Date.parse(st.endTime);
      if (kind && b > a) segments.push({ kind, start: a, end: b });
    }
  }
  segments.sort((x, y) => x.start - y.start);
  const minutes: Partial<Record<StageKind, number>> = {};
  for (const seg of segments) minutes[seg.kind] = (minutes[seg.kind] ?? 0) + (seg.end - seg.start) / 60_000;
  return { start, end, segments, minutes, staged: segments.length > 0 };
}

/** The oxygen readings that fall inside the night. */
export function readingsDuring<T extends { time: string }>(night: Pick<SleepNight, 'start' | 'end'>, readings: readonly T[]): T[] {
  return readings.filter((r) => {
    const t = Date.parse(r.time);
    return t >= night.start && t <= night.end;
  });
}
