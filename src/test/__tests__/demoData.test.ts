/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { importBackup, parseBackup } from '@/db/backup';
import { exerciseHistory, workoutCountsByMonth } from '@/db/history';
import { migrateDb } from '@/db/schema';
import { bestsFor } from '@/lib/prs';
import { buildDemoBackup, DEMO_DELOAD_WEEK, DEMO_MISSED_LEGS_WEEK, DEMO_WEEKS, demoWorkouts } from '@/test/demoData';
import { createTestDb } from '@/test/nodeDb';

/**
 * The backup the Maestro flow history-demo.yaml imports (scripts/push-demo-backup.sh copies it to
 * the emulator). Regenerate after a schema or seed change with:
 *   UPDATE_DEMO_FIXTURE=1 npx jest src/test/__tests__/demoData.test.ts
 */
// Node built-ins via require, like src/test/nodeDb.ts (the app's tsconfig has no Node types).
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs') as {
  existsSync(p: string): boolean;
  mkdirSync(p: string, o: { recursive: boolean }): void;
  readFileSync(p: string, enc: 'utf8'): string;
  writeFileSync(p: string, data: string): void;
};
const path = require('node:path') as { join(...p: string[]): string; dirname(p: string): string };
/* eslint-enable @typescript-eslint/no-require-imports */
// Jest runs from the project root.
const FIXTURE = path.join(process.cwd(), '.maestro', 'fixtures', 'liftprint-DEMO-backup.json');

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
    const text = JSON.stringify(backup, null, 1) + '\n';
    if (process.env.UPDATE_DEMO_FIXTURE === '1' || !fs.existsSync(FIXTURE)) {
      fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
      fs.writeFileSync(FIXTURE, text);
    }
    expect(fs.readFileSync(FIXTURE, 'utf8')).toBe(text);
  });
});
