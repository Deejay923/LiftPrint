/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup } from '../backup';
import { migrateDb } from '../schema';
import { loadSettings, saveSettings } from '../settings';
import { runInTransaction } from '../tx';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

describe('runInTransaction', () => {
  it('serializes concurrent replace imports and settings writes without constraint errors', async () => {
    const db = await freshDb();
    await saveSettings(db, { onboarded: true, kcalGoal: 2200 });
    const backup = await exportBackup(db);

    await Promise.all([
      importBackup(db, backup, 'replace'),
      importBackup(db, backup, 'replace'),
      saveSettings(db, { kcalGoal: 2400 }),
    ]);

    const settings = await loadSettings(db);
    expect(settings.onboarded).toBe(true);
    expect([2200, 2400]).toContain(settings.kcalGoal);
  });

  it('runs overlapping transactions strictly one at a time', async () => {
    const db = await freshDb();
    const order: string[] = [];

    const first = runInTransaction(db, async () => {
      order.push('a-start');
      await Promise.resolve();
      await Promise.resolve();
      order.push('a-end');
    });
    const second = runInTransaction(db, async () => {
      order.push('b-start');
      await Promise.resolve();
      order.push('b-end');
    });

    await Promise.all([first, second]);
    expect(order).toEqual(['a-start', 'a-end', 'b-start', 'b-end']);
  });

  it('rolls back a failing transaction without blocking or poisoning later ones', async () => {
    const db = await freshDb();
    await saveSettings(db, { kcalGoal: 2200 });

    const failing = runInTransaction(db, async () => {
      await db.runAsync(
        `INSERT INTO settings (key, value, updated_at) VALUES ('kcalGoal', '1500', '2026-01-01T00:00:00.000Z')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      );
      throw new Error('boom');
    });
    const following = runInTransaction(db, async () => {
      await db.runAsync(
        `INSERT INTO settings (key, value, updated_at) VALUES ('unit', '"kg"', '2026-01-01T00:00:00.000Z')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      );
    });

    await expect(failing).rejects.toThrow('boom');
    await following;

    const settings = await loadSettings(db);
    expect(settings.kcalGoal).toBe(2200);
    expect(settings.unit).toBe('kg');
  });

  it('regression guard: foreign keys remain enforced inside the transaction', async () => {
    const db = await freshDb();

    await expect(
      runInTransaction(db, async () => {
        await db.runAsync(
          `INSERT INTO sets (id, workout_exercise_id, position, created_at, updated_at)
           VALUES ('bad-set', 'missing-we', 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
        );
      }),
    ).rejects.toThrow(/FOREIGN KEY/i);

    const row = await db.getFirstAsync(`SELECT id FROM sets WHERE id = 'bad-set'`);
    expect(row).toBeNull();
  });
});
