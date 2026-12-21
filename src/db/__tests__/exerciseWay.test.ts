/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { customWay, movementView } from '@/lib/movementView';
import { createTestDb } from '@/test/nodeDb';

import {
  createCustomExercise,
  DuplicateWayError,
  getExercise,
  listExercises,
  listJoinedCustoms,
  resolveExerciseWay,
  setExerciseWay,
  WayError,
  type NewCustomExercise,
} from '../exercises';
import { migrateDb } from '../schema';
import type { Db } from '../types';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

let db: Db;
beforeEach(async () => {
  db = createTestDb();
  await migrateDb(db);
});

const input = (over: Partial<NewCustomExercise> = {}): NewCustomExercise => ({
  name: 'Kneeling Cable Row',
  primary_muscle: 'upper_back',
  equipment: 'cable',
  log_type: 'weight_reps',
  load_type: 'total',
  is_compound: true,
  is_unilateral: false,
  ...over,
});

const KNEELING = { movementId: 'row', values: { equipment: 'Cable', style: 'Kneeling' } };
const SEATED_VALUES = { equipment: 'Cable', style: 'Seated', arms: 'Both arms', grip: 'Close' };

async function rejection(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('expected a rejection');
}

describe('createCustomExercise with a way', () => {
  it('stores the movement id and the values, and the view picks it up', async () => {
    const ex = await createCustomExercise(db, input({ way: KNEELING }));
    expect(ex.movement_id).toBe('row');
    expect(JSON.parse(ex.axis_values!)).toEqual({ equipment: 'Cable', style: 'Kneeling' });
    expect(customWay(ex)).toEqual(KNEELING);
    const view = movementView(await listExercises(db));
    expect(view.wayOf(ex.id)!.way.label).toBe('Cable · Kneeling');
  });

  it('without a way it stays unjoined', async () => {
    const ex = await createCustomExercise(db, input());
    expect(ex).toMatchObject({ movement_id: null, axis_values: null });
    expect(await listJoinedCustoms(db)).toEqual([]);
  });

  it('cleans typed values: trimmed, spaces collapsed, an existing spelling reused, unknown axes dropped', async () => {
    const ex = await createCustomExercise(db, input({ way: { movementId: 'row', values: { equipment: '  cable ', style: ' half   kneeling', colour: 'Red', grip: '' } } }));
    expect(JSON.parse(ex.axis_values!)).toEqual({ equipment: 'Cable', style: 'half kneeling' });
  });

  it('refuses a seed combination and names the seed (absent axes compared as the chooser shows them)', async () => {
    const e = await rejection(createCustomExercise(db, input({ way: { movementId: 'row', values: { ...SEATED_VALUES, style: 'SEATED' } } })));
    expect(e).toBeInstanceOf(DuplicateWayError);
    expect((e as DuplicateWayError).existing).toEqual({ id: seedExerciseId('seated-cable-row'), name: 'Seated Row (Cable)' });
    expect((e as DuplicateWayError).message).toBe("That's Seated Row (Cable), already in the list.");
    // Incline press: no angle means Incline, so this is the dumbbell incline press.
    const incline = await rejection(createCustomExercise(db, input({ name: 'My Incline', way: { movementId: 'incline-press', values: { equipment: 'Dumbbell' } } })));
    expect((incline as DuplicateWayError).existing.id).toBe(seedExerciseId('incline-dumbbell-press'));
    // Nothing was written.
    expect((await listExercises(db)).filter((x) => x.is_custom)).toEqual([]);
  });

  it('refuses the same combination as another custom, case ignored, but not an archived one', async () => {
    const first = await createCustomExercise(db, input({ way: KNEELING }));
    const e = await rejection(createCustomExercise(db, input({ name: 'Other Row', way: { movementId: 'row', values: { equipment: 'cable', style: 'KNEELING' } } })));
    expect((e as DuplicateWayError).existing).toEqual({ id: first.id, name: 'Kneeling Cable Row' });
    await db.runAsync(`UPDATE exercises SET archived = 1 WHERE id = ?`, first.id);
    const second = await createCustomExercise(db, input({ name: 'Other Row', way: { movementId: 'row', values: { equipment: 'cable', style: 'kneeling' } } }));
    expect(second.movement_id).toBe('row');
  });

  it('an unknown movement or an over-long typed value is a WayError (not a duplicate), and nothing is written', async () => {
    const gone = await rejection(createCustomExercise(db, input({ way: { movementId: 'no-such-movement', values: {} } })));
    expect(gone).toBeInstanceOf(WayError);
    expect(gone).not.toBeInstanceOf(DuplicateWayError);
    const long = await rejection(createCustomExercise(db, input({ way: { movementId: 'row', values: { style: 'x'.repeat(31) } } })));
    expect(long).toBeInstanceOf(WayError);
    expect((long as Error).message).toBe('Keep each choice to 30 characters.');
    // A duplicate is a WayError too, so screens route every way problem to the movement section.
    expect(await rejection(createCustomExercise(db, input({ way: { movementId: 'row', values: SEATED_VALUES } })))).toBeInstanceOf(WayError);
    expect((await listExercises(db)).filter((x) => x.is_custom)).toEqual([]);
  });

  it('a second custom reuses the first one\'s typed spelling', async () => {
    await createCustomExercise(db, input({ way: KNEELING }));
    const ex = await createCustomExercise(db, input({ name: 'Kneeling DB Row', way: { movementId: 'row', values: { equipment: 'Dumbbell', style: 'kneeling' } } }));
    expect(JSON.parse(ex.axis_values!).style).toBe('Kneeling');
  });

  it('refuses an unknown movement and a typed value over 30 characters', async () => {
    await expect(createCustomExercise(db, input({ way: { movementId: 'nope', values: {} } }))).rejects.toThrow('That movement no longer exists.');
    await expect(createCustomExercise(db, input({ way: { movementId: 'row', values: { style: 'x'.repeat(31) } } }))).rejects.toThrow('30 characters');
    await expect(resolveExerciseWay(db, { movementId: 'row', values: { equipment: 'Cable', style: `  ${'x'.repeat(30)}  ` } })).resolves.toEqual({
      movementId: 'row',
      values: { equipment: 'Cable', style: 'x'.repeat(30) },
    });
  });

  it('the name check still comes first', async () => {
    await expect(createCustomExercise(db, input({ name: 'Seated Row (Cable)', way: KNEELING }))).rejects.toThrow('already exists');
  });
});

