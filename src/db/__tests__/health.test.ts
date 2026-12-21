/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup } from '../backup';
import { deleteWaist, displayWaist, getWaist, listWaist, saveWaist, waistUnitFor } from '../bodymeasurements';
import { importHealthWeights, saveWeighIn } from '../bodyweight';
import { deleteImportedHealthData, healthBounds, healthDays, importedHealthCount, upsertHealthDays } from '../health';
import { migrateDb, SCHEMA_VERSION } from '../schema';
import type { Db } from '../types';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}
const tombstones = (db: Db) => db.getAllAsync<{ tbl: string; key: string }>(`SELECT tbl, key FROM deleted_rows`);

describe('migration to v9', () => {
  it('adds health_days and body_measurements to a v8 database and keeps its data', async () => {
    const db = await freshDb();
    await db.runAsync(`INSERT INTO body_weights (id, date, weight_kg, created_at, updated_at) VALUES ('w', '2026-01-01', 80, 'x', 'x')`);
    await db.execAsync(`DROP TABLE health_days; DROP TABLE body_measurements; PRAGMA user_version = 8;`);
    await migrateDb(db);
    expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(14);
    expect(await db.getAllAsync(`SELECT * FROM health_days`)).toEqual([]);
    expect(await db.getAllAsync(`SELECT * FROM body_measurements`)).toEqual([]);
    expect(await db.getAllAsync(`SELECT date FROM body_weights`)).toEqual([{ date: '2026-01-01' }]);
  });
});

describe('upsertHealthDays', () => {
  it('adds days, then changes only the days whose value changed', async () => {
    const db = await freshDb();
    expect(await upsertHealthDays(db, 'steps', { '2026-12-01': 5000, '2026-12-02': 6000 })).toBe(2);
    expect(await upsertHealthDays(db, 'steps', { '2026-12-01': 5000, '2026-12-02': 6500, '2026-12-03': 100 })).toBe(2);
    const rows = await healthDays(db, '2026-12-01', '2026-12-31');
    expect(rows.map((r) => [r.date, r.steps])).toEqual([
      ['2026-12-01', 5000],
      ['2026-12-02', 6500],
      ['2026-12-03', 100],
    ]);
  });

  it('keeps the fields apart: one row per day, null for what has no data', async () => {
    const db = await freshDb();
    await upsertHealthDays(db, 'steps', { '2026-12-01': 5000 });
    await upsertHealthDays(db, 'sleep_min', { '2026-12-01': 450, '2026-12-02': 400 });
    expect(await healthDays(db, '2026-12-01', '2026-12-02')).toEqual([
      { date: '2026-12-01', steps: 5000, active_kcal: null, resting_hr: null, sleep_min: 450, body_fat_pct: null, vo2max: null, distance_m: null, lean_mass_kg: null, body_water_kg: null, bone_mass_kg: null },
      { date: '2026-12-02', steps: null, active_kcal: null, resting_hr: null, sleep_min: 400, body_fat_pct: null, vo2max: null, distance_m: null, lean_mass_kg: null, body_water_kg: null, bone_mass_kg: null },
    ]);
  });

  it('leaves a day alone when nothing changed (updated_at stays) and ignores bad values', async () => {
    const db = await freshDb();
    await upsertHealthDays(db, 'resting_hr', { '2026-12-01': 55 });
    const before = (await db.getFirstAsync<{ updated_at: string }>(`SELECT updated_at FROM health_days`))!.updated_at;
    expect(await upsertHealthDays(db, 'resting_hr', { '2026-12-01': 55, '2026-12-02': NaN })).toBe(0);
    expect((await db.getFirstAsync<{ updated_at: string }>(`SELECT updated_at FROM health_days`))!.updated_at).toBe(before);
    expect(await upsertHealthDays(db, 'resting_hr', {})).toBe(0);
  });

  it('refuses an unknown field name (it goes into SQL)', async () => {
    const db = await freshDb();
    await expect(upsertHealthDays(db, 'steps; DROP TABLE health_days' as never, { '2026-12-01': 1 })).rejects.toThrow();
  });

  it('reports the first date of each field', async () => {
    const db = await freshDb();
    expect(await healthBounds(db)).toEqual({ steps: null, active_kcal: null, resting_hr: null, sleep_min: null, body_fat_pct: null, vo2max: null, distance_m: null, lean_mass_kg: null });
    await upsertHealthDays(db, 'steps', { '2026-12-05': 1, '2026-12-03': 1 });
    await upsertHealthDays(db, 'vo2max', { '2026-12-04': 45 });
    const b = await healthBounds(db);
    expect(b.steps).toBe('2026-12-03');
    expect(b.vo2max).toBe('2026-12-04');
    expect(b.sleep_min).toBeNull();
  });

  it('writes no tombstone when a health day is deleted, but does for a waist', async () => {
    const db = await freshDb();
    await upsertHealthDays(db, 'steps', { '2026-12-01': 1 });
    await db.runAsync(`DELETE FROM health_days`);
    await saveWaist(db, '2026-12-01', 90, 'cm');
    await deleteWaist(db, '2026-12-01');
    expect(await tombstones(db)).toEqual([{ tbl: 'body_measurements', key: '2026-12-01' }]);
  });
});

