/**
 * Test-only stand-in for the Health Connect reads that an emulator can't provide (workouts, heart
 * rate, blood oxygen, sleep stages): fitnessapp://e2e?health=1 switches it on, on emulators only
 * (see src/app/e2e.tsx). healthConnect.ts answers from here while it is on, so the sync, the
 * Workouts card, the heart graphs and the sleep stages run for real on data the Maestro flows know.
 * It replaces only the Health Connect API calls; those are checked on a real phone.
 *
 * The data sits around Thu 26 Nov 2026 (the day health.yaml pages to) and matches the DEMO backup:
 * the night's sleep adds up to the 7 h 28 min the backup already has for that day.
 */
import type { WatchSessionInput } from '@/db/watchSessions';
import { isEmulator } from '@/lib/emulator';
import type { SleepSessionLike } from '@/lib/health';

import type { HeartBucket, HealthRecordType } from './healthConnect';

let on = false;

export function setFakeHealth(enabled: boolean): void {
  on = enabled && isEmulator();
}

export const fakeHealthOn = (): boolean => on;

/** Types the fake answers for: granted on top of whatever the emulator really grants. */
export const FAKE_TYPES: readonly HealthRecordType[] = ['ExerciseSession', 'HeartRate', 'OxygenSaturation', 'SleepSession'];

const local = (day: number, h: number, m = 0): Date => new Date(2026, 10, day, h, m);
const iso = (d: Date): string => d.toISOString();

/** A 40-minute walk and a 20-minute Sauna on the 26th, and a session on the 25th inside DEMO Pull (same effort, shown once). */
export function fakeSessions(): WatchSessionInput[] {
  return [
    { id: 'fake-walk', startTime: iso(local(26, 8)), endTime: iso(local(26, 8, 40)), exerciseType: 79, title: null, source: 'fake', autoRecorded: false },
    { id: 'fake-sauna', startTime: iso(local(26, 10)), endTime: iso(local(26, 10, 20)), exerciseType: 0, title: 'Sauna', source: 'fake', autoRecorded: false },
    { id: 'fake-pull', startTime: '2026-11-25T21:05:00.000Z', endTime: '2026-11-25T22:00:00.000Z', exerciseType: 81, title: null, source: 'fake', autoRecorded: false },
  ];
}

/** 23:00 on the 25th to 07:00 on the 26th: 480 min, 32 awake, so 448 asleep (the demo day's 7 h 28 min). */
export function fakeSleep(): SleepSessionLike[] {
  const start = local(25, 23).getTime();
  const at = (min: number) => iso(new Date(start + min * 60_000));
  const stage = (stageType: number, a: number, b: number) => ({ stage: stageType, startTime: at(a), endTime: at(b) });
  return [
    {
      startTime: at(0),
      endTime: at(480),
      stages: [stage(4, 0, 100), stage(5, 100, 180), stage(1, 180, 192), stage(4, 192, 330), stage(6, 330, 420), stage(1, 420, 440), stage(4, 440, 480)],
    },
  ];
}

/** Overnight readings, 94–97%. */
export function fakeOxygen(): { value: number; time: string }[] {
  return [[0, 96], [2, 94], [4, 95], [6, 97]].map(([h, value]) => ({ value, time: iso(local(26, h, 30)) }));
}

/** A smooth day curve: 55–95 bpm average, any range, any bucket size. */
export function fakeHeart(start: Date, end: Date, minutes: number): HeartBucket[] {
  const out: HeartBucket[] = [];
  const step = minutes * 60_000;
  for (let t = Math.ceil(start.getTime() / step) * step; t < end.getTime(); t += step) {
    const avg = Math.round(75 + 20 * Math.sin(t / (45 * 60_000)));
    out.push({ time: iso(new Date(t)), min: avg - 6, avg, max: avg + 12 });
  }
  return out;
}
