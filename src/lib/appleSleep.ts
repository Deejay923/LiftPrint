/**
 * Apple Health sleep samples → the app's sleep sessions (the same shape Health Connect gives us), so
 * sleepByWakeDate and sleepNight work unchanged on iOS. Pure: no HealthKit, no React.
 *
 * HealthKit has no "session": every app (Watch, iPhone, AutoSleep, ...) writes loose samples. We
 * group each source's samples into sessions, turn them into non-overlapping stages, then, where
 * sources record the same sleep, keep one source (preferring a staged source that captured at
 * least half as much sleep as the longest source, else the longest source).
 */
import { asleepIntervals, type SleepSessionLike, type SleepStageLike } from '@/lib/health';

export type AppleSleepValue = 'inBed' | 'asleepUnspecified' | 'awake' | 'asleepCore' | 'asleepDeep' | 'asleepREM';

export interface AppleSleepSample {
  sourceId: string;
  startDate: string;
  endDate: string;
  value: AppleSleepValue;
}

/** Samples of one source this close (or closer) belong to the same session. */
export const SESSION_GAP_MIN = 60;

type StageValue = Exclude<AppleSleepValue, 'inBed'>;

/** Health Connect SleepStageType numbers (see sleepStages.ts). inBed is not a stage. */
const STAGE: Record<StageValue, number> = {
  awake: 1,
  asleepUnspecified: 2,
  asleepCore: 4,
  asleepDeep: 5,
  asleepREM: 6,
};
const AWAKE = 1;

/** Which sample wins where two of one source overlap: specific stages > unspecified > awake. */
const PRIORITY: Record<StageValue, number> = {
  awake: 1,
  asleepUnspecified: 2,
  asleepCore: 3,
  asleepDeep: 3,
  asleepREM: 3,
};

interface Sample {
  sourceId: string;
  start: number;
  end: number;
  value: AppleSleepValue;
}

interface StageSample extends Sample {
  value: StageValue;
}

interface Session {
  sourceId: string;
  start: number;
  end: number;
  out: SleepSessionLike;
}

const iso = (ms: number) => new Date(ms).toISOString();

function parse(samples: readonly AppleSleepSample[]): Sample[] {
  const out: Sample[] = [];
  for (const s of samples) {
    const start = Date.parse(s.startDate);
    const end = Date.parse(s.endDate);
    if (Number.isNaN(start) || Number.isNaN(end) || !(end > start)) continue;
    out.push({ sourceId: s.sourceId, start, end, value: s.value });
  }
  return out;
}

/** One source's samples (sorted by start) split where the gap after everything so far exceeds SESSION_GAP_MIN. */
function splitSessions(sorted: readonly Sample[]): Sample[][] {
  const gap = SESSION_GAP_MIN * 60_000;
  const groups: Sample[][] = [];
  let current: Sample[] = [];
  let currentEnd = -Infinity;
  for (const s of sorted) {
    if (current.length > 0 && s.start - currentEnd > gap) {
      groups.push(current);
      current = [];
    }
    current.push(s);
    currentEnd = current.length === 1 ? s.end : Math.max(currentEnd, s.end);
  }
  if (current.length > 0) groups.push(current);
  return groups;
}

/**
 * Non-overlapping stages over [start, end]: in each slice the highest-priority sample covering it
 * (the earliest such sample on a tie), and awake where no stage sample covers it, so time in bed
 * is never counted as sleep. Neighbouring slices of the same stage are joined.
 */
