import { act, render, waitFor } from '@testing-library/react-native';

import { loadWorkout } from '@/db/workouts';
import * as repo from '@/db/workouts';
import { listWorkouts } from '@/db/history';
import { seedExerciseId } from '@/data/exercises';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { createTestDb } from '@/test/nodeDb';

import { ActiveWorkoutProvider, useActiveWorkout } from '../ActiveWorkoutContext';
import { SettingsProvider } from '../SettingsContext';

let mockDb: Db;
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
let mockSeq = 0;
jest.mock('@/lib/id', () => ({ newId: () => `id${++mockSeq}` }));

let workout: ReturnType<typeof useActiveWorkout>;
function Probe() {
  // eslint-disable-next-line react-hooks/globals
  workout = useActiveWorkout();
  return null;
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
});

it('finish waits for a flush that is still writing', async () => {
  const w = await repo.startWorkout(mockDb);
  const plan = { type: 'working' as const, target_rep_min: 8, target_rep_max: 12, target_to_failure: false, target_rir: null, rest_after_s: 0 };
  await repo.addExercise(mockDb, w.id, seedExerciseId('barbell-bench-press'), [plan, plan]);
  const [a, b] = (await loadWorkout(mockDb, w.id))!.exercises[0].sets;
  await repo.completeSet(mockDb, a.id, true);
  await repo.completeSet(mockDb, b.id, true);

  await render(
    <SettingsProvider>
      <ActiveWorkoutProvider>
        <Probe />
      </ActiveWorkoutProvider>
    </SettingsProvider>,
  );
  await waitFor(() => expect(workout.full).not.toBeNull());

  // The first write hangs, so the second set's write is still queued inside the timer's flush.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const original = repo.updateSet;
  const spy = jest.spyOn(repo, 'updateSet').mockImplementationOnce(async (...args) => {
    await held;
    return original(...args);
  });

  await act(async () => {
    workout.patchSet(a.id, { weight_kg: 100, reps: 10 });
    workout.patchSet(b.id, { weight_kg: 100, reps: 10 });
  });
  await waitFor(() => expect(spy).toHaveBeenCalled());

  await act(async () => {
    const finished = workout.finish();
    setTimeout(release, 20);
    await finished;
    // The total has to be complete as soon as finish resolves.
    const { items } = await listWorkouts(mockDb);
    expect(items[0].volumeKg).toBe(2000);
  });
});
