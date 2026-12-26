/**
 * @jest-environment node
 */
import { migrateDb } from '@/db/schema';
import { listWatchSessions, syncWatchSessions } from '@/db/watchSessions';
import { createTestDb } from '@/test/nodeDb';

import { HK_ACTIVITY_TO_HC, appleWorkoutToSession } from '../appleWorkouts';
import { TYPE_LABEL, countVerdict, watchTrainingDates } from '../watchSessions';

describe('appleWorkouts', () => {
  it('contains the exact expected HealthKit to Health Connect mappings and all have labels', () => {
    expect(HK_ACTIVITY_TO_HC).toEqual({
      traditionalStrengthTraining: 70,
      functionalStrengthTraining: 81,
      walking: 79,
      running: 56,
      cycling: 8,
      highIntensityIntervalTraining: 36,
      yoga: 83,
      rowing: 53,
      elliptical: 25,
      stairClimbing: 68,
      stairs: 68,
      swimming: 73,
      hiking: 37,
      pilates: 48,
      jumpRope: 41,
      martialArts: 44,
      dance: 16,
    });
    for (const [hkName, hcCode] of Object.entries(HK_ACTIVITY_TO_HC)) {
      expect(TYPE_LABEL[hcCode]).toBeDefined();
      expect(
        appleWorkoutToSession({
          uuid: `u-${hkName}`,
          startDate: '2026-12-20T10:00:00.000Z',
          endDate: '2026-12-20T10:45:00.000Z',
          activityType: hkName,
          brandName: null,
          sourceId: 'com.apple.health',
        }).exerciseType,
      ).toBe(hcCode);
    }
  });

  it('ignores inherited object keys when mapping unknown activity types', () => {
    const out = appleWorkoutToSession({
      uuid: 'u-proto',
      startDate: '2026-12-20T10:00:00.000Z',
      endDate: '2026-12-20T10:45:00.000Z',
      activityType: 'constructor',
      brandName: null,
      sourceId: 'com.apple.health',
    });
    expect(out.exerciseType).toBe(0);
  });

  it('maps unknown activity types to 0 (Other workout)', () => {
    const out = appleWorkoutToSession({
      uuid: 'u-unknown',
      startDate: '2026-12-20T10:00:00.000Z',
      endDate: '2026-12-20T10:45:00.000Z',
      activityType: 'pickleball',
      brandName: null,
      sourceId: 'com.apple.health',
    });
    expect(out.exerciseType).toBe(0);
    expect(TYPE_LABEL[out.exerciseType]).toBe('Other workout');
  });

  it('trims brandName and turns blank/whitespace titles into null', () => {
    const base = {
      uuid: 'u-title',
      startDate: '2026-12-20T10:00:00.000Z',
      endDate: '2026-12-20T10:45:00.000Z',
      activityType: 'running',
      sourceId: 'com.apple.watch',
    };
    expect(appleWorkoutToSession({ ...base, brandName: '  Peloton  ' }).title).toBe('Peloton');
    expect(appleWorkoutToSession({ ...base, brandName: '   ' }).title).toBeNull();
    expect(appleWorkoutToSession({ ...base, brandName: undefined }).title).toBeNull();
    expect(appleWorkoutToSession({ ...base, brandName: null }).autoRecorded).toBe(false);
  });

  it('round-trips through syncWatchSessions with the 30-min rule and weekly score intact', async () => {
    const db = createTestDb();
    await migrateDb(db);
    const longRun = appleWorkoutToSession({
      uuid: 'hk-long',
      startDate: '2026-12-20T12:00:00.000Z',
      endDate: '2026-12-20T12:35:00.000Z',
      activityType: 'running',
      brandName: '  Apple Watch  ',
      sourceId: 'com.apple.health.watch',
    });
    const shortWalk = appleWorkoutToSession({
      uuid: 'hk-short',
      startDate: '2026-12-21T12:00:00.000Z',
      endDate: '2026-12-21T12:20:00.000Z',
      activityType: 'walking',
      brandName: null,
      sourceId: 'com.apple.health.phone',
    });
    await syncWatchSessions(db, '2026-12-01', '2026-12-31', [longRun, shortWalk]);
    const stored = await listWatchSessions(db, '2026-12-01', '2026-12-31');
    expect(stored).toHaveLength(2);
    const run = stored.find((s) => s.id === 'hk-long')!;
    const walk = stored.find((s) => s.id === 'hk-short')!;
    expect(run.title).toBe('Apple Watch');
    expect(run.exercise_type).toBe(56);
    expect(run.auto_recorded).toBe(0);
    expect(countVerdict(run, [])).toBe('counts');
    expect(countVerdict(walk, [])).toBe('short');
    expect(watchTrainingDates(stored, [])).toEqual([run.date]);
  });
});