function buildStages(stageSamples: readonly StageSample[], start: number, end: number): SleepStageLike[] {
  const cuts = new Set<number>([start, end]);
  for (const s of stageSamples) {
    cuts.add(s.start);
    cuts.add(s.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const stages: { start: number; end: number; stage: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    let best: StageSample | null = null;
    for (const s of stageSamples) {
      if (s.start > a || s.end < b) continue;
      if (!best || PRIORITY[s.value] > PRIORITY[best.value]) best = s;
    }
    const stage = best ? STAGE[best.value] : AWAKE;
    const last = stages[stages.length - 1];
    if (last && last.stage === stage && last.end === a) last.end = b;
    else stages.push({ start: a, end: b, stage });
  }
  return stages.map((s) => ({ startTime: iso(s.start), endTime: iso(s.end), stage: s.stage }));
}

function toSession(sourceId: string, group: readonly Sample[]): Session {
  const start = Math.min(...group.map((s) => s.start));
  const end = Math.max(...group.map((s) => s.end));
  const stageSamples = group.filter((s): s is StageSample => s.value !== 'inBed');
  const out: SleepSessionLike =
    stageSamples.length === 0
      ? // inBed only (an iPhone without a watch): no stages, so the whole span counts as sleep.
        { startTime: iso(start), endTime: iso(end) }
      : { startTime: iso(start), endTime: iso(end), stages: buildStages(stageSamples, start, end) };
  return { sourceId, start, end, out };
}

function asleepMinutes(s: SleepSessionLike): number {
  return asleepIntervals(s).reduce((sum, [a, b]) => sum + (b - a), 0) / 60_000;
}

/** Sessions that overlap in time, directly or through each other (input sorted by start). */
function clusters(sorted: readonly Session[]): Session[][] {
  const out: Session[][] = [];
  let current: Session[] = [];
  let currentEnd = -Infinity;
  for (const s of sorted) {
    if (current.length > 0 && s.start >= currentEnd) {
      out.push(current);
      current = [];
    }
    current.push(s);
    currentEnd = current.length === 1 ? s.end : Math.max(currentEnd, s.end);
  }
  if (current.length > 0) out.push(current);
  return out;
}

/**
 * The source to keep in a cluster: a staged source that captured at least half the asleep minutes
 * of the longest source wins (so a longer bedtime schedule never drops Watch stages, while a
 * Watch that died mid-night or recorded only awake time doesn't hide real inBed sleep). Ties go
 * to most asleep minutes, then the lowest sourceId for determinism.
 */
function winner(cluster: readonly Session[]): string {
  const bySource = new Map<string, { minutes: number; staged: boolean }>();
  for (const s of cluster) {
    const cur = bySource.get(s.sourceId) ?? { minutes: 0, staged: false };
    cur.minutes += asleepMinutes(s.out);
    cur.staged ||= (s.out.stages?.length ?? 0) > 0;
    bySource.set(s.sourceId, cur);
  }
  const top = Math.max(...[...bySource.values()].map((v) => v.minutes));
  const preferred = (v: { minutes: number; staged: boolean }) => v.staged && v.minutes >= top * 0.5;
  const ranked = [...bySource].sort(([idA, a], [idB, b]) => {
    const prefA = preferred(a);
    const prefB = preferred(b);
    if (prefA !== prefB) return prefA ? -1 : 1;
    const minutes = Math.round(b.minutes) - Math.round(a.minutes);
    if (minutes !== 0) return minutes;
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });
  return ranked[0][0];
}

/**
 * Apple Health sleep samples as sleep sessions, oldest first.
 *
 * - Invalid samples (bad dates, zero or negative length) are dropped.
 * - Per source, samples closer than SESSION_GAP_MIN to the session so far join it.
 * - inBed only sets a session's bounds. With stage samples, any part of the session no stage covers
 *   is awake; with inBed alone the session has no stages and all of it counts as sleep.
 * - Sessions from different sources that overlap form a cluster; only the winning source's
 *   sessions in it are kept (see winner). A nap no other source recorded is kept.
 */
export function groupAppleSleep(samples: readonly AppleSleepSample[]): SleepSessionLike[] {
  const bySource = new Map<string, Sample[]>();
  for (const s of parse(samples)) {
    const list = bySource.get(s.sourceId);
    if (list) list.push(s);
    else bySource.set(s.sourceId, [s]);
  }

  const sessions: Session[] = [];
  for (const [sourceId, list] of bySource) {
    list.sort((a, b) => a.start - b.start || a.end - b.end);
    for (const group of splitSessions(list)) sessions.push(toSession(sourceId, group));
  }
  sessions.sort((a, b) => a.start - b.start || a.end - b.end || (a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0));

  const kept: Session[] = [];
  for (const cluster of clusters(sessions)) {
    const keep = cluster.length === 1 ? cluster[0].sourceId : winner(cluster);
    for (const s of cluster) if (s.sourceId === keep) kept.push(s);
  }
  return kept.map((s) => s.out);
}
