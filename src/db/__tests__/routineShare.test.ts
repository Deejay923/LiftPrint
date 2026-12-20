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
