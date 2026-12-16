/**
 * @jest-environment node
 */
import { saveWeighIn } from '@/db/bodyweight';
import { upsertHealthDays } from '@/db/health';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { createTestDb } from '@/test/nodeDb';

import { firstHealthDate, loadHealthHub } from '../healthHub';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

let db: Db;
beforeEach(async () => {
  db = createTestDb();
  await migrateDb(db);
});

it('gives the week, and the latest reading on or before the day', async () => {
  await upsertHealthDays(db, 'steps', { '2026-11-01': 100, '2026-11-09': 900, '2026-11-12': 1200 });
  await upsertHealthDays(db, 'body_fat_pct', { '2026-11-02': 18, '2026-11-09': 17.5, '2026-11-16': 17 });
  await saveWeighIn(db, '2026-10-20', 80, 80, 'kg');
  const data = await loadHealthHub(db, '2026-11-12');
  expect(data.week.map((r) => r.date)).toEqual(['2026-11-09', '2026-11-12']);
  expect(data.latest.body_fat_pct).toEqual({ date: '2026-11-09', value: 17.5 });
  expect(data.latest.weight).toEqual({ date: '2026-10-20', value: 80 });
  expect(data.latest.vo2max).toBeNull();
  expect(data.weighIns).toEqual([]);
  expect(firstHealthDate(data)).toBe('2026-10-20');
});

it('has no first date with nothing stored', async () => {
  expect(firstHealthDate(await loadHealthHub(db, '2026-11-12'))).toBeNull();
});
