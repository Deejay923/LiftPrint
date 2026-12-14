/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { importBackup, parseBackup } from '@/db/backup';
import { findByBarcode } from '@/db/foods';
import { exerciseHistory } from '@/db/history';
import { getRoutine, listRoutines } from '@/db/routines';
import { migrateDb } from '@/db/schema';
import { loadSettings } from '@/db/settings';
import { expectMatchesFixture } from '@/test/fixtureFile';
import { createTestDb } from '@/test/nodeDb';
import { buildSeedBackup, SEED_FOOD_BARCODE } from '@/test/seedData';

/**
 * The SEED backup Maestro flows import instead of tapping data in (subflows/seed.yaml). Regenerate
 * after a schema or seed change with:  UPDATE_FIXTURES=1 npx jest src/test
 */

// Rows saved through the app get random ids: number them so the committed fixture is stable.
let mockNextId = 0;
jest.mock('@/lib/id', () => ({ newId: () => `seed-id-${++mockNextId}` }));

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date('2026-12-01T00:00:00.000Z'),
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
});
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  mockNextId = 0;
});

/** The seed, imported with Replace into a fresh database, as the flows do on the emulator. */
async function imported() {
  const backup = await buildSeedBackup(createTestDb());
  const db = createTestDb();
  await migrateDb(db);
  await importBackup(db, parseBackup(JSON.stringify(backup)), 'replace');
  return { db, backup };
}

describe('seed backup', () => {
  it('is onboarded in lb, so flows land on Today', async () => {
    const { db } = await imported();
    const s = await loadSettings(db);
    expect(s.onboarded).toBe(true);
    expect(s.unit).toBe('lb');
  });

  it('has one finished workout: bench 135 lb × 10', async () => {
    const { db } = await imported();
    const workouts = await db.getAllAsync<{ status: string }>(`SELECT status FROM workouts`);
    expect(workouts).toEqual([{ status: 'done' }]);
    const bench = await exerciseHistory(db, seedExerciseId('barbell-bench-press'));
    expect(bench.map((s) => [s.weight_input, s.input_unit, s.reps])).toEqual([[135, 'lb', 10]]);
  });

  it('has the Chest routine with Heavy compound bench (4 sets)', async () => {
    const { db } = await imported();
    const list = await listRoutines(db);
    expect(list.map((r) => r.routine.name)).toEqual(['Chest']);
    const full = await getRoutine(db, list[0].routine.id);
    expect(full?.exercises).toHaveLength(1);
    expect(full?.exercises[0].sets).toHaveLength(4);
  });

  it('has the Zebra bar, found by its barcode, with both servings', async () => {
    const { db } = await imported();
    const food = await findByBarcode(db, SEED_FOOD_BARCODE);
    expect(food?.name).toBe('Zebra bar');
    expect(food?.kcal).toBe(400);
    expect(food?.servings.map((s) => [s.label, s.amount])).toEqual([['1 bar', 50], ['2 bars', 100]]);
  });

  it('matches the committed Maestro fixture', async () => {
    const backup = await buildSeedBackup(createTestDb());
    expectMatchesFixture('liftprint-SEED-backup.json', backup);
  });
});
