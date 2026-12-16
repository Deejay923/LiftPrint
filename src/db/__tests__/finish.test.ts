/**
 * @jest-environment node
 */
import { seedExerciseId } from '@/data/exercises';
import { createTestDb } from '@/test/nodeDb';

import { saveBodyweight } from '../bodyweight';
import { migrateDb } from '../schema';
import { addExercise, completeSet, finishWorkout, loadWorkout, startWorkout, updateSet, type PlannedSet } from '../workouts';

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));

const plan: PlannedSet[] = Array.from({ length: 3 }, () => ({
  type: 'working' as const,
  target_rep_min: 8,
  target_rep_max: 12,
  target_to_failure: false,
  target_rir: null,
  rest_after_s: 90,
}));

async function start(slug: string) {
  const db = createTestDb();
  await migrateDb(db);
  const w = await startWorkout(db);
  await addExercise(db, w.id, seedExerciseId(slug), plan);
  const sets = async () => (await loadWorkout(db, w.id))!.exercises.flatMap((e) => e.sets);
  return { db, id: w.id, sets };
}

describe('finishWorkout', () => {
  it('keeps unticked sets with reps typed, half reps included, and drops blank ones', async () => {
    const { db, id, sets } = await start('barbell-bench-press');
    const [a, b] = await sets();
    await completeSet(db, a.id, true);
    await updateSet(db, b.id, { weight_kg: 60, reps: 7.5 });
    expect(await finishWorkout(db, id)).toEqual({ completedSets: 2 });
    expect((await sets()).map((s) => [s.id, s.completed, s.reps])).toEqual([
      [a.id, 1, null],
      [b.id, 1, 7.5],
    ]);
  });

  it('gives an unticked bodyweight set the latest weigh-in', async () => {
    const { db, id, sets } = await start('pull-up');
    await saveBodyweight(db, 80, 80, 'kg');
    await updateSet(db, (await sets())[0].id, { reps: 6 });
    await finishWorkout(db, id);
    expect((await sets()).map((s) => [s.reps, s.bodyweight_kg])).toEqual([[6, 80]]);
  });
});
