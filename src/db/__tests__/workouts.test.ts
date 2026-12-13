/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { createCustomExercise, DuplicateExerciseError, getExercise, updateExercisePrefs } from '../exercises';
import { migrateDb } from '../schema';
import {
  ActiveWorkoutExistsError,
  addExercise,
  addSet,
  completeSet,
  countCompletedSets,
  discardWorkout,
  finishWorkout,
  getActiveWorkout,
  getPreviousSets,
  loadWorkout,
  moveExercise,
  recentWorkouts,
  startWorkout,
  updateSet,
  type PlannedSet,
} from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const BENCH = seedExerciseId('barbell-bench-press');
const CURL = seedExerciseId('dumbbell-curl');

const plan = (n: number, rest = 120): PlannedSet[] =>
  Array.from({ length: n }, () => ({
    type: 'working',
    target_rep_min: 8,
    target_rep_max: 12,
    target_to_failure: false,
    target_rir: 2,
    rest_after_s: rest,
  }));

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}

type TestDb = Awaited<ReturnType<typeof freshDb>>;

/** Logs a finished bench workout: 100 kg × 5, 5, 4. */
async function loggedBench(db: TestDb, at = new Date('2026-03-01T10:00:00Z')) {
  const w = await startWorkout(db, { now: at });
  const we = await addExercise(db, w.id, BENCH, plan(3));
  const full = (await loadWorkout(db, w.id))!;
  const reps = [5, 5, 4];
  for (const [i, s] of full.exercises[0].sets.entries()) {
    await updateSet(db, s.id, { weight_kg: 100, weight_input: 100, input_unit: 'kg', reps: reps[i] });
    await completeSet(db, s.id, true, at);
  }
  await finishWorkout(db, w.id, new Date(at.getTime() + 3600_000));
  return { workoutId: w.id, weId: we };
}

describe('starting and resuming', () => {
  it('starts a workout dated to the local day, and refuses a second one', async () => {
    const db = await freshDb();
    const w = await startWorkout(db, { name: 'Push' });
    expect(w.status).toBe('active');
    expect((await getActiveWorkout(db))?.id).toBe(w.id);
    await expect(startWorkout(db)).rejects.toBeInstanceOf(ActiveWorkoutExistsError);
  });

  it('names an unnamed workout by time of day', async () => {
    const db = await freshDb();
    const w = await startWorkout(db, { now: new Date(2026, 0, 1, 7, 30) });
    expect(w.name).toBe('Morning workout');
  });

  it('reloads everything that was logged (resume after the app is killed)', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, plan(3));
    await addExercise(db, w.id, CURL, plan(2));
    const full = (await loadWorkout(db, w.id))!;
    await updateSet(db, full.exercises[0].sets[0].id, { weight_kg: 60, reps: 8 });
    const again = (await loadWorkout(db, w.id))!;
    expect(again.exercises.map((e) => e.exercise.id)).toEqual([BENCH, CURL]);
    expect(again.exercises[0].sets).toHaveLength(3);
    expect(again.exercises[0].sets[0]).toMatchObject({ weight_kg: 60, reps: 8, target_rep_min: 8, rest_after_s: 120 });
  });
});

describe('sets', () => {
  it('starts the rest timer from the ticked set’s own rest, and not for zero rest', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, [...plan(1, 120), ...plan(1, 0)]);
    const sets = (await loadWorkout(db, w.id))!.exercises[0].sets;
    const now = new Date('2026-03-01T10:00:00Z');

    const a = await completeSet(db, sets[0].id, true, now);
    expect(a.restUntil).toBe('2026-03-01T10:02:00.000Z');
    expect((await getActiveWorkout(db))?.rest_until).toBe(a.restUntil);

    const b = await completeSet(db, sets[1].id, true, now);
    expect(b.restUntil).toBeNull();
    expect((await getActiveWorkout(db))?.rest_until).toBeNull();
  });

  it('un-ticking clears completion but leaves the timer', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, plan(1));
    const [s] = (await loadWorkout(db, w.id))!.exercises[0].sets;
    const { restUntil } = await completeSet(db, s.id, true);
    await completeSet(db, s.id, false);
    const again = (await loadWorkout(db, w.id))!;
    expect(again.exercises[0].sets[0]).toMatchObject({ completed: 0, completed_at: null });
    expect(again.workout.rest_until).toBe(restUntil);
  });

  it('a new set copies the previous one’s type, target, rest and weight, but not reps', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    const we = await addExercise(db, w.id, BENCH, plan(1, 90));
    const [s] = (await loadWorkout(db, w.id))!.exercises[0].sets;
    await updateSet(db, s.id, { weight_kg: 80, weight_input: 80, input_unit: 'kg', reps: 10, type: 'drop' });
    const added = await addSet(db, we);
    expect(added).toMatchObject({ position: 1, type: 'drop', weight_kg: 80, reps: null, rest_after_s: 90, target_rep_max: 12, completed: 0 });
  });

  it('a set added after a warm-up is a working set', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    const we = await addExercise(db, w.id, BENCH, [{ ...plan(1)[0], type: 'warmup' }]);
    expect((await addSet(db, we)).type).toBe('working');
  });

  it('adds a first set to an exercise with none', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    const we = await addExercise(db, w.id, BENCH, []);
    expect(await addSet(db, we)).toMatchObject({ position: 0, type: 'working', target_to_failure: 0 });
  });
});

