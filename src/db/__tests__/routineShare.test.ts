/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { PackError, decodePack, encodePack, extractCode, importLink } from '@/lib/routineShare';
import { SCHEME_IDS } from '@/lib/schemes';
import { createTestDb } from '@/test/nodeDb';

import { createCustomExercise } from '../exercises';
import { getRoutine, listRoutines, saveRoutine } from '../routines';
import { buildPack, importPack } from '../routineShare';
import { migrateDb } from '../schema';
import { saveScheme } from '../schemes';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const BENCH = seedExerciseId('barbell-bench-press');
const set = { type: 'working' as const, rep_min: 6, rep_max: 8, to_failure: false, rir: 2, rest_after_s: 150 };

async function db() {
  const d = createTestDb();
  await migrateDb(d);
  return d;
}

async function sample(d: Awaited<ReturnType<typeof db>>) {
  const mine = await createCustomExercise(d, {
    name: 'Landmine Press', primary_muscle: 'shoulders', equipment: 'barbell', log_type: 'weight_reps', load_type: 'total', is_compound: true, is_unilateral: false,
  });
  const scheme = await saveScheme(d, { id: null, name: '5 × 5', note: 'heavy', sets: [{ ...set, rep_min: 5, rep_max: 5 }] });
  const id = await saveRoutine(d, {
    id: null, name: 'Push', notes: 'Mon', folder: null,
    exercises: [
      { exercise_id: BENCH, notes: 'pause', scheme_id: SCHEME_IDS.heavy, sets: [set, set] },
      { exercise_id: mine.id, notes: null, scheme_id: scheme, sets: [set] },
    ],
  });
  return id;
}

describe('routine sharing', () => {
  it('round-trips through a code', async () => {
    const d = await db();
    const pack = await buildPack(d, [await sample(d)], 'Sam');
    const code = encodePack(pack);
    expect(code.startsWith('FP1.')).toBe(true);
    expect(decodePack(code)).toEqual(pack);
    expect(extractCode(`hey ${importLink(code)} thanks`)).toBe(code);
  });

  it('imports as new copies into another database, creating custom exercises and schemes once', async () => {
    const a = await db();
    const code = encodePack(await buildPack(a, [await sample(a)], 'Sam'));
    const b = await db();
    const out = await importPack(b, code);
    expect(out).toEqual({ routines: 1, skippedExercises: 0 });
    await importPack(b, code);
    const list = await listRoutines(b);
    expect(list).toHaveLength(2);
    const full = (await getRoutine(b, list[0].routine.id))!;
    expect(full.routine.name).toBe('Push (from Sam)');
    expect(full.exercises.map((e) => e.exercise.name)).toEqual(['Bench Press (Barbell)', 'Landmine Press']);
    expect(full.exercises[0].sets).toHaveLength(2);
    expect(full.exercises[0].re.notes).toBe('pause');
    const customs = await b.getAllAsync(`SELECT id FROM exercises WHERE name = 'Landmine Press'`);
    expect(customs).toHaveLength(1);
    expect(await b.getAllAsync(`SELECT id FROM set_schemes WHERE name = '5 × 5'`)).toHaveLength(1);
  });

  it('rejects things that are not a pack', () => {
    expect(() => decodePack('hello')).toThrow(PackError);
    expect(() => decodePack('FP1.abc')).toThrow(PackError);
  });
});

