/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { exerciseHistory, lastSession, listWorkouts, prCountsFor, workoutCountsByMonth, workoutPrs } from '../history';
import { loadLastDone } from '../exercises';
import { startFromWorkout } from '../routines';
import { migrateDb } from '../schema';
import {
  addExercise,
  completeSet,
  deleteWorkout,
  draftFromWorkout,
  finishWorkout,
  getActiveWorkout,
  loadWorkout,
  saveWorkoutEdit,
  startWorkout,
  updateSet,
  WorkoutEditError,
  type PlannedSet,
} from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const BENCH = seedExerciseId('barbell-bench-press');
const CURL = seedExerciseId('dumbbell-curl');

const plan = (n: number): PlannedSet[] =>
  Array.from({ length: n }, () => ({
    type: 'working',
    target_rep_min: 5,
    target_rep_max: 8,
    target_to_failure: false,
    target_rir: null,
    rest_after_s: 120,
  }));

async function freshDb() {
  const db = createTestDb();
  await migrateDb(db);
  return db;
}
type TestDb = Awaited<ReturnType<typeof freshDb>>;

/** A finished workout of one exercise, one completed set per [kg, reps]. */
async function logged(db: TestDb, at: string, sets: [number, number][], exerciseId = BENCH) {
  const now = new Date(at);
  const w = await startWorkout(db, { now });
  await addExercise(db, w.id, exerciseId, plan(sets.length), 'kg');
  const full = (await loadWorkout(db, w.id))!;
  for (const [i, s] of full.exercises[0].sets.entries()) {
    await updateSet(db, s.id, { weight_kg: sets[i][0], weight_input: sets[i][0], input_unit: 'kg', reps: sets[i][1] });
    await completeSet(db, s.id, true, now);
  }
  await finishWorkout(db, w.id, new Date(now.getTime() + 45 * 60_000));
  return w.id;
}

describe('exerciseHistory', () => {
  it('returns completed sets from finished workouts, oldest first, with the workout start', async () => {
    const db = await freshDb();
    const b = await logged(db, '2026-03-08T10:00:00Z', [[105, 5]]);
    const a = await logged(db, '2026-03-01T10:00:00Z', [[100, 5], [100, 4]]);
    const h = await exerciseHistory(db, BENCH);
    expect(h.map((s) => [s.workout_id, s.weight_kg, s.reps])).toEqual([
      [a, 100, 5],
      [a, 100, 4],
      [b, 105, 5],
    ]);
    expect((await exerciseHistory(db, BENCH, { before: '2026-03-08T10:00:00Z' })).map((s) => s.workout_id)).toEqual([a, a]);
  });

  it('leaves out the workout in progress', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const w = await startWorkout(db);
    await addExercise(db, w.id, BENCH, plan(1), 'kg');
    const s = (await loadWorkout(db, w.id))!.exercises[0].sets[0];
    await updateSet(db, s.id, { weight_kg: 120, reps: 5 });
    await completeSet(db, s.id, true);
    expect((await exerciseHistory(db, BENCH)).map((x) => x.weight_kg)).toEqual([100]);
  });
});

describe('listWorkouts', () => {
  it('pages newest first without gaps or repeats, including equal start times', async () => {
    const db = await freshDb();
    const ids: string[] = [];
    for (let d = 1; d <= 5; d++) ids.push(await logged(db, `2026-03-0${d}T10:00:00Z`, [[100, 5]]));
    ids.push(await logged(db, '2026-03-05T10:00:00Z', [[100, 5]])); // same start as the 5th
    const seen: string[] = [];
    let cursor = null;
    do {
      const page: Awaited<ReturnType<typeof listWorkouts>> = await listWorkouts(db, { cursor, limit: 2 });
      seen.push(...page.items.map((i) => i.workout.id));
      cursor = page.next;
    } while (cursor);
    expect(seen).toHaveLength(6);
    expect(new Set(seen).size).toBe(6);
    expect(seen.slice(2)).toEqual([ids[3], ids[2], ids[1], ids[0]]);
  });

  it('summarises sets, volume and PRs', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    await logged(db, '2026-03-03T10:00:00Z', [[105, 5]]);
    const { items } = await listWorkouts(db);
    expect(items[0]).toMatchObject({ setCount: 1, volumeKg: 525, exerciseNames: ['Bench Press (Barbell)'] });
    expect(items[0].prCount).toBe(4); // e1RM, heaviest, 5-rep best, volume
    expect(items[1].prCount).toBe(0); // the baseline
  });

  it('counts workouts per month', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    await logged(db, '2026-03-20T10:00:00Z', [[100, 5]]);
    await logged(db, '2026-04-02T10:00:00Z', [[100, 5]]);
    expect(await workoutCountsByMonth(db)).toEqual({ '2026-03': 2, '2026-04': 1 });
  });
});

