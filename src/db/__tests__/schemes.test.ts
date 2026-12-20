/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { BUILTIN_SCHEMES, expandScheme, SCHEME_IDS } from '@/lib/schemes';
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup } from '../backup';
import { getExercise, updateExercisePrefs } from '../exercises';
import { deleteFolder, getRoutine, routineDiff, saveRoutine, startFromRoutine, updateRoutineFromShape, workoutShape } from '../routines';
import { migrateDb } from '../schema';
import { deleteScheme, duplicateScheme, ensureBuiltinSchemes, getScheme, listSchemes, resetBuiltinScheme, saveScheme } from '../schemes';
import {
  addExercise,
  addWarmups,
  applyScheme,
  completeSet,
  finishWorkout,
  loadWorkout,
  replaceExercise,
  startWorkout,
  updateSet,
} from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const BENCH = seedExerciseId('barbell-bench-press');
const DB_BENCH = seedExerciseId('dumbbell-bench-press');
const FLY = seedExerciseId('cable-fly');

async function db() {
  const d = createTestDb();
  await migrateDb(d);
  return d;
}

let clock = Date.parse('2026-12-01T10:00:00Z');
const tick = () => new Date((clock += 3_600_000));
const scheme = (id: string) => BUILTIN_SCHEMES.find((s) => s.id === id)!;
const lb = (n: number) => ({ weight_kg: n * 0.45359237, weight_input: n, input_unit: 'lb' as const });

describe('scheme storage', () => {
  it('mirrors built-ins as rows so foreign keys can point at them', async () => {
    const d = await db();
    const rows = await d.getAllAsync<{ id: string }>(`SELECT id FROM set_schemes WHERE is_builtin = 1`);
    expect(rows.map((r) => r.id).sort()).toEqual(BUILTIN_SCHEMES.map((s) => s.id).sort());
    await updateExercisePrefs(d, BENCH, { default_scheme_id: SCHEME_IDS.restPause });
    expect((await getExercise(d, BENCH))!.default_scheme_id).toBe(SCHEME_IDS.restPause);
  });

  it('saves, edits, duplicates and deletes custom schemes; built-ins are read-only', async () => {
    const d = await db();
    const sets = [{ type: 'working' as const, rep_min: 5, rep_max: 5, to_failure: false, rir: null, rest_after_s: 180 }];
    const id = await saveScheme(d, { id: null, name: ' 5 × 5 ', note: 'heavy days', sets });
    expect((await getScheme(d, id))!.name).toBe('5 × 5');
    await saveScheme(d, { id, name: '5 × 5', note: null, sets: [...sets, ...sets] });
    expect((await getScheme(d, id))!.sets).toHaveLength(2);
    // A built-in's sets can be edited, survive a relaunch, and reset to the shipped ones.
    await saveScheme(d, { id: SCHEME_IDS.straight, name: 'x', note: null, sets });
    expect((await getScheme(d, SCHEME_IDS.straight))!).toMatchObject({ name: 'Straight sets', edited: true });
    expect((await getScheme(d, SCHEME_IDS.straight))!.sets).toHaveLength(1);
    await ensureBuiltinSchemes(d);
    expect((await getScheme(d, SCHEME_IDS.straight))!.sets).toHaveLength(1);
    await resetBuiltinScheme(d, SCHEME_IDS.straight);
    expect((await getScheme(d, SCHEME_IDS.straight))!.edited).toBeUndefined();
    expect((await getScheme(d, SCHEME_IDS.straight))!.sets).toHaveLength(3);
    await expect(saveScheme(d, { id: null, name: '', note: null, sets })).rejects.toThrow('Give the scheme a name.');

    const copy = (await duplicateScheme(d, SCHEME_IDS.myo))!;
    expect((await getScheme(d, copy))!.name).toBe('Myo-reps (copy)');
    expect((await listSchemes(d)).filter((s) => !s.builtin)).toHaveLength(2);

    // Deleting a scheme an exercise "always uses" clears that, and keeps planned sets.
    await updateExercisePrefs(d, FLY, { default_scheme_id: id });
    await deleteScheme(d, id);
    expect((await getExercise(d, FLY))!.default_scheme_id).toBeNull();
    await deleteScheme(d, SCHEME_IDS.straight);
    expect(await getScheme(d, SCHEME_IDS.straight)).not.toBeNull();
  });

  it('keeps built-ins after a replace import of an older backup without them', async () => {
    const a = await db();
    const backup = await exportBackup(a);
    delete backup.tables.set_schemes;
    const b = await db();
    await importBackup(b, backup, 'replace');
    expect((await b.getAllAsync(`SELECT id FROM set_schemes`)).length).toBe(BUILTIN_SCHEMES.length);
  });
});

