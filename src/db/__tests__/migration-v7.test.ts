/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup } from '../backup';
import { entriesUsingFood, getFood, reapplyFoodToEntries, updateFood } from '../foods';
import { migrateDb, SCHEMA_VERSION } from '../schema';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const T = '2026-01-01T00:00:00.000Z';
const OLD_SERVINGS = JSON.stringify([{ label: '1 cup', amount: 40 }, { label: '1 scoop', amount: 30 }]);

/** A database as the v6 app left it: id-less servings, position keys, no v7 columns. */
async function v6Db() {
  const db = createTestDb();
  await migrateDb(db);
  await db.execAsync(`
    DROP INDEX idx_foods_barcode_norm;
    DROP INDEX idx_foods_source;
    ALTER TABLE foods DROP COLUMN edited;
    ALTER TABLE foods DROP COLUMN barcode_norm;
    PRAGMA user_version = 6;
  `);
  await db.runAsync(
    `INSERT INTO foods (id, source, barcode, name, base, kcal, servings, last_unit, created_at, updated_at)
     VALUES ('f', 'custom', '0012345678905', 'Oats', 'g', 380, ?, 's:1', ?, ?)`,
    OLD_SERVINGS, T, T,
  );
  const entry = (id: string, unit: string, foodId: string | null) =>
    db.runAsync(
      `INSERT INTO diary_entries (id, date, meal, food_id, name, quantity, unit, unit_label, amount, kcal, created_at, updated_at)
       VALUES (?, '2026-01-01', 'breakfast', ?, 'Oats', 1, ?, 'x', 30, 114, ?, ?)`,
      id, foodId, unit, T, T,
    );
  await entry('e0', 's:0', 'f');
  await entry('e1', 's:1', 'f');
  await entry('eg', 'g', 'f');
  await entry('gone', 's:1', null);
  return db;
}

const units = async (db: Awaited<ReturnType<typeof v6Db>>) =>
  Object.fromEntries((await db.getAllAsync<{ id: string; unit: string }>(`SELECT id, unit FROM diary_entries`)).map((r) => [r.id, r.unit]));

describe('migration v6 → v7', () => {
  it('gives servings legacy ids and converts entry keys, leaving numbers alone', async () => {
    const db = await v6Db();
    await migrateDb(db);
    expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(SCHEMA_VERSION);
    expect((await getFood(db, 'f'))!.servings).toEqual([
      { id: 'l0', label: '1 cup', amount: 40 },
      { id: 'l1', label: '1 scoop', amount: 30 },
    ]);
    expect(await units(db)).toEqual({ e0: 's:l0', e1: 's:l1', eg: 'g', gone: 's:1' });
    expect(await db.getFirstAsync(`SELECT last_unit, updated_at, barcode_norm, edited FROM foods`)).toEqual({
      last_unit: 's:l1', updated_at: T, barcode_norm: '12345678905', edited: 0,
    });
    expect(await db.getFirstAsync(`SELECT kcal, amount, updated_at FROM diary_entries WHERE id = 'e1'`)).toEqual({ kcal: 114, amount: 30, updated_at: T });
  });

  it('is idempotent', async () => {
    const db = await v6Db();
    await migrateDb(db);
    const before = await exportBackup(db);
    await db.execAsync('PRAGMA user_version = 6');
    await migrateDb(db);
    expect((await exportBackup(db)).tables).toEqual(before.tables);
  });

  it('REGRESSION: removing a serving no longer remaps entries onto another one', async () => {
    const db = await v6Db();
    await migrateDb(db);
    const f = (await getFood(db, 'f'))!;
    // Drop serving 0 (the cup): the scoop moves to position 0 but keeps its id.
    await updateFood(db, 'f', { ...f, servings: [f.servings[1]] });
    expect(await entriesUsingFood(db, 'f')).toMatchObject({ count: 3 });
    expect(await reapplyFoodToEntries(db, 'f')).toEqual({ updated: 2, skipped: 1 });
    const e1 = await db.getFirstAsync<{ amount: number; unit_label: string }>(`SELECT amount, unit_label FROM diary_entries WHERE id = 'e1'`);
    expect(e1).toEqual({ amount: 30, unit_label: '1 scoop' });
    expect(await db.getFirstAsync(`SELECT amount FROM diary_entries WHERE id = 'e0'`)).toEqual({ amount: 30 }); // kept: its serving is gone
  });

  it('converts a v6 backup on import, in both modes', async () => {
    const src = await v6Db();
    const backup = parseBackup(JSON.stringify({ ...(await exportBackup(src)), schemaVersion: 6 }));
    const replaced = createTestDb();
    await migrateDb(replaced);
    await importBackup(replaced, backup, 'replace');
    expect(await units(replaced)).toEqual({ e0: 's:l0', e1: 's:l1', eg: 'g', gone: 's:1' });
    expect((await getFood(replaced, 'f'))!.servings.map((s) => s.id)).toEqual(['l0', 'l1']);

    const merged = createTestDb();
    await migrateDb(merged);
    await importBackup(merged, backup, 'merge');
    expect(await units(merged)).toEqual({ e0: 's:l0', e1: 's:l1', eg: 'g', gone: 's:1' });
  });
});
