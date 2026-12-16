/**
 * @jest-environment node
 */
import { PROGRAMS, programDrafts } from '@/data/programs';
import { seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup } from '../backup';
import {
  addRoutinesToFolder,
  deleteRoutine,
  describeDiff,
  diffHasChanges,
  duplicateRoutine,
  getRoutine,
  groupByFolder,
  listRoutines,
  moveRoutine,
  nextInFolder,
  renameFolder,
  routineDiff,
  routineFromWorkout,
  RoutineValidationError,
  saveRoutine,
  startFromRoutine,
  upNext,
  updateRoutineFromShape,
  workoutShape,
  type DraftSet,
  type RoutineDraft,
} from '../routines';
import { migrateDb } from '../schema';
import {
  ActiveWorkoutExistsError,
  addExercise,
  addSet,
  completeSet,
  finishWorkout,
  loadWorkout,
  removeExercise,
  replaceExercise,
  setRepRange,
  startWorkout,
  updateSet,
} from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const BENCH = seedExerciseId('barbell-bench-press');
const FLY = seedExerciseId('cable-fly');
const DIPS = seedExerciseId('dips');
const DB_BENCH = seedExerciseId('dumbbell-bench-press');

const work = (min = 5, max = 8, rest = 150): DraftSet => ({ type: 'working', rep_min: min, rep_max: max, to_failure: false, rest_after_s: rest });

const push = (over: Partial<RoutineDraft> = {}): RoutineDraft => ({
  id: null,
  name: 'Push',
  notes: null,
  folder: null,
  exercises: [
    { exercise_id: BENCH, notes: 'Pause the first rep', sets: [{ ...work(), type: 'warmup' }, work(), work(), work()] },
    { exercise_id: FLY, notes: null, sets: [work(8, 12, 90), work(8, 12, 90)] },
  ],
  ...over,
});

async function db() {
  const d = createTestDb();
  await migrateDb(d);
  return d;
}

let clock = Date.parse('2026-12-01T10:00:00Z');
const tick = () => new Date((clock += 3_600_000));

/** Starts the routine, ticks every set with the given reps and weight, and finishes. */
async function doRoutine(d: Awaited<ReturnType<typeof db>>, routineId: string, reps = 8, lb = 185) {
  const w = await startFromRoutine(d, routineId, tick());
  const full = (await loadWorkout(d, w.id))!;
  for (const e of full.exercises) {
    for (const s of e.sets) {
      await updateSet(d, s.id, { reps, weight_kg: lb * 0.45359237, weight_input: lb, input_unit: 'lb' });
      await completeSet(d, s.id, true);
    }
  }
  await finishWorkout(d, w.id, tick());
  return w.id;
}