describe('routine sharing: custom exercises that joined a movement', () => {
  const KNEELING = { movementId: 'row', values: { equipment: 'Cable', style: 'Kneeling' } };
  const custom = (d: Awaited<ReturnType<typeof db>>, name: string, way: typeof KNEELING | null) =>
    createCustomExercise(d, { name, primary_muscle: 'upper_back', equipment: 'cable', log_type: 'weight_reps', load_type: 'total', is_compound: true, is_unilateral: false, way });
  const routineWith = (d: Awaited<ReturnType<typeof db>>, exerciseId: string) =>
    saveRoutine(d, { id: null, name: 'Pull', notes: null, folder: null, exercises: [{ exercise_id: exerciseId, notes: null, scheme_id: null, sets: [set] }] });
  const joinOf = async (d: Awaited<ReturnType<typeof db>>, name: string) =>
    d.getFirstAsync<{ movement_id: string | null; axis_values: string | null }>(`SELECT movement_id, axis_values FROM exercises WHERE name = ?`, name);

  it('a joined custom round-trips with its movement and values and arrives joined', async () => {
    const a = await db();
    const mine = await custom(a, 'Kneeling Cable Row', KNEELING);
    const pack = await buildPack(a, [await routineWith(a, mine.id)], null);
    expect(pack.exercises[0]).toMatchObject({ name: 'Kneeling Cable Row', movement: 'row', values: { equipment: 'Cable', style: 'Kneeling' } });
    const code = encodePack(pack);
    expect(decodePack(code)).toEqual(pack);
    const b = await db();
    expect(await importPack(b, code)).toEqual({ routines: 1, skippedExercises: 0 });
    const got = await joinOf(b, 'Kneeling Cable Row');
    expect(got!.movement_id).toBe('row');
    expect(JSON.parse(got!.axis_values!)).toEqual({ equipment: 'Cable', style: 'Kneeling' });
  });

  it('an unjoined custom carries no join fields', async () => {
    const a = await db();
    const mine = await custom(a, 'Banded Row', null);
    const pack = await buildPack(a, [await routineWith(a, mine.id)], null);
    expect(pack.exercises[0]).not.toHaveProperty('movement');
    expect(pack.exercises[0]).not.toHaveProperty('values');
  });

  it('an unknown movement id imports the exercise unjoined', async () => {
    const a = await db();
    const mine = await custom(a, 'Kneeling Cable Row', KNEELING);
    const pack = await buildPack(a, [await routineWith(a, mine.id)], null);
    pack.exercises[0].movement = 'a-movement-from-a-newer-app';
    const b = await db();
    expect(await importPack(b, encodePack(pack))).toEqual({ routines: 1, skippedExercises: 0 });
    expect(await joinOf(b, 'Kneeling Cable Row')).toEqual({ movement_id: null, axis_values: null });
  });

  it('a way that is already taken here (a seed, or a custom of another name) imports unjoined, never fails', async () => {
    const a = await db();
    const mine = await custom(a, 'My Seated Row', null);
    const pack = await buildPack(a, [await routineWith(a, mine.id)], null);
    pack.exercises[0].movement = 'row';
    pack.exercises[0].values = { equipment: 'Cable', style: 'Seated', arms: 'Both arms', grip: 'Close' };
    const b = await db();
    expect(await importPack(b, encodePack(pack))).toEqual({ routines: 1, skippedExercises: 0 });
    expect(await joinOf(b, 'My Seated Row')).toEqual({ movement_id: null, axis_values: null });

    const c = await db();
    await custom(c, 'Their Kneeling Row', KNEELING);
    const kneelPack = await buildPack(a, [await routineWith(a, (await custom(a, 'Kneeling Cable Row', KNEELING)).id)], null);
    expect(await importPack(c, encodePack(kneelPack))).toEqual({ routines: 1, skippedExercises: 0 });
    expect(await joinOf(c, 'Kneeling Cable Row')).toEqual({ movement_id: null, axis_values: null });
    expect((await joinOf(c, 'Their Kneeling Row'))!.movement_id).toBe('row');
  });

  it('an old pack without the fields imports unjoined', async () => {
    const pack = { v: 1 as const, from: null, schemes: [], routines: [{ name: 'Old', notes: null, x: [{ e: 0, notes: null, c: null, s: [{ ...set, target_duration_s: null }] }] }], exercises: [{ name: 'Old Row', muscle: 'upper_back' as const, equipment: 'cable' as const, log_type: 'weight_reps' as const, load_type: 'total' as const, compound: true, one_side: false }] };
    const decoded = decodePack(encodePack(pack));
    expect(decoded.exercises[0]).not.toHaveProperty('movement');
    const b = await db();
    expect(await importPack(b, decoded)).toEqual({ routines: 1, skippedExercises: 0 });
    expect(await joinOf(b, 'Old Row')).toEqual({ movement_id: null, axis_values: null });
  });

  it('decodePack drops a join that is not text and an object of text', () => {
    const base = { name: 'X', muscle: 'upper_back', equipment: 'cable', log_type: 'weight_reps', load_type: 'total', compound: false, one_side: false };
    const routines = [{ name: 'R', notes: null, x: [{ e: 0, notes: null, c: null, s: [] }] }];
    const decodeOne = (extra: object) => decodePack(encodePack({ v: 1, from: null, schemes: [], routines, exercises: [{ ...base, ...extra }] } as never)).exercises[0];
    expect(decodeOne({ movement: 'row', values: { style: 'Kneeling' } })).toMatchObject({ movement: 'row', values: { style: 'Kneeling' } });
    for (const bad of [
      { movement: 5, values: { style: 'Kneeling' } },
      { movement: '  ', values: { style: 'Kneeling' } },
      { movement: 'row', values: ['Kneeling'] },
      { movement: 'row', values: { style: 7 } },
      { movement: 'row', values: null },
      { movement: 'row' },
      { values: { style: 'Kneeling' } },
    ]) {
      const got = decodeOne(bad);
      expect(got).not.toHaveProperty('movement');
      expect(got).not.toHaveProperty('values');
    }
  });
});
