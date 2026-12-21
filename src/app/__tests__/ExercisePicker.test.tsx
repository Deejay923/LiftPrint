import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { SEED_EXERCISES, seedExerciseId } from '@/data/exercises';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { addExercise, completeSet, finishWorkout, loadWorkout, startWorkout, updateSet, type PlannedSet } from '@/db/workouts';
import { pickerResult } from '@/state/pickerResult';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

import ExercisePicker from '../exercise/picker';

let mockDb: Db;
let mockParams: Record<string, string> = {};
const mockRouter = { back: jest.fn(), push: jest.fn() };

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/state/ActiveWorkoutContext', () => ({
  NoActiveWorkoutError: class extends Error {},
  useActiveWorkout: () => ({ full: null, addExercises: jest.fn(), replaceExercise: jest.fn() }),
}));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, []),
}));

const nameOf = (slug: string) => SEED_EXERCISES.find((e) => e.slug === slug)!.name;
const SEATED = seedExerciseId('seated-cable-row');
const WIDE = seedExerciseId('wide-grip-seated-row');

/** One finished workout with a completed 60 kg × 8 set of the exercise. */
async function logSet(exerciseId: string, at: string) {
  const now = new Date(at);
  const w = await startWorkout(mockDb, { now });
  const plan: PlannedSet[] = [{ type: 'working', target_rep_min: 8, target_rep_max: 12, target_to_failure: false, target_rir: null, rest_after_s: 90 }];
  await addExercise(mockDb, w.id, exerciseId, plan, 'kg');
  const set = (await loadWorkout(mockDb, w.id))!.exercises[0].sets[0];
  await updateSet(mockDb, set.id, { weight_kg: 60, weight_input: 60, input_unit: 'kg', reps: 8 });
  await completeSet(mockDb, set.id, true, now);
  await finishWorkout(mockDb, w.id, new Date(now.getTime() + 30 * 60_000));
}

async function setup(query: string) {
  await render(
    <SettingsProvider>
      <ExercisePicker />
      <DialogHost />
    </SettingsProvider>,
  );
  await screen.findAllByTestId('movement-row');
  await fireEvent.changeText(screen.getByTestId('exercise-search'), query);
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  mockParams = { for: 'routine' };
  mockRouter.back.mockClear();
  pickerResult.take('routine');
});
afterEach(() => act(() => resetDialogs()));

describe('Exercise picker: movement rows and the way chooser', () => {
  it('a scoped row opens the chooser on its preset, a chip switches the way, Add selects it', async () => {
    await setup('cable row');
    expect(screen.getByText('Row · Cable · 3 ways')).toBeOnTheScreen();
    // Never done: no quick-add.
    expect(screen.queryByTestId('movement-quick-add')).toBeNull();

    await fireEvent.press(screen.getByTestId('movement-row'));
    expect(await screen.findByTestId('way-chooser')).toBeOnTheScreen();
    // Equipment is settled by the search, so only the axes left to pick show.
    expect(screen.queryByTestId('way-chip-equipment-cable')).toBeNull();
    expect(screen.getByTestId('way-chooser-name')).toHaveTextContent(nameOf('seated-cable-row'));
    expect(screen.getByTestId('way-chooser-last')).toHaveTextContent('Not done yet');

    await fireEvent.press(screen.getByTestId('way-chip-grip-wide'));
    await waitFor(() => expect(screen.getByTestId('way-chooser-name')).toHaveTextContent(nameOf('wide-grip-seated-row')));
    await fireEvent.press(screen.getByTestId('way-chooser-action'));
    expect(screen.queryByTestId('way-chooser')).toBeNull();

    await fireEvent.press(screen.getByTestId('add-selected'));
    expect(pickerResult.take('routine')).toEqual({ ids: [WIDE], replace: undefined });
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('opens on the last-done way with its last set, and the + toggles that way', async () => {
    await logSet(SEATED, '2026-03-08T10:00:00Z');
    await setup('cable row');
    expect(await screen.findByText(/^last: /)).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('movement-quick-add'));
    expect(screen.getByTestId('add-selected')).toHaveTextContent('Add 1 exercise');
    await fireEvent.press(screen.getByTestId('movement-quick-add'));
    expect(screen.queryByTestId('add-selected')).toBeNull();

    await fireEvent.press(screen.getByTestId('movement-row'));
    await waitFor(() => expect(screen.getByTestId('way-chooser-last')).toHaveTextContent(/^Last: 60 kg × 8, /));
    expect(screen.getByTestId('way-chooser-name')).toHaveTextContent(nameOf('seated-cable-row'));
  });

  it('in replace mode the + and the chooser button replace at once', async () => {
    await logSet(SEATED, '2026-03-08T10:00:00Z');
    mockParams = { for: 'routine', replace: 'k1' };
    await setup('cable row');
    await fireEvent.press(await screen.findByTestId('movement-quick-add'));
    expect(pickerResult.take('routine')).toEqual({ ids: [SEATED], replace: 'k1' });

    await fireEvent.press(screen.getByTestId('movement-row'));
    await fireEvent.press(await screen.findByTestId('way-chip-grip-wide'));
    expect(screen.getByTestId('way-chooser-action')).toHaveTextContent('Replace');
    await fireEvent.press(screen.getByTestId('way-chooser-action'));
    expect(pickerResult.take('routine')).toEqual({ ids: [WIDE], replace: 'k1' });
  });

  it('a query naming one way lists that exercise on its own', async () => {
    await setup('wide cable row');
    expect(screen.queryByTestId('movement-row')).toBeNull();
    expect(screen.getByText(nameOf('wide-grip-seated-row'))).toBeOnTheScreen();
  });
});

describe('Exercise picker: the chooser Last line', () => {
  it('a way done only in the workout in progress reads "in this workout", not "Not done yet"', async () => {
    const now = new Date('2026-03-10T10:00:00Z');
    const w = await startWorkout(mockDb, { now });
    const plan: PlannedSet[] = [{ type: 'working', target_rep_min: 8, target_rep_max: 12, target_to_failure: false, target_rir: null, rest_after_s: 90 }];
    await addExercise(mockDb, w.id, SEATED, plan, 'kg');
    const set = (await loadWorkout(mockDb, w.id))!.exercises[0].sets[0];
    await updateSet(mockDb, set.id, { weight_kg: 60, weight_input: 60, input_unit: 'kg', reps: 8 });
    await completeSet(mockDb, set.id, true, now);

    await setup('cable row');
    await fireEvent.press(await screen.findByTestId('movement-row'));
    await waitFor(() => expect(screen.getByTestId('way-chooser-name')).toHaveTextContent(nameOf('seated-cable-row')));
    await waitFor(() => expect(screen.getByTestId('way-chooser-last')).toHaveTextContent('Last: in this workout'));
    // Another way, never done: still "Not done yet".
    await fireEvent.press(screen.getByTestId('way-chip-grip-wide'));
    await waitFor(() => expect(screen.getByTestId('way-chooser-last')).toHaveTextContent('Not done yet'));
  });
});