describe('routines', () => {
  it('saves, lists and reads a routine', async () => {
    const d = await db();
    const id = await saveRoutine(d, push());
    const [summary] = await listRoutines(d);
    expect(summary.routine.name).toBe('Push');
    expect(summary.exerciseNames).toEqual(['Bench Press (Barbell)', 'Cable Fly']);
    expect(summary.setCount).toBe(5); // warm-up excluded
    const full = (await getRoutine(d, id))!;
    expect(full.exercises.map((e) => e.sets.length)).toEqual([4, 2]);
    expect(full.exercises[0].re.notes).toBe('Pause the first rep');
  });

  it('validates the draft', async () => {
    const d = await db();
    await expect(saveRoutine(d, push({ name: '  ' }))).rejects.toThrow(RoutineValidationError);
    await expect(saveRoutine(d, push({ exercises: [] }))).rejects.toThrow('Add at least one exercise.');
    await expect(
      saveRoutine(d, push({ exercises: [{ exercise_id: BENCH, notes: null, sets: [work(10, 8)] }] })),
    ).rejects.toThrow('min above max');
  });

  it('replaces exercises and sets on update, without leaving orphans', async () => {
    const d = await db();
    const id = await saveRoutine(d, push());
    await saveRoutine(d, { ...push(), id, name: 'Push day', exercises: [{ exercise_id: DIPS, notes: null, sets: [work()] }] });
    const full = (await getRoutine(d, id))!;
    expect(full.routine.name).toBe('Push day');
    expect(full.exercises.map((e) => e.exercise.name)).toEqual(['Dips']);
    expect((await d.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM routine_sets`))!.n).toBe(1);
  });

  it('deleting a routine cascades its rows but keeps its workouts', async () => {
    const d = await db();
    const id = await saveRoutine(d, push());
    const wid = await doRoutine(d, id);
    await deleteRoutine(d, id);
    expect((await d.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM routine_exercises`))!.n).toBe(0);
    expect((await d.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM routine_sets`))!.n).toBe(0);
    const w = await d.getFirstAsync<{ routine_id: string | null }>(`SELECT routine_id FROM workouts WHERE id = ?`, wid);
    expect(w).toEqual({ routine_id: null });
  });

  it('duplicates, moves between folders and renames folders', async () => {
    const d = await db();
    const id = await saveRoutine(d, push());
    const copy = (await duplicateRoutine(d, id))!;
    expect((await getRoutine(d, copy))!.routine.name).toBe('Push (copy)');
    expect((await getRoutine(d, copy))!.exercises).toHaveLength(2);
    await moveRoutine(d, copy, 'Old');
    await renameFolder(d, 'Old', 'Archive');
    const groups = groupByFolder(await listRoutines(d));
    expect(groups.map((g) => g.folder)).toEqual([null, 'Archive']);
    expect(groups[1].routines[0].routine.id).toBe(copy);
  });

  it('starts a workout with the routine’s targets, rest and notes', async () => {
    const d = await db();
    const id = await saveRoutine(d, push());
    const w = await startFromRoutine(d, id);
    expect(w.routine_id).toBe(id);
    expect(w.name).toBe('Push');
    const full = (await loadWorkout(d, w.id))!;
    const bench = full.exercises[0];
    expect(bench.sets.map((s) => s.type)).toEqual(['warmup', 'working', 'working', 'working']);
    expect(bench.sets[1]).toMatchObject({ target_rep_min: 5, target_rep_max: 8, rest_after_s: 150 });
    expect(bench.we.notes).toBe('Pause the first rep');
    expect(full.exercises[1].sets).toHaveLength(2);
  });

  it('respects the one-active-workout rule', async () => {
    const d = await db();
    const id = await saveRoutine(d, push());
    await startWorkout(d);
    await expect(startFromRoutine(d, id)).rejects.toThrow(ActiveWorkoutExistsError);
    expect((await d.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM workouts`))!.n).toBe(1);
  });

  it('pre-fills last time’s weights, bumped when every working set hit the top', async () => {
    const d = await db();
    const id = await saveRoutine(d, push());
    await doRoutine(d, id, 8, 185); // bench top of 5–8 on every set; fly 8 of 8–12
    const w = await startFromRoutine(d, id, tick());
    const full = (await loadWorkout(d, w.id))!;
    const [warm, ...benchWork] = full.exercises[0].sets;
    expect(warm.weight_input).toBe(185); // warm-ups never bumped
    expect(benchWork.map((s) => s.weight_input)).toEqual([190, 190, 190]);
    expect(full.exercises[1].sets.map((s) => s.weight_input)).toEqual([185, 185]); // in range: same weight
  });

  it('setRepRange changes only unticked working sets', async () => {
    const d = await db();
    const id = await saveRoutine(d, push());
    const w = await startFromRoutine(d, id);
    const bench = (await loadWorkout(d, w.id))!.exercises[0];
    await completeSet(d, bench.sets[1].id, true);
    await setRepRange(d, bench.we.id, 6, 10);
    const after = (await loadWorkout(d, w.id))!.exercises[0].sets;
    expect(after.map((s) => s.target_rep_max)).toEqual([8, 8, 10, 10]);
  });

  it('builds a routine from a finished workout’s completed sets', async () => {
    const d = await db();
    const w = await startWorkout(d);
    const plan = [0, 1, 2].map(() => ({ type: 'working' as const, target_rep_min: 6, target_rep_max: 10, target_to_failure: false, target_rir: null, rest_after_s: 120 }));
    await addExercise(d, w.id, BENCH, plan);
    await addExercise(d, w.id, FLY, plan);
    const full = (await loadWorkout(d, w.id))!;
    await completeSet(d, full.exercises[0].sets[0].id, true);
    await completeSet(d, full.exercises[0].sets[1].id, true);
    await finishWorkout(d, w.id);
    const id = await routineFromWorkout(d, w.id, 'Bench day');
    const r = (await getRoutine(d, id))!;
    expect(r.exercises.map((e) => e.exercise.name)).toEqual(['Bench Press (Barbell)']);
    expect(r.exercises[0].sets).toHaveLength(2);
    expect(r.exercises[0].sets[0]).toMatchObject({ rep_min: 6, rep_max: 10, rest_after_s: 120 });
    expect((await d.getFirstAsync<{ routine_id: string }>(`SELECT routine_id FROM workouts WHERE id = ?`, w.id))!.routine_id).toBe(id);
  });

  describe('routineDiff', () => {
    it('finds added and removed exercises and set-count changes, ignoring reps', async () => {
      const d = await db();
      const id = await saveRoutine(d, push());
      const w = await startFromRoutine(d, id);
      const full = (await loadWorkout(d, w.id))!;
      await addSet(d, full.exercises[0].we.id);
      await removeExercise(d, full.exercises[1].we.id);
      await addExercise(d, w.id, DIPS, [{ type: 'working', target_rep_min: 8, target_rep_max: 12, target_to_failure: false, target_rir: null, rest_after_s: 90 }]);
      await updateSet(d, full.exercises[0].sets[1].id, { reps: 3 });
      const shape = await workoutShape(d, w.id);
      const names = new Map([[BENCH, 'Bench Press (Barbell)'], [FLY, 'Cable Fly'], [DIPS, 'Dips']]);
      const diff = routineDiff((await getRoutine(d, id))!, shape, names);
      // Cable Fly out and Dips in at the same place reads as a swap.
      expect(diff).toEqual({
        added: [],
        removed: [],
        swapped: [{ from: 'Cable Fly', to: 'Dips' }],
        sets: [{ name: 'Bench Press (Barbell)', from: 3, to: 4 }],
        schemes: [],
        targets: [],
        reordered: false,
      });
      expect(describeDiff(diff)).toBe('Cable Fly → Dips, Bench Press (Barbell): 3 → 4 sets.');

      await updateRoutineFromShape(d, id, shape);
      const r = (await getRoutine(d, id))!;
      expect(r.exercises.map((e) => e.exercise.name)).toEqual(['Bench Press (Barbell)', 'Dips']);
      expect(r.exercises[0].sets.map((s) => s.type)).toEqual(['warmup', 'working', 'working', 'working', 'working']);
      expect(r.exercises[0].sets[4]).toMatchObject({ rep_min: 5, rep_max: 8 }); // copied from the routine, not the workout
      expect(diffHasChanges(routineDiff(r, shape, names))).toBe(false);
    });

    it('keeps added and removed apart when they are in different places', async () => {
      const d = await db();
      const id = await saveRoutine(d, push());
      const w = await startFromRoutine(d, id);
      const full = (await loadWorkout(d, w.id))!;
      await removeExercise(d, full.exercises[0].we.id);
      await addExercise(d, w.id, DIPS, [{ type: 'working', target_rep_min: 8, target_rep_max: 12, target_to_failure: false, target_rir: null, rest_after_s: 90 }]);
      const names = new Map([[BENCH, 'Bench Press (Barbell)'], [FLY, 'Cable Fly'], [DIPS, 'Dips']]);
      const diff = routineDiff((await getRoutine(d, id))!, await workoutShape(d, w.id), names);
      expect(diff).toMatchObject({ added: ['Dips'], removed: ['Bench Press (Barbell)'], swapped: [] });
      expect(describeDiff(diff)).toBe('1 exercise added (Dips), 1 removed (Bench Press (Barbell)).');
    });

    it('describes Replace exercise as a swap', async () => {
      const d = await db();
      const id = await saveRoutine(d, push());
      const w = await startFromRoutine(d, id);
      const full = (await loadWorkout(d, w.id))!;
      await replaceExercise(d, full.exercises[0].we.id, DB_BENCH);
      const names = new Map([[BENCH, 'Bench Press (Barbell)'], [FLY, 'Cable Fly'], [DB_BENCH, 'Bench Press (Dumbbell)']]);
      const diff = routineDiff((await getRoutine(d, id))!, await workoutShape(d, w.id), names);
      expect(describeDiff(diff)).toBe('Bench Press (Barbell) → Bench Press (Dumbbell).');
      expect(diffHasChanges(diff)).toBe(true);
    });

    it('has no changes for an unchanged workout', async () => {
      const d = await db();
      const id = await saveRoutine(d, push());
      const w = await startFromRoutine(d, id);
      const diff = routineDiff((await getRoutine(d, id))!, await workoutShape(d, w.id), new Map());
      expect(diffHasChanges(diff)).toBe(false);
    });

    it('notices a new order', async () => {
      const d = await db();
      const id = await saveRoutine(d, push());
      const r = (await getRoutine(d, id))!;
      const shape = [...(await workoutShape(d, (await startFromRoutine(d, id)).id))].reverse();
      expect(routineDiff(r, shape, new Map()).reordered).toBe(true);
    });
  });

  describe('next in folder', () => {
    it('is null without history, then follows the rotation and wraps', async () => {
      const d = await db();
      const folder = await addRoutinesToFolder(d, 'Push / Pull / Legs', programDrafts(PROGRAMS[0]));
      const ids = (await listRoutines(d)).map((r) => r.routine.id);
      expect(await nextInFolder(d, folder)).toBeNull();
      expect(await upNext(d)).toBeNull();
      await doRoutine(d, ids[0]);
      expect((await nextInFolder(d, folder))!.name).toBe('Pull');
      expect((await upNext(d))!).toMatchObject({ routine: { name: 'Pull' }, exerciseCount: 6 });
      await doRoutine(d, ids[2]);
      expect((await nextInFolder(d, folder))!.name).toBe('Push');
    });

    it('never overwrites: adding a program twice makes a second folder', async () => {
      const d = await db();
      expect(await addRoutinesToFolder(d, 'Full body', programDrafts(PROGRAMS[2]))).toBe('Full body');
      expect(await addRoutinesToFolder(d, 'Full body', programDrafts(PROGRAMS[2]))).toBe('Full body (2)');
      expect(await listRoutines(d)).toHaveLength(4);
    });
  });

  it('survives a backup round trip', async () => {
    const d = await db();
    await saveRoutine(d, push({ folder: 'Mine' }));
    const backup = await exportBackup(d);
    const fresh = await db();
    await importBackup(fresh, backup, 'replace');
    const [r] = await listRoutines(fresh);
    expect(r.routine).toMatchObject({ name: 'Push', folder: 'Mine' });
    expect(r.setCount).toBe(5);
  });
});