describe('schemes in a workout', () => {
  it('labels the exercise and copies the scheme sets', async () => {
    const d = await db();
    const w = await startWorkout(d, { now: tick() });
    await addExercise(d, w.id, FLY, expandScheme(scheme(SCHEME_IDS.myo).sets), 'lb', SCHEME_IDS.myo);
    const e = (await loadWorkout(d, w.id))!.exercises[0];
    expect(e.we.scheme_id).toBe(SCHEME_IDS.myo);
    expect(e.sets.map((s) => s.type)).toEqual(['working', ...Array(5).fill('rest_pause')]);
    expect(e.sets[0].target_rir).toBe(2);
  });

  it('changing scheme keeps ticked sets and warm-ups and continues from there', async () => {
    const d = await db();
    const w = await startWorkout(d, { now: tick() });
    const we = await addExercise(d, w.id, BENCH, expandScheme(scheme(SCHEME_IDS.straight).sets), 'lb', SCHEME_IDS.straight);
    let sets = (await loadWorkout(d, w.id))!.exercises[0].sets;
    await updateSet(d, sets[0].id, { ...lb(135), reps: 10 });
    await completeSet(d, sets[0].id, true);
    await addWarmups(d, we, [{ weight: 45, reps: 10 }], 'lb');

    await applyScheme(d, we, expandScheme(scheme(SCHEME_IDS.heavy).sets), SCHEME_IDS.heavy, 'lb');
    const e = (await loadWorkout(d, w.id))!.exercises[0];
    sets = e.sets;
    expect(e.we.scheme_id).toBe(SCHEME_IDS.heavy);
    // warm-up, the ticked straight set, then the last 3 of Heavy compound's 4.
    expect(sets.map((s) => [s.type, s.completed, s.target_rep_min])).toEqual([
      ['warmup', 0, 10],
      ['working', 1, 8],
      ['working', 0, 5],
      ['working', 0, 5],
      ['working', 0, 5],
    ]);
    expect(sets.map((s) => s.position)).toEqual([0, 1, 2, 3, 4]);
  });

  it('changing scheme mid-exercise keeps today\'s weights, not last session\'s', async () => {
    const d = await db();
    // Last session: 205.
    const w1 = await startWorkout(d, { now: tick() });
    await addExercise(d, w1.id, BENCH, expandScheme(scheme(SCHEME_IDS.straight).sets), 'lb');
    for (const s of (await loadWorkout(d, w1.id))!.exercises[0].sets) {
      await updateSet(d, s.id, { ...lb(205), reps: 8 });
      await completeSet(d, s.id, true);
    }
    await finishWorkout(d, w1.id, tick());

    // Today: 2 sets ticked at 225, the third typed as 230, then switch to Heavy compound (4 sets).
    const w = await startWorkout(d, { now: tick() });
    const we = await addExercise(d, w.id, BENCH, expandScheme(scheme(SCHEME_IDS.straight).sets), 'lb');
    const sets = (await loadWorkout(d, w.id))!.exercises[0].sets;
    for (const s of sets.slice(0, 2)) {
      await updateSet(d, s.id, { ...lb(225), reps: 8 });
      await completeSet(d, s.id, true);
    }
    await updateSet(d, sets[2].id, lb(230));
    await applyScheme(d, we, expandScheme(scheme(SCHEME_IDS.heavy).sets), SCHEME_IDS.heavy, 'lb');
    const after = (await loadWorkout(d, w.id))!.exercises[0].sets;
    expect(after.map((s) => [s.completed, s.weight_input])).toEqual([
      [1, 225],
      [1, 225],
      [0, 230],
      [0, 225],
    ]);
  });

  it('a scheme with its own warm-ups replaces the planned ones until a set is ticked', async () => {
    const d = await db();
    const plan = expandScheme([
      { type: 'warmup' as const, rep_min: 10, rep_max: 10, to_failure: false, rir: null, rest_after_s: 60 },
      { type: 'working' as const, rep_min: 5, rep_max: 5, to_failure: false, rir: null, rest_after_s: 180 },
    ]);
    const w = await startWorkout(d, { now: tick() });
    const we = await addExercise(d, w.id, BENCH, expandScheme(scheme(SCHEME_IDS.straight).sets), 'lb');
    await addWarmups(d, we, [{ weight: 45, reps: 8 }], 'lb');
    await applyScheme(d, we, plan, null, 'lb');
    let sets = (await loadWorkout(d, w.id))!.exercises[0].sets;
    expect(sets.map((s) => [s.type, s.target_rep_min])).toEqual([
      ['warmup', 10],
      ['working', 5],
    ]);

    await completeSet(d, sets[0].id, true);
    await applyScheme(d, we, plan, null, 'lb');
    sets = (await loadWorkout(d, w.id))!.exercises[0].sets;
    expect(sets.filter((s) => s.type === 'warmup')).toHaveLength(1);
  });

  it('adds warm-ups in front with their weights', async () => {
    const d = await db();
    const w = await startWorkout(d, { now: tick() });
    const we = await addExercise(d, w.id, BENCH, expandScheme(scheme(SCHEME_IDS.straight).sets));
    await addWarmups(d, we, [{ weight: 45, reps: 10 }, { weight: 115, reps: 5 }], 'lb');
    const sets = (await loadWorkout(d, w.id))!.exercises[0].sets;
    expect(sets.map((s) => [s.type, s.weight_input, s.target_rep_max])).toEqual([
      ['warmup', 45, 10],
      ['warmup', 115, 5],
      ['working', null, 12],
      ['working', null, 12],
      ['working', null, 12],
    ]);
  });
});