describe('workoutPrs', () => {
  it('judges a workout against only the workouts before it', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const mid = await logged(db, '2026-03-03T10:00:00Z', [[102.5, 5]]);
    await logged(db, '2026-03-05T10:00:00Z', [[110, 5]]); // later and heavier: doesn't matter
    const prs = await workoutPrs(db, (await loadWorkout(db, mid))!);
    expect(prs).toHaveLength(1);
    expect([...prs[0].hits.values()][0].map((h) => h.record.kind)).toContain('heaviest');
  });

  it('agrees with prCountsFor when two workouts start at the same time', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const x = await logged(db, '2026-03-03T10:00:00Z', [[110, 5]]);
    const y = await logged(db, '2026-03-03T10:00:00Z', [[110, 5]]);
    const counts = await prCountsFor(db, [x, y]);
    for (const id of [x, y]) {
      const detail = (await workoutPrs(db, (await loadWorkout(db, id))!)).reduce((n, e) => n + e.hits.size, 0);
      expect(detail > 0).toBe((counts.get(id) ?? 0) > 0);
    }
  });

  it('recalculates later badges when an earlier workout is deleted', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const best = await logged(db, '2026-03-03T10:00:00Z', [[110, 5]]);
    const later = await logged(db, '2026-03-05T10:00:00Z', [[105, 5]]);
    expect((await prCountsFor(db, [later])).get(later) ?? 0).toBe(0);
    await deleteWorkout(db, best);
    expect(await loadWorkout(db, best)).toBeNull();
    expect(await db.getFirstAsync(`SELECT 1 FROM workout_exercises WHERE workout_id = ?`, best)).toBeNull();
    expect((await prCountsFor(db, [later])).get(later)).toBeGreaterThan(0);
  });

  it('never deletes a workout in progress', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    await deleteWorkout(db, w.id);
    expect(await getActiveWorkout(db)).not.toBeNull();
  });
});

describe('saveWorkoutEdit', () => {
  it('keeps ids, updates values, adds and removes sets and exercises in one go', async () => {
    const db = await freshDb();
    const id = await logged(db, '2026-03-01T10:00:00Z', [[100, 5], [100, 5]]);
    const full = (await loadWorkout(db, id))!;
    const draft = draftFromWorkout(full);
    const [first, second] = draft.exercises[0].sets;
    expect(draft.duration_s).toBe(45 * 60);

    draft.name = 'Heavy bench';
    draft.exercises[0].sets = [{ ...first, reps: 6 }, { ...second, id: 'new-set', reps: 3 }];
    draft.exercises.push({
      id: 'new-we',
      exercise_id: CURL,
      notes: 'slow',
      scheme_id: null,
      sets: [{ ...first, id: 'curl-1', weight_kg: 15, weight_input: 15, reps: 12 }],
    });
    await saveWorkoutEdit(db, draft);

    const after = (await loadWorkout(db, id))!;
    expect(after.workout.name).toBe('Heavy bench');
    expect(after.exercises.map((e) => e.exercise.id)).toEqual([BENCH, CURL]);
    expect(after.exercises[0].we.id).toBe(full.exercises[0].we.id);
    expect(after.exercises[0].sets.map((s) => [s.id, s.reps])).toEqual([
      [first.id, 6],
      ['new-set', 3],
    ]);
    expect(after.exercises[1]).toMatchObject({ we: { id: 'new-we', notes: 'slow', position: 1 } });
    expect(after.exercises[1].sets[0]).toMatchObject({ id: 'curl-1', completed: 1, reps: 12 });
    expect(await db.getFirstAsync(`SELECT 1 FROM sets WHERE id = ?`, second.id)).toBeNull();
  });

  it('moves local_date and ended_at with a new start and duration', async () => {
    const db = await freshDb();
    const id = await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const draft = draftFromWorkout((await loadWorkout(db, id))!);
    const start = new Date(2026, 1, 20, 18, 30); // local time, 20 Feb
    await saveWorkoutEdit(db, { ...draft, started_at: start.toISOString(), duration_s: 3600 });
    const w = (await loadWorkout(db, id))!.workout;
    expect(w.local_date).toBe('2026-02-20');
    expect(new Date(w.ended_at!).getTime() - start.getTime()).toBe(3_600_000);
  });

  it('drops unticked sets and empty exercises, like Finish', async () => {
    const db = await freshDb();
    const id = await logged(db, '2026-03-01T10:00:00Z', [[100, 5], [100, 5]]);
    const draft = draftFromWorkout((await loadWorkout(db, id))!);
    draft.exercises[0].sets[1] = { ...draft.exercises[0].sets[1], completed: 0 };
    draft.exercises.push({ id: 'empty', exercise_id: CURL, notes: null, scheme_id: null, sets: [] });
    await saveWorkoutEdit(db, draft);
    const after = (await loadWorkout(db, id))!;
    expect(after.exercises).toHaveLength(1);
    expect(after.exercises[0].sets).toHaveLength(1);
  });

  it('refuses to empty a workout, and writes nothing when it refuses', async () => {
    const db = await freshDb();
    const id = await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const draft = draftFromWorkout((await loadWorkout(db, id))!);
    draft.name = 'Changed';
    draft.exercises = [];
    await expect(saveWorkoutEdit(db, draft)).rejects.toBeInstanceOf(WorkoutEditError);
    expect((await loadWorkout(db, id))!.workout.name).not.toBe('Changed');
  });

  it('rolls back everything if a write fails part-way', async () => {
    const db = await freshDb();
    const id = await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const draft = draftFromWorkout((await loadWorkout(db, id))!);
    draft.name = 'Changed';
    draft.exercises[0].exercise_id = 'no-such-exercise'; // fails the foreign key
    await expect(saveWorkoutEdit(db, draft)).rejects.toThrow();
    const after = (await loadWorkout(db, id))!;
    expect(after.workout.name).not.toBe('Changed');
    expect(after.exercises[0].exercise.id).toBe(BENCH);
  });

  it('refuses the workout in progress', async () => {
    const db = await freshDb();
    const w = await startWorkout(db);
    const draft = draftFromWorkout((await loadWorkout(db, w.id))!);
    draft.exercises = [{ id: 'x', exercise_id: BENCH, notes: null, scheme_id: null, sets: [] }];
    await expect(saveWorkoutEdit(db, { ...draft, exercises: [] })).rejects.toBeInstanceOf(WorkoutEditError);
  });
});

