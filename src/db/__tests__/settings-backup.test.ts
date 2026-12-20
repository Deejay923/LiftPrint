/**
 * @jest-environment node
 */
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup, type Backup } from '../backup';
import { migrateDb, SCHEMA_VERSION } from '../schema';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../settings';
import { getActiveWorkout, startWorkout } from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-02-01T00:00:00.000Z';

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

describe('settings edge cases', () => {
  it('falls back to the default when a stored value is corrupt', async () => {
    const db = await freshDb();
    await db.runAsync(`INSERT INTO settings (key, value, updated_at) VALUES ('kcalGoal', '{not json', ?)`, T1);
    const s = await loadSettings(db);
    expect(s.kcalGoal).toBe(DEFAULT_SETTINGS.kcalGoal);
  });

  it('ignores unknown keys when loading and saving', async () => {
    const db = await freshDb();
    await saveSettings(db, { bogus: 1 } as never);
    const row = await db.getFirstAsync(`SELECT * FROM settings WHERE key = 'bogus'`);
    expect(row).toBeNull();
    expect(await loadSettings(db)).not.toHaveProperty('seedVersion');
  });

  it('persists nested values like the body profile', async () => {
    const db = await freshDb();
    const profile = { sex: 'female' as const, age: 28, heightCm: 165, weightKg: 60, activity: 'active' as const, goal: 'gain' as const };
    await saveSettings(db, { profile, onboarded: true });
    const s = await loadSettings(db);
    expect(s.profile).toEqual(profile);
    expect(s.onboarded).toBe(true);
  });

  it('defaults the dark style to black and round-trips navy', async () => {
    const db = await freshDb();
    expect((await loadSettings(db)).darkStyle).toBe('black');
    await saveSettings(db, { darkStyle: 'navy' });
    expect((await loadSettings(db)).darkStyle).toBe('navy');
  });

  it('overwrites a setting on repeated saves', async () => {
    const db = await freshDb();
    await saveSettings(db, { unit: 'kg' });
    await saveSettings(db, { unit: 'lb' });
    expect((await loadSettings(db)).unit).toBe('lb');
    const n = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM settings WHERE key = 'unit'`);
    expect(n?.n).toBe(1);
  });
});

function backupWith(tables: Backup['tables']): Backup {
  return { app: 'fitness-app', schemaVersion: SCHEMA_VERSION, exportedAt: T1, tables };
}

describe('backup safety', () => {
  it('changes nothing when an import fails half way (replace mode)', async () => {
    const db = await freshDb();
    await saveSettings(db, { kcalGoal: 2600 });
    const before = await exportBackup(db);

    // A set that points at a workout exercise that doesn't exist: violates a foreign key.
    const bad = backupWith({
      settings: [{ key: 'kcalGoal', value: '1800', updated_at: T2 }],
      sets: [{ id: 's', workout_exercise_id: 'missing', position: 0, created_at: T1, updated_at: T1 }],
    });
    await expect(importBackup(db, bad, 'replace')).rejects.toThrow();

    const after = await exportBackup(db);
    expect(after.tables).toEqual(before.tables);
    expect((await loadSettings(db)).kcalGoal).toBe(2600);
  });

  it('drops columns the current schema does not know about', async () => {
    const db = await freshDb();
    const b = backupWith({
      body_weights: [
        { id: 'b1', date: '2026-01-01', weight_kg: 80, source: 'app', created_at: T1, updated_at: T1, mood: 'great' },
      ],
    });
    await importBackup(db, b, 'merge');
    const row = await db.getFirstAsync<{ weight_kg: number }>(`SELECT weight_kg FROM body_weights WHERE id = 'b1'`);
    expect(row?.weight_kg).toBe(80);
  });

  it('merges body weights by date, keeping the newer entry', async () => {
    const db = await freshDb();
    await db.runAsync(
      `INSERT INTO body_weights (id, date, weight_kg, created_at, updated_at) VALUES ('local', '2026-01-01', 80, ?, ?)`,
      T1, T1,
    );
    const b = backupWith({
      body_weights: [{ id: 'other-phone', date: '2026-01-01', weight_kg: 79.5, created_at: T2, updated_at: T2 }],
    });
    await importBackup(db, b, 'merge');
    const rows = await db.getAllAsync<{ weight_kg: number }>(`SELECT weight_kg FROM body_weights`);
    expect(rows).toEqual([{ weight_kg: 79.5 }]);
  });

  it('merges settings with newest edit winning', async () => {
    const db = await freshDb();
    await db.runAsync(
      `INSERT INTO settings (key, value, updated_at) VALUES ('unit', '"kg"', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      T2,
    );
    await importBackup(db, backupWith({ settings: [{ key: 'unit', value: '"lb"', updated_at: T1 }] }), 'merge');
    expect((await loadSettings(db)).unit).toBe('kg');
  });

  it('refuses to import while a workout is in progress, and changes nothing', async () => {
    const db = await freshDb();
    await saveSettings(db, { unit: 'lb' });
    await startWorkout(db);
    const backup = await exportBackup(db);
    for (const mode of ['replace', 'merge'] as const) {
      await expect(importBackup(db, backup, mode)).rejects.toThrow('workout in progress');
    }
    expect(await getActiveWorkout(db)).not.toBeNull();
  });

  it('imports a backup that holds an in-progress workout once none is active here', async () => {
    const source = await freshDb();
    await startWorkout(source);
    const backup = await exportBackup(source);
    const db = await freshDb();
    await importBackup(db, backup, 'merge');
    expect(await getActiveWorkout(db)).not.toBeNull();
  });

  it('accepts a backup with missing tables', async () => {
    const db = await freshDb();
    const res = await importBackup(db, backupWith({}), 'merge');
    expect(res.rows).toBe(0);
  });

  it('round-trips through JSON text (what the share sheet actually saves)', async () => {
    const db = await freshDb();
    await saveSettings(db, { unit: 'kg', profile: null });
    const text = JSON.stringify(await exportBackup(db));
    const parsed = parseBackup(text);
    expect(parsed.schemaVersion).toBe(SCHEMA_VERSION);
    expect(parsed.tables.exercises?.length).toBeGreaterThan(0);
  });

  it('rejects malformed backups with a helpful message', () => {
    expect(() => parseBackup(JSON.stringify({ app: 'fitness-app', schemaVersion: 1 }))).toThrow(
      "isn't a backup from this app",
    );
    // Missing or nonsense version: not "from a newer version", just not a valid backup.
    expect(() => parseBackup(JSON.stringify({ app: 'fitness-app', tables: {} }))).toThrow(
      "isn't a backup from this app",
    );
    expect(() => parseBackup(JSON.stringify({ app: 'fitness-app', schemaVersion: '1', tables: {} }))).toThrow(
      "isn't a backup from this app",
    );
    expect(() => parseBackup(JSON.stringify({ app: 'fitness-app', schemaVersion: 99, tables: {} }))).toThrow(
      /newer version/,
    );
  });
});

it('keeps hidden health cards through a backup, and starts with none hidden', async () => {
  const db = await freshDb();
  expect((await loadSettings(db)).healthHidden).toEqual([]);
  await saveSettings(db, { healthHidden: ['vo2max', 'weight'] });
  const other = await freshDb();
  await importBackup(other, parseBackup(JSON.stringify(await exportBackup(db))), 'replace');
  expect((await loadSettings(other)).healthHidden).toEqual(['vo2max', 'weight']);
});