describe('replaceExercise', () => {
  it('swaps in place when nothing is ticked, refilling weights from the new exercise history', async () => {
    const d = await db();
    // Last time on dumbbell bench: 60 lb.
    const old = await startWorkout(d, { now: tick() });
    await addExercise(d, old.id, DB_BENCH, expandScheme(scheme(SCHEME_IDS.straight).sets));
    for (const s of (await loadWorkout(d, old.id))!.exercises[0].sets) {
      await updateSet(d, s.id, { ...lb(60), reps: 9 });
      await completeSet(d, s.id, true);
    }
    await finishWorkout(d, old.id, tick());

    const w = await startWorkout(d, { now: tick() });
    const we = await addExercise(d, w.id, BENCH, expandScheme(scheme(SCHEME_IDS.heavy).sets), 'lb', SCHEME_IDS.heavy);
    const first = (await loadWorkout(d, w.id))!.exercises[0].sets[0];
    await updateSet(d, first.id, lb(225));
    const out = await replaceExercise(d, we, DB_BENCH, 'lb');
    expect(out).toBe(we);
    const e = (await loadWorkout(d, w.id))!.exercises;
    expect(e).toHaveLength(1);
    expect(e[0].exercise.id).toBe(DB_BENCH);
    expect(e[0].sets).toHaveLength(4);
    expect(e[0].sets.map((s) => [s.weight_input, s.reps, s.target_rep_max])).toEqual(Array(4).fill([60, null, 8]));
  });

  it('keeps a set with reps typed on the old exercise, ticked or not', async () => {
    const d = await db();
    const w = await startWorkout(d, { now: tick() });
    const we = await addExercise(d, w.id, BENCH, expandScheme(scheme(SCHEME_IDS.straight).sets));
    const s0 = (await loadWorkout(d, w.id))!.exercises[0].sets[0];
    await updateSet(d, s0.id, { ...lb(185), reps: 8 });
    await replaceExercise(d, we, DB_BENCH, 'lb');
    const e = (await loadWorkout(d, w.id))!.exercises;
    expect(e.map((x) => [x.exercise.id, x.sets.filter((s) => s.reps === 8).length])).toEqual([[BENCH, 1], [DB_BENCH, 0]]);
  });

  it('keeps ticked sets on the old exercise and moves the rest to a new one right after it', async () => {
    const d = await db();
    const w = await startWorkout(d, { now: tick() });
    const we = await addExercise(d, w.id, BENCH, expandScheme(scheme(SCHEME_IDS.straight).sets));
    await addExercise(d, w.id, FLY, expandScheme(scheme(SCHEME_IDS.pump).sets));
    const s0 = (await loadWorkout(d, w.id))!.exercises[0].sets[0];
    await updateSet(d, s0.id, { ...lb(185), reps: 8 });
    await completeSet(d, s0.id, true);

    await replaceExercise(d, we, DB_BENCH, 'lb');
    const ex = (await loadWorkout(d, w.id))!.exercises;
    expect(ex.map((e) => [e.exercise.id, e.sets.length])).toEqual([
      [BENCH, 1],
      [DB_BENCH, 2],
      [FLY, 3],
    ]);
    expect(ex.map((e) => e.we.position)).toEqual([0, 1, 2]);
  });
});