describe('setExerciseWay', () => {
  it('joins an existing custom, moves it, and leaves; each bumps updated_at', async () => {
    const ex = await createCustomExercise(db, input());
    const stamp = async () => (await db.getFirstAsync<{ updated_at: string }>(`SELECT updated_at FROM exercises WHERE id = ?`, ex.id))!.updated_at;
    await db.runAsync(`UPDATE exercises SET updated_at = '2020-01-01T00:00:00.000Z' WHERE id = ?`, ex.id);

    expect(await setExerciseWay(db, ex.id, KNEELING)).toEqual(KNEELING);
    expect(customWay((await getExercise(db, ex.id))!)).toEqual(KNEELING);
    const joinedAt = await stamp();
    expect(joinedAt > '2020-01-01T00:00:00.000Z').toBe(true);

    await db.runAsync(`UPDATE exercises SET updated_at = '2020-01-01T00:00:00.000Z' WHERE id = ?`, ex.id);
    await setExerciseWay(db, ex.id, { movementId: 'row', values: { equipment: 'Dumbbell', style: 'Kneeling' } });
    expect(customWay((await getExercise(db, ex.id))!)!.values.equipment).toBe('Dumbbell');
    expect((await stamp()) > '2020-01-01T00:00:00.000Z').toBe(true);

    await db.runAsync(`UPDATE exercises SET updated_at = '2020-01-01T00:00:00.000Z' WHERE id = ?`, ex.id);
    expect(await setExerciseWay(db, ex.id, null)).toBeNull();
    expect(await getExercise(db, ex.id)).toMatchObject({ movement_id: null, axis_values: null });
    expect((await stamp()) > '2020-01-01T00:00:00.000Z').toBe(true);
  });

  it('saving its own current way again is not a duplicate of itself', async () => {
    const ex = await createCustomExercise(db, input({ way: KNEELING }));
    await expect(setExerciseWay(db, ex.id, KNEELING)).resolves.toEqual(KNEELING);
  });

  it('refuses a duplicate and changes nothing', async () => {
    const ex = await createCustomExercise(db, input({ way: KNEELING }));
    await expect(setExerciseWay(db, ex.id, { movementId: 'row', values: SEATED_VALUES })).rejects.toBeInstanceOf(DuplicateWayError);
    expect(customWay((await getExercise(db, ex.id))!)).toEqual(KNEELING);
  });

  it('throws for a seed and for a missing exercise, without touching the seed', async () => {
    const seed = seedExerciseId('seated-cable-row');
    const before = await getExercise(db, seed);
    await expect(setExerciseWay(db, seed, KNEELING)).rejects.toThrow("A built-in exercise's movement can't be changed.");
    await expect(setExerciseWay(db, seed, null)).rejects.toThrow();
    expect(await getExercise(db, seed)).toEqual(before);
    await expect(setExerciseWay(db, 'missing', KNEELING)).rejects.toThrow('no longer exists');
  });
});

describe('a seed row that somehow carries join columns is never joined', () => {
  it('customWay and the view ignore it', async () => {
    const seed = seedExerciseId('pendulum-squat');
    await db.runAsync(`UPDATE exercises SET movement_id = 'row', axis_values = ? WHERE id = ?`, JSON.stringify({ equipment: 'Cable', style: 'Kneeling' }), seed);
    const rows = await listExercises(db);
    expect(customWay(rows.find((r) => r.id === seed)!)).toBeNull();
    expect(movementView(rows).wayOf(seed)!.movement.id).toBe('machine-squat');
    expect(await listJoinedCustoms(db)).toEqual([]);
  });
});