describe('waist', () => {
  it('stores cm plus what was typed, one per day', async () => {
    const db = await freshDb();
    await saveWaist(db, '2026-12-01', 34, 'in');
    expect((await getWaist(db, '2026-12-01'))!.waist_cm).toBeCloseTo(86.36, 2);
    await saveWaist(db, '2026-12-01', 33.5, 'in');
    const rows = await listWaist(db);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ waist_input: 33.5, input_unit: 'in' });
    expect(displayWaist(rows[0], 'in')).toBe(33.5);
    expect(displayWaist(rows[0], 'cm')).toBe(85.1);
  });
  it('follows the weight unit', () => {
    expect(waistUnitFor('kg')).toBe('cm');
    expect(waistUnitFor('lb')).toBe('in');
  });
  it('lists a range and deletes', async () => {
    const db = await freshDb();
    await saveWaist(db, '2026-11-01', 90, 'cm');
    await saveWaist(db, '2026-12-01', 89, 'cm');
    expect((await listWaist(db, '2026-12-01')).map((w) => w.date)).toEqual(['2026-12-01']);
    await deleteWaist(db, '2026-12-01');
    expect(await getWaist(db, '2026-12-01')).toBeNull();
  });
});

describe('backup', () => {
  it('round-trips both tables on replace', async () => {
    const a = await freshDb();
    await upsertHealthDays(a, 'steps', { '2026-12-01': 5000 });
    await saveWaist(a, '2026-12-01', 90, 'cm');
    const backup = parseBackup(JSON.stringify(await exportBackup(a)));
    const b = await freshDb();
    await importBackup(b, backup, 'replace');
    expect((await healthDays(b, '2026-12-01', '2026-12-01'))[0].steps).toBe(5000);
    expect((await getWaist(b, '2026-12-01'))!.waist_cm).toBe(90);
  });

  it('merges by updated_at: the newer row wins, other days are kept', async () => {
    const a = await freshDb();
    await upsertHealthDays(a, 'steps', { '2026-12-01': 5000, '2026-12-02': 7000 });
    await saveWaist(a, '2026-12-01', 90, 'cm');
    const backup = parseBackup(JSON.stringify(await exportBackup(a)));
    const b = await freshDb();
    await upsertHealthDays(b, 'steps', { '2026-12-01': 1000, '2026-12-03': 3000 });
    // Make b's day older than the backup's, and its waist newer.
    await b.runAsync(`UPDATE health_days SET updated_at = '2000-01-01T00:00:00.000Z' WHERE date = '2026-12-01'`);
    await saveWaist(b, '2026-12-01', 80, 'cm');
    await b.runAsync(`UPDATE body_measurements SET updated_at = '2999-01-01T00:00:00.000Z'`);
    await importBackup(b, backup, 'merge');
    const days = await healthDays(b, '2026-12-01', '2026-12-31');
    expect(days.map((d) => [d.date, d.steps])).toEqual([
      ['2026-12-01', 5000],
      ['2026-12-02', 7000],
      ['2026-12-03', 3000],
    ]);
    expect((await getWaist(b, '2026-12-01'))!.waist_cm).toBe(80);
  });

  it('a waist deleted here is not brought back by an older backup', async () => {
    const a = await freshDb();
    await saveWaist(a, '2026-12-01', 90, 'cm');
    const backup = parseBackup(JSON.stringify(await exportBackup(a)));
    await deleteWaist(a, '2026-12-01');
    await importBackup(a, backup, 'merge');
    expect(await getWaist(a, '2026-12-01')).toBeNull();
  });

  it('an older backup without the new tables still imports', async () => {
    const a = await freshDb();
    const backup = parseBackup(JSON.stringify(await exportBackup(a)));
    delete backup.tables.health_days;
    delete backup.tables.body_measurements;
    backup.schemaVersion = 8;
    await expect(importBackup(a, backup, 'replace')).resolves.toBeDefined();
  });
});

describe('deleteImportedHealthData', () => {
  it('deletes the daily values and imported weigh-ins, and keeps what was entered in the app', async () => {
    const db = await freshDb();
    await upsertHealthDays(db, 'steps', { '2026-12-01': 5000, '2026-12-02': 6000 });
    await importHealthWeights(db, [{ kg: 80, time: '2026-12-01T08:00:00.000Z' }]);
    await saveWeighIn(db, '2026-12-05', 79, 79, 'kg');
    await saveWaist(db, '2026-12-05', 85, 'cm');
    expect(await importedHealthCount(db)).toEqual({ days: 2, weighIns: 1 });

    await deleteImportedHealthData(db);

    expect(await importedHealthCount(db)).toEqual({ days: 0, weighIns: 0 });
    expect(await db.getAllAsync(`SELECT date, source FROM body_weights`)).toEqual([{ date: '2026-12-05', source: 'app' }]);
    expect(await listWaist(db)).toHaveLength(1);
  });
});
