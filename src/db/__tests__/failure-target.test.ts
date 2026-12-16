/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { exportBackup, importBackup, parseBackup } from '../backup';
import {
  describeDiff,
  diffHasChanges,
  getRoutine,
  routineDiff,
  routineFromWorkout,
  saveRoutine,
  startFromRoutine,
  updateRoutineFromShape,
  workoutShape,
  type DraftSet,
} from '../routines';
import { migrateDb } from '../schema';
import {
  addSet,
  addWarmups,
  completeSet,
  draftFromWorkout,
  finishWorkout,
  loadWorkout,
  replaceExercise,
  saveWorkoutEdit,
  setRepRange,
  updateSet,
} from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const BENCH = seedExerciseId('barbell-bench-press');
const CARRY = seedExerciseId('farmers-carry');
const PLANK = seedExerciseId('plank');

const set = (over: Partial<DraftSet> = {}): DraftSet => ({
  type: 'working',
  rep_min: 5,
  rep_max: 8,
  to_failure: false,
  rir: null,
  rest_after_s: 120,
  ...over,
});
const timed = (s: number) => set({ rep_min: null, rep_max: null, target_duration_s: s });

async function setup() {
  const db = createTestDb();
  await migrateDb(db);
  const routineId = await saveRoutine(db, {
    id: null,
    name: 'Day',
    notes: null,
    folder: null,
    exercises: [
      { exercise_id: BENCH, notes: null, sets: [set({ type: 'warmup', to_failure: true }), set(), set({ to_failure: true })] },
      { exercise_id: CARRY, notes: null, sets: [timed(40), timed(40)] },
    ],
  });
  const workout = await startFromRoutine(db, routineId);
  const load = async () => (await loadWorkout(db, workout.id))!.exercises;
  return { db, routineId, workoutId: workout.id, load };
}

describe('went to failure', () => {
  it('starts from the plan, never on warm-ups', async () => {
    const { db, load } = await setup();
    const [bench] = await load();
    expect(bench.sets.map((s) => s.hit_failure)).toEqual([0, 0, 1]);
    await addWarmups(db, bench.we.id, [{ weight: 45, reps: 8 }], 'lb');
    expect((await load())[0].sets[0]).toMatchObject({ type: 'warmup', hit_failure: 0 });
  });

  it('an added set follows the plan, not how the last set went', async () => {
    const { db, load } = await setup();
    const [bench] = await load();
    await updateSet(db, bench.sets[2].id, { hit_failure: 0 });
    expect((await addSet(db, bench.we.id)).hit_failure).toBe(1);
  });

  it('is reset by a rep range, and set again from the targets on replace', async () => {
    const { db, load } = await setup();
    const [bench] = await load();
    await replaceExercise(db, bench.we.id, seedExerciseId('dumbbell-bench-press'));
    expect((await load())[0].sets.map((s) => s.hit_failure)).toEqual([0, 0, 1]);
    await setRepRange(db, bench.we.id, 8, 12);
    expect((await load())[0].sets.map((s) => s.hit_failure)).toEqual([0, 0, 0]);
  });

  it('survives a past-workout edit and a backup round trip', async () => {
    const { db, workoutId, load } = await setup();
    for (const e of await load()) for (const s of e.sets) await completeSet(db, s.id, true);
    const [bench] = await load();
    await updateSet(db, bench.sets[1].id, { hit_failure: 1 });
    await finishWorkout(db, workoutId);
    await saveWorkoutEdit(db, draftFromWorkout((await loadWorkout(db, workoutId))!));
    const copy = createTestDb();
    await migrateDb(copy);
    await importBackup(copy, parseBackup(JSON.stringify(await exportBackup(db))), 'replace');
    const [b, carry] = (await loadWorkout(copy, workoutId))!.exercises;
    expect(b.sets.map((s) => s.hit_failure)).toEqual([0, 1, 1]);
    expect(carry.sets.map((s) => s.target_duration_s)).toEqual([40, 40]);
  });
});

describe('target time', () => {
  it('goes from the routine into the workout, added sets, replacements and new routines', async () => {
    const { db, workoutId, load } = await setup();
    const carry = (await load())[1];
    expect(carry.sets.map((s) => s.target_duration_s)).toEqual([40, 40]);
    expect((await addSet(db, carry.we.id)).target_duration_s).toBe(40);
    await replaceExercise(db, carry.we.id, PLANK);
    expect((await load())[1].sets.map((s) => s.target_duration_s)).toEqual([40, 40, 40]);
    for (const e of await load()) for (const s of e.sets) await completeSet(db, s.id, true);
    await finishWorkout(db, workoutId);
    const id = await routineFromWorkout(db, workoutId, 'Copy');
    expect((await getRoutine(db, id))!.exercises[1].sets.map((s) => s.target_duration_s)).toEqual([40, 40, 40]);
  });

  it('counts a changed target as a change and writes it to the routine', async () => {
    const { db, routineId, workoutId } = await setup();
    const routine = (await getRoutine(db, routineId))!;
    const names = new Map([[CARRY, 'Carry']]);
    const shape = await workoutShape(db, workoutId);
    expect(diffHasChanges(routineDiff(routine, shape, names))).toBe(false);

    shape[1].sets = shape[1].sets.map((s) => ({ ...s, target_duration_s: 60 }));
    const diff = routineDiff(routine, shape, names);
    expect(describeDiff(diff)).toBe('new target time for Carry.');
    await updateRoutineFromShape(db, routineId, shape);
    expect((await getRoutine(db, routineId))!.exercises[1].sets.map((s) => s.target_duration_s)).toEqual([60, 60]);

    // No target in the workout (added there by hand) says nothing about the routine's.
    shape[1].sets = shape[1].sets.map((s) => ({ ...s, target_duration_s: null }));
    expect(diffHasChanges(routineDiff((await getRoutine(db, routineId))!, shape, names))).toBe(false);
    await updateRoutineFromShape(db, routineId, shape);
    expect((await getRoutine(db, routineId))!.exercises[1].sets.map((s) => s.target_duration_s)).toEqual([60, 60]);
  });
});