describe('finishing', () => {
  it('drops unfinished sets and empty exercises, and keeps the rest', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, plan(3));
    await addExercise(db, w.id, CURL, plan(2));
    const full = (await loadWorkout(db, w.id))!;
    await completeSet(db, full.exercises[0].sets[0].id, true);
    expect(await countCompletedSets(db, w.id)).toBe(1);

    const result = await finishWorkout(db, w.id);
    expect(result.completedSets).toBe(1);
    const done = (await loadWorkout(db, w.id))!;
    expect(done.workout).toMatchObject({ status: 'done', rest_until: null });
    expect(done.workout.ended_at).not.toBeNull();
    expect(done.exercises.map((e) => e.exercise.id)).toEqual([BENCH]);
    expect(done.exercises[0].sets).toHaveLength(1);
    expect(await getActiveWorkout(db)).toBeNull();
  });

  it('discarding deletes the workout and everything in it', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, plan(3));
    await discardWorkout(db, w.id);
    expect(await loadWorkout(db, w.id)).toBeNull();
    const n = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM sets`);
    expect(n!.n).toBe(0);
  });

  it('summarises recent workouts with volume, newest first', async () => {
    const db = await freshDb();
    await loggedBench(db, new Date('2026-03-01T10:00:00Z'));
    await loggedBench(db, new Date('2026-03-03T10:00:00Z'));
    const recent = await recentWorkouts(db);
    expect(recent).toHaveLength(2);
    expect(recent[0].workout.started_at).toBe('2026-03-03T10:00:00.000Z');
    expect(recent[0]).toMatchObject({ exerciseNames: ['Bench Press (Barbell)'], setCount: 3, volumeKg: 1400 });
  });
});

describe('previous sets', () => {
  it('come from the most recent finished workout with that exercise', async () => {
    const db = await freshDb();
    await loggedBench(db, new Date('2026-03-01T10:00:00Z'));
    const { workoutId } = await loggedBench(db, new Date('2026-03-03T10:00:00Z'));
    await db.runAsync(
      `UPDATE sets SET weight_kg = 102.5 WHERE workout_exercise_id IN (SELECT id FROM workout_exercises WHERE workout_id = ?)`,
      workoutId,
    );
    const prev = await getPreviousSets(db, BENCH);
    expect(prev.map((s) => [s.weight_kg, s.reps])).toEqual([[102.5, 5], [102.5, 5], [102.5, 4]]);
  });

  it('pre-fill the weight of a newly added exercise', async () => {
    const db = await freshDb();
    await loggedBench(db);
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, plan(4));
    const sets = (await loadWorkout(db, w.id))!.exercises[0].sets;
    expect(sets.map((s) => s.weight_kg)).toEqual([100, 100, 100, 100]);
    expect(sets.every((s) => s.reps == null)).toBe(true);
  });

  it('pre-fill working sets from last time’s working sets, not its warm-up', async () => {
    const db = await freshDb();
    const at = new Date('2026-03-01T10:00:00Z');
    const w = await startWorkout(db, { now: at });
    await addExercise(db, w.id, BENCH, [{ ...plan(1)[0], type: 'warmup' }, ...plan(3)]);
    const sets = (await loadWorkout(db, w.id))!.exercises[0].sets;
    for (const [i, s] of sets.entries()) {
      const kg = i === 0 ? 40 : 100;
      await updateSet(db, s.id, { weight_kg: kg, weight_input: kg, input_unit: 'kg', reps: 5 });
      await completeSet(db, s.id, true, at);
    }
    await finishWorkout(db, w.id);

    const next = await startWorkout(db);
    await addExercise(db, next.id, BENCH, plan(3));
    const prefilled = (await loadWorkout(db, next.id))!.exercises[0].sets;
    expect(prefilled.map((s) => s.weight_kg)).toEqual([100, 100, 100]);
  });

  it('ignore the active workout', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, plan(1));
    expect(await getPreviousSets(db, BENCH)).toEqual([]);
  });
});

describe('ordering', () => {
  it('moves an exercise up and down within the workout', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, plan(1));
    const curl = await addExercise(db, w.id, CURL, plan(1));
    await moveExercise(db, curl, -1);
    expect((await loadWorkout(db, w.id))!.exercises.map((e) => e.exercise.id)).toEqual([CURL, BENCH]);
    await moveExercise(db, curl, -1); // already first: no change
    expect((await loadWorkout(db, w.id))!.exercises.map((e) => e.exercise.id)).toEqual([CURL, BENCH]);
  });
});

describe('custom exercises and preferences', () => {
  it('creates a custom exercise and rejects a duplicate name', async () => {
    const db = await freshDb();
    const ex = await createCustomExercise(db, {
      name: 'Landmine Press',
      primary_muscle: 'shoulders',
      equipment: 'barbell',
      log_type: 'weight_reps',
      load_type: 'total',
      is_compound: true,
      is_unilateral: true,
    });
    expect(ex).toMatchObject({ is_custom: 1, is_compound: 1, is_unilateral: 1 });
    await expect(
      createCustomExercise(db, { ...ex, name: 'landmine press', is_compound: true, is_unilateral: false }),
    ).rejects.toBeInstanceOf(DuplicateExerciseError);
  });

  it('saves the machine setup note and side preference', async () => {
    const db = await freshDb();
    await updateExercisePrefs(db, CURL, { setup_note: 'Seat 4', weaker_side: 'L', unilateral_override: 1 });
    expect(await getExercise(db, CURL)).toMatchObject({ setup_note: 'Seat 4', weaker_side: 'L', unilateral_override: 1 });
  });
});