describe('startFromWorkout (Repeat)', () => {
  it('starts a new workout with the same exercises and done sets, not linked to a routine', async () => {
    const db = await freshDb();
    const id = await logged(db, '2026-03-01T10:00:00Z', [[100, 5], [100, 5]]);
    const w = await startFromWorkout(db, id, new Date('2026-03-08T10:00:00Z'), 'kg');
    const full = (await loadWorkout(db, w.id))!;
    expect(full.workout).toMatchObject({ status: 'active', routine_id: null });
    expect(full.exercises.map((e) => e.exercise.id)).toEqual([BENCH]);
    expect(full.exercises[0].sets.map((s) => [s.completed, s.weight_kg, s.target_rep_min])).toEqual([
      [0, 100, 5],
      [0, 100, 5],
    ]);
  });
});

describe('loadLastDone', () => {
  it('maps each exercise to the start of its latest workout with a completed set', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    await logged(db, '2026-03-08T10:00:00Z', [[105, 5]]);
    const m = await loadLastDone(db);
    expect(m.get(BENCH)).toBe(Date.parse('2026-03-08T10:00:00Z'));
    expect(m.size).toBe(1);
  });

  it('ignores an exercise that was added but never completed', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const w = await startWorkout(db, { now: new Date('2026-03-08T10:00:00Z') });
    await addExercise(db, w.id, CURL, plan(2), 'kg');
    await finishWorkout(db, w.id, new Date('2026-03-08T11:00:00Z'));
    const m = await loadLastDone(db);
    expect(m.has(CURL)).toBe(false);
    expect(m.get(BENCH)).toBe(Date.parse('2026-03-01T10:00:00Z'));
  });
});

describe('lastSession', () => {
  it('returns the completed sets of the latest finished workout with this exercise', async () => {
    const db = await freshDb();
    expect(await lastSession(db, BENCH)).toBeNull();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    await logged(db, '2026-03-08T10:00:00Z', [[105, 5], [110, 3]]);
    await logged(db, '2026-03-09T10:00:00Z', [[20, 10]], CURL);
    const s = (await lastSession(db, BENCH))!;
    expect(s.startedAt).toBe(new Date('2026-03-08T10:00:00Z').toISOString());
    expect(s.localDate).toMatch(/^2026-03-0[78]$/);
    expect(s.sets.map((x) => [x.weight_kg, x.reps])).toEqual([
      [105, 5],
      [110, 3],
    ]);
  });

  it('skips a later workout where the exercise was added but nothing completed, and the active one', async () => {
    const db = await freshDb();
    await logged(db, '2026-03-01T10:00:00Z', [[100, 5]]);
    const skipped = await startWorkout(db, { now: new Date('2026-03-08T10:00:00Z') });
    await addExercise(db, skipped.id, BENCH, plan(2), 'kg');
    await finishWorkout(db, skipped.id, new Date('2026-03-08T11:00:00Z'));
    const active = await startWorkout(db, { now: new Date('2026-03-09T10:00:00Z') });
    await addExercise(db, active.id, BENCH, plan(1), 'kg');
    const set = (await loadWorkout(db, active.id))!.exercises[0].sets[0];
    await updateSet(db, set.id, { weight_kg: 120, weight_input: 120, input_unit: 'kg', reps: 1 });
    await completeSet(db, set.id, true, new Date('2026-03-09T10:05:00Z'));
    expect((await lastSession(db, BENCH))!.sets.map((x) => x.weight_kg)).toEqual([100]);
  });
});
