/**
 * @jest-environment node
 */
import { healthDays } from '@/db/health';
import { migrateDb } from '@/db/schema';
import { createTestDb } from '@/test/nodeDb';

import * as hc from '../healthConnect';
import { syncHealthType } from '../syncHealth';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('../healthConnect', () => ({
  readWeightHistory: jest.fn(),
  readDailyAggregates: jest.fn(),
  readSleepSessions: jest.fn(),
  readBodyFat: jest.fn(),
  readVo2Max: jest.fn(),
}));

const m = hc as jest.Mocked<typeof hc>;
const NOW = new Date(2026, 11, 14, 12, 0); // local noon, 14 Dec 2026
const at = (d: number, h: number, mi = 0) => new Date(2026, 11, d, h, mi).toISOString();

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

beforeEach(() => jest.resetAllMocks());

it('stores aggregates under the right column, asking the full range or the last 7 days', async () => {
  const db = await freshDb();
  m.readDailyAggregates.mockResolvedValue({ '2026-12-13': 9000 });
  expect(await syncHealthType(db, 'Steps', true, NOW)).toBe(1);
  expect(m.readDailyAggregates).toHaveBeenLastCalledWith('Steps', '2010-01-01', '2026-12-14');
  await syncHealthType(db, 'RestingHeartRate', false, NOW);
  expect(m.readDailyAggregates).toHaveBeenLastCalledWith('RestingHeartRate', '2026-12-07', '2026-12-14');
  expect((await healthDays(db, '2026-12-01', '2026-12-31'))[0]).toMatchObject({ date: '2026-12-13', steps: 9000, resting_hr: 9000, sleep_min: null });
});

it('stores sleep on the wake date', async () => {
  const db = await freshDb();
  m.readSleepSessions.mockResolvedValue([{ startTime: at(12, 23), endTime: at(13, 7) }]);
  await syncHealthType(db, 'SleepSession', false, NOW);
  expect((await healthDays(db, '2026-12-01', '2026-12-31')).map((r) => [r.date, r.sleep_min])).toEqual([['2026-12-13', 480]]);
});

it('recent sleep reads from the evening before the window, and stores only wake dates inside it', async () => {
  const db = await freshDb();
  m.readSleepSessions.mockResolvedValue([
    { startTime: at(5, 23), endTime: at(6, 7) }, // wakes the day before the window: not stored
    { startTime: at(6, 23), endTime: at(7, 7) }, // began before the window, wakes on its first day
    { startTime: at(7, 14), endTime: at(7, 15) }, // a nap that day
  ]);
  await syncHealthType(db, 'SleepSession', false, NOW);
  expect(m.readSleepSessions.mock.calls[0][0]).toEqual(new Date(2026, 11, 6));
  expect((await healthDays(db, '2026-12-01', '2026-12-31')).map((r) => [r.date, r.sleep_min])).toEqual([['2026-12-07', 540]]);
});

it('stores the latest body fat and VO2 max reading of each day', async () => {
  const db = await freshDb();
  m.readBodyFat.mockResolvedValue([
    { value: 20, time: at(13, 8) },
    { value: 19.5, time: at(13, 20) },
  ]);
  m.readVo2Max.mockResolvedValue([{ value: 44, time: at(13, 9) }]);
  await syncHealthType(db, 'BodyFat', true, NOW);
  await syncHealthType(db, 'Vo2Max', true, NOW);
  expect((await healthDays(db, '2026-12-13', '2026-12-13'))[0]).toMatchObject({ body_fat_pct: 19.5, vo2max: 44 });
});

it('imports weight into body_weights, not health_days', async () => {
  const db = await freshDb();
  m.readWeightHistory.mockResolvedValue([{ kg: 80, time: at(13, 8) }]);
  expect(await syncHealthType(db, 'Weight', true, NOW)).toBe(1);
  expect(await db.getAllAsync(`SELECT date, weight_kg FROM body_weights`)).toEqual([{ date: '2026-12-13', weight_kg: 80 }]);
  expect(await healthDays(db, '2026-01-01', '2026-12-31')).toEqual([]);
});

it('returns null, storing nothing, when Health Connect cannot be read', async () => {
  const db = await freshDb();
  m.readDailyAggregates.mockResolvedValue(null);
  m.readSleepSessions.mockResolvedValue(null);
  m.readBodyFat.mockResolvedValue(null);
  m.readVo2Max.mockResolvedValue(null);
  m.readWeightHistory.mockResolvedValue(null);
  for (const t of ['Steps', 'SleepSession', 'BodyFat', 'Vo2Max', 'Weight'] as const) {
    expect(await syncHealthType(db, t, true, NOW)).toBeNull();
  }
  expect(await healthDays(db, '2000-01-01', '2999-01-01')).toEqual([]);
});