describe('schemes in routines', () => {
  it('stores the label and RIR, and carries them into the workout and back', async () => {
    const d = await db();
    const sets = scheme(SCHEME_IDS.straight).sets.map((s) => ({ ...s }));
    const id = await saveRoutine(d, {
      id: null,
      name: 'Push',
      notes: null,
      folder: null,
      exercises: [{ exercise_id: BENCH, notes: null, scheme_id: SCHEME_IDS.straight, sets }],
    });
    const full = (await getRoutine(d, id))!;
    expect(full.exercises[0].re.scheme_id).toBe(SCHEME_IDS.straight);
    expect(full.exercises[0].sets[0].rir).toBe(2);

    const w = await startFromRoutine(d, id, tick());
    const e = (await loadWorkout(d, w.id))!.exercises[0];
    expect(e.we.scheme_id).toBe(SCHEME_IDS.straight);
    expect(e.sets[0].target_rir).toBe(2);
    const shape = await workoutShape(d, w.id);
    expect(shape[0].scheme_id).toBe(SCHEME_IDS.straight);
    expect(shape[0].sets[0].rir).toBe(2);
  });

  it('a scheme changed in the workout reaches the routine with its sets and label', async () => {
    const d = await db();
    const sets = scheme(SCHEME_IDS.straight).sets.map((s) => ({ ...s }));
    const id = await saveRoutine(d, {
      id: null,
      name: 'Push',
      notes: null,
      folder: null,
      exercises: [{ exercise_id: BENCH, notes: null, scheme_id: SCHEME_IDS.straight, sets }],
    });
    const w = await startFromRoutine(d, id, tick());
    const we = (await loadWorkout(d, w.id))!.exercises[0].we.id;
    await applyScheme(d, we, expandScheme(scheme(SCHEME_IDS.heavy).sets), SCHEME_IDS.heavy, 'lb');
    const shape = await workoutShape(d, w.id);
    expect(routineDiff((await getRoutine(d, id))!, shape, new Map()).schemes).toHaveLength(1);
    await updateRoutineFromShape(d, id, shape);
    const r = (await getRoutine(d, id))!.exercises[0];
    expect(r.re.scheme_id).toBe(SCHEME_IDS.heavy);
    const heavyWork = scheme(SCHEME_IDS.heavy).sets.filter((s) => s.type !== 'warmup');
    expect(r.sets.filter((s) => s.type !== 'warmup').map((s) => [s.rep_min, s.rep_max])).toEqual(
      heavyWork.map((s) => [s.rep_min, s.rep_max]),
    );
  });
});

describe('deleteFolder', () => {
  it('deletes every routine in the folder, keeps other folders and history', async () => {
    const d = await db();
    const sets = scheme(SCHEME_IDS.straight).sets.map((s) => ({ ...s }));
    const draft = (name: string, folder: string | null) => ({
      id: null,
      name,
      notes: null,
      folder,
      exercises: [{ exercise_id: BENCH, notes: null, sets }],
    });
    const a = await saveRoutine(d, draft('Push', 'PPL'));
    await saveRoutine(d, draft('Pull', 'PPL'));
    await saveRoutine(d, draft('Mine', null));
    const w = await startFromRoutine(d, a, tick());
    await finishWorkout(d, w.id, tick());

    expect(await deleteFolder(d, 'PPL')).toBe(2);
    const left = await d.getAllAsync<{ name: string }>(`SELECT name FROM routines`);
    expect(left.map((r) => r.name)).toEqual(['Mine']);
    const kept = await d.getFirstAsync<{ routine_id: string | null }>(`SELECT routine_id FROM workouts WHERE id = ?`, w.id);
    expect(kept).toEqual({ routine_id: null });
  });
});
