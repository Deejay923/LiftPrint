/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { importBackup, parseBackup } from '@/db/backup';
import { exerciseHistory, workoutCountsByMonth } from '@/db/history';
import { migrateDb } from '@/db/schema';
import { bestsFor } from '@/lib/prs';
import { buildDemoBackup, DEMO_DELOAD_WEEK, DEMO_MISSED_LEGS_WEEK, DEMO_WEEKS, demoWorkouts } from '@/test/demoData';
import { expectMatchesFixture } from '@/test/fixtureFile';
import { createTestDb } from '@/test/nodeDb';

/**
 * The backup the Maestro flow history-demo.yaml imports (scripts/push-test-backups.mjs copies it to
 * the emulators). Regenerate after a schema or seed change with:  UPDATE_FIXTURES=1 npx jest src/test
 */

async function demo() {
  const db = createTestDb();
  const backup = await buildDemoBackup(db);
  return { db, backup };
}

// Seeding and settings stamp rows with the current time: freeze it so the fixture is stable.
// Only Date is faked; timers stay real so the async SQLite calls run normally.
beforeAll(() => {
  jest.useFakeTimers({
    now: new Date('2026-12-01T00:00:00.000Z'),
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
});
afterAll(() => jest.useRealTimers());

describe('demo history', () => {
  it('plans 3 sessions a week, a run every third week, and one missed legs day', () => {
    const all = demoWorkouts();
    const runs = Array.from({ length: DEMO_WEEKS }, (_, w) => w).filter((w) => w % 3 === 2).length;
    expect(all).toHaveLength(DEMO_WEEKS * 3 - 1 + runs);
    expect(all.filter((w) => w.name === 'DEMO Legs')).toHaveLength(DEMO_WEEKS - 1);
    expect(new Set(all.map((w) => w.id)).size).toBe(all.length);
    expect(all.every((w) => w.name.startsWith('DEMO '))).toBe(true);
  });

  it('builds into a database whose workouts all point at real exercises', async () => {
    const { db } = await demo();
    const orphans = await db.getAllAsync<{ exercise_id: string }>(
      `SELECT we.exercise_id FROM workout_exercises we LEFT JOIN exercises e ON e.id = we.exercise_id WHERE e.id IS NULL`,
    );
    expect(orphans).toEqual([]);
    const open = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM workouts WHERE status <> 'done' OR ended_at IS NULL`);
    expect(open?.n).toBe(0);
  });

  it('spreads across four months for the History headers', async () => {
    const { db } = await demo();
    const byMonth = await workoutCountsByMonth(db);
    expect(Object.keys(byMonth).sort()).toEqual(['2026-08', '2026-09', '2026-10', '2026-11']);
  });

  it('ends with bench at its heaviest, and warm-ups never set records', async () => {
    const { db } = await demo();
    const history = await exerciseHistory(db, seedExerciseId('barbell-bench-press'));
    const bests = bestsFor({ log_type: 'weight_reps', load_type: 'total' }, history);
    const heaviest = [...bests.values()].find((r) => r.kind === 'heaviest');
    expect(heaviest).toBeDefined();
    // Week 16: 155 + 5 × 8 = 195 lb, logged in the last push session.
    expect(heaviest!.set.workout_id).toBe(`demo-push-${DEMO_WEEKS - 1}`);
    const warmupIds = new Set(history.filter((s) => s.type === 'warmup').map((s) => s.id));
    for (const r of bests.values()) expect(warmupIds.has(r.set.id)).toBe(false);
  });

  it('keeps the deload and the missed day visible in the data', () => {
    const all = demoWorkouts();
    expect(all.find((w) => w.id === `demo-push-${DEMO_DELOAD_WEEK}`)?.notes).toMatch(/Deload/);
    expect(all.some((w) => w.id === `demo-legs-${DEMO_MISSED_LEGS_WEEK}`)).toBe(false);
  });

  it('logs weigh-ins and food for Progress, with a goal change halfway', async () => {
    const { db } = await demo();
    const w = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM body_weights`);
    const d = await db.getFirstAsync<{ n: number; days: number }>(`SELECT COUNT(*) AS n, COUNT(DISTINCT date) AS days FROM diary_entries`);
    expect(w?.n).toBe(DEMO_WEEKS * 3);
    expect(d).toEqual({ n: DEMO_WEEKS * 10, days: DEMO_WEEKS * 5 });
    const goals = await db.getAllAsync<{ date: string; kcal: number }>(`SELECT date, kcal FROM goal_history ORDER BY date`);
    expect(goals).toEqual([
      { date: '2026-08-03', kcal: 2500 },
      { date: '2026-09-28', kcal: 2900 },
    ]);
    expect(await db.getAllAsync(`SELECT * FROM deleted_rows`)).toEqual([]);
  });

  it('has Health days and waist readings for the Health cards (and none for VO2 max or active calories)', async () => {
    const { db } = await demo();
    const h = await db.getFirstAsync<Record<string, number>>(
      `SELECT COUNT(*) AS days, COUNT(steps) AS steps, COUNT(sleep_min) AS sleep, COUNT(resting_hr) AS hr,
              COUNT(body_fat_pct) AS fat, COUNT(vo2max) AS vo2, COUNT(active_kcal) AS active FROM health_days`,
    );
    expect(h).toEqual({ days: DEMO_WEEKS * 7, steps: DEMO_WEEKS * 7, sleep: DEMO_WEEKS * 7, hr: DEMO_WEEKS * 7, fat: DEMO_WEEKS, vo2: 0, active: 0 });
    expect((await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM body_measurements`))?.n).toBe(DEMO_WEEKS);
  });

  it('round-trips through Replace import', async () => {
    const { db, backup } = await demo();
    const target = createTestDb();
    await migrateDb(target);
    await importBackup(target, parseBackup(JSON.stringify(backup)), 'replace');
    for (const table of ['workouts', 'workout_exercises', 'sets'] as const) {
      const a = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
      const b = await target.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
      expect(b?.n).toBe(a?.n);
    }
  });

  it('matches the committed Maestro fixture', async () => {
    const { backup } = await demo();
    expectMatchesFixture('liftprint-DEMO-backup.json', backup);
  });
});
