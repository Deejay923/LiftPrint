/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { deleteImportedHealthData } from '../health';
import { migrateDb } from '../schema';
import { listWatchSessions, syncWatchSessions, type WatchSessionInput } from '../watchSessions';

const s = (id: string, start: string, mins: number, extra: Partial<WatchSessionInput> = {}): WatchSessionInput => ({
  id,
  startTime: start,
  endTime: new Date(Date.parse(start) + mins * 60_000).toISOString(),
  exerciseType: 0,
  title: null,
  source: 'com.sec.android.app.shealth',
  autoRecorded: false,
  ...extra,
});

describe('watch sessions', () => {
  it('upserts by id, deletes what Health Connect no longer returns, and clears with the imported data', async () => {
    const db = createTestDb();
    await migrateDb(db);
    const a = s('a', '2026-12-10T12:00:00.000Z', 45, { title: 'Sauna' });
    const b = s('b', '2026-12-11T12:00:00.000Z', 20, { exerciseType: 79 });
    expect(await syncWatchSessions(db, '2026-12-01', '2026-12-20', [a, b])).toBe(2);
    expect(await syncWatchSessions(db, '2026-12-01', '2026-12-20', [a, b])).toBe(0);
    // The title changed in Health Connect, and b is gone.
    expect(await syncWatchSessions(db, '2026-12-01', '2026-12-20', [{ ...a, title: 'Sauna 2' }])).toBe(2);
    const rows = await listWatchSessions(db, '2026-12-01', '2026-12-20');
    expect(rows.map((r) => [r.id, r.title])).toEqual([['a', 'Sauna 2']]);
    // Sessions outside the synced window are left alone.
    await syncWatchSessions(db, '2026-12-15', '2026-12-20', []);
    expect(await listWatchSessions(db, '2026-12-01', '2026-12-20')).toHaveLength(1);
    await deleteImportedHealthData(db);
    expect(await listWatchSessions(db, '2026-12-01', '2026-12-20')).toHaveLength(0);
  });
});
