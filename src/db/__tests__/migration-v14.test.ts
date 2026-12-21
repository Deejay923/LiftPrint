/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { createCustomExercise, getExercise, updateExercisePrefs } from '../exercises';
import { migrateDb, SCHEMA_VERSION, TABLES } from '../schema';
import type { Db } from '../types';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

/** A database as the v13 app left it: a custom exercise and an edited seed, no v14 columns. */
async function v13Db() {
  const db = createTestDb();
  await migrateDb(db);
  const custom = await createCustomExercise(db, {
    name: 'Kneeling Cable Row',
    primary_muscle: 'upper_back',
    equipment: 'cable',
    log_type: 'weight_reps',
    load_type: 'total',
    is_compound: true,
    is_unilateral: false,
  });
  await updateExercisePrefs(db, custom.id, { setup_note: 'Pad on 3' });
  await updateExercisePrefs(db, seedExerciseId('seated-cable-row'), { setup_note: 'Seat 4', weaker_side: 'L' });
  await db.execAsync(`
    ALTER TABLE exercises DROP COLUMN movement_id;
    ALTER TABLE exercises DROP COLUMN axis_values;
    PRAGMA user_version = 13;
  `);
  return { db, customId: custom.id };
}

async function dump(db: Db) {
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const t of [...TABLES, 'deleted_rows']) out[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
  return out;
}

const version = async (db: Db) => (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!.user_version;
const columns = async (db: Db) => (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(exercises)`)).map((c) => c.name);

describe('migration v13 → v14', () => {
  it('adds movement_id and axis_values and keeps every row and value, with both empty', async () => {
    const { db, customId } = await v13Db();
    expect(await columns(db)).not.toContain('movement_id');
    const before = await dump(db);
    await migrateDb(db);
    expect(SCHEMA_VERSION).toBe(14);
    expect(await version(db)).toBe(14);
    expect(await columns(db)).toEqual(expect.arrayContaining(['movement_id', 'axis_values']));
    const after = await dump(db);
    expect(after).toEqual({ ...before, exercises: before.exercises.map((r) => ({ ...r, movement_id: null, axis_values: null })) });
    // No backfill: nothing is guessed from a name, the custom stays unjoined.
    const custom = await getExercise(db, customId);
    expect(custom).toMatchObject({ name: 'Kneeling Cable Row', setup_note: 'Pad on 3', movement_id: null, axis_values: null });
  });

  it('running it again is a no-op', async () => {
    const { db } = await v13Db();
    await migrateDb(db);
    const once = await dump(db);
    await migrateDb(db);
    expect(await dump(db)).toEqual(once);
  });

  it('migrates cleanly after a launch that added the columns but crashed before saving the version', async () => {
    const { db } = await v13Db();
    await db.execAsync(`ALTER TABLE exercises ADD COLUMN movement_id TEXT; ALTER TABLE exercises ADD COLUMN axis_values TEXT;`);
    const before = await dump(db);
    await migrateDb(db);
    expect(await version(db)).toBe(14);
    expect(await dump(db)).toEqual(before);
  });

  it('a crash after only the first column was added still finishes', async () => {
    const { db } = await v13Db();
    await db.execAsync(`ALTER TABLE exercises ADD COLUMN movement_id TEXT;`);
    await migrateDb(db);
    expect(await version(db)).toBe(14);
    expect(await columns(db)).toEqual(expect.arrayContaining(['movement_id', 'axis_values']));
  });
});
