import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { seedExerciseId } from '@/data/exercises';
import { getRoutine, saveRoutine, startFromRoutine, workoutShape } from '@/db/routines';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { completeSet, finishWorkout, loadWorkout, startWorkout, addExercise, updateSet, type PlannedSet } from '@/db/workouts';
import { isEmptySet } from '@/lib/load';
import { finishResult } from '@/state/finishResult';
import { SettingsProvider } from '@/state/SettingsContext';
import { UndoProvider } from '@/state/UndoContext';
import { createTestDb } from '@/test/nodeDb';

import PastWorkout from '../workout/[id]';
import EditWorkout, { parseStart } from '../workout/edit';

let mockDb: Db;
let mockParams: Record<string, string> = {};
/** Mirrors usePreventRemove: while it's on, back() asks instead of leaving. */
const mockGuard: { on: boolean; cb: ((e: { repeat: () => void }) => void) | null } = { on: false, cb: null };
const mockRouter = {
  back: jest.fn(() => {
    if (mockGuard.on && mockGuard.cb) mockGuard.cb({ repeat: () => mockRouter.left() });
    else mockRouter.left();
  }),
  left: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('react-native-health-connect', () => ({ SdkAvailabilityStatus: {} }));
jest.mock('@/health/HealthContext', () => ({ useHealthOnFocus: () => ({ granted: [] }) }));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/state/ActiveWorkoutContext', () => ({ useActiveWorkout: () => ({ startRepeat: jest.fn() }) }));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, []),
  usePreventRemove: (on: boolean, cb: (e: { repeat: () => void }) => void) => {
    mockGuard.on = on;
    mockGuard.cb = cb;
    return () => {
      mockGuard.on = false;
    };
  },
}));

const BENCH = seedExerciseId('barbell-bench-press');
const FLY = seedExerciseId('cable-fly');
const plan = (n: number): PlannedSet[] =>
  Array.from({ length: n }, () => ({ type: 'working', target_rep_min: 5, target_rep_max: 8, target_to_failure: false, target_rir: null, rest_after_s: 120 }));

async function logBench(at: string, kg: number, reps = 5) {
  const now = new Date(at);
  const w = await startWorkout(mockDb, { now });
  await addExercise(mockDb, w.id, BENCH, plan(1), 'kg');
  const s = (await loadWorkout(mockDb, w.id))!.exercises[0].sets[0];
  await updateSet(mockDb, s.id, { weight_kg: kg, weight_input: kg, input_unit: 'kg', reps });
  await completeSet(mockDb, s.id, true, now);
  await finishWorkout(mockDb, w.id, new Date(now.getTime() + 30 * 60_000));
  return w.id;
}

async function show(ui: React.ReactElement) {
  await render(
    <SettingsProvider>
      <UndoProvider>
        {ui}
        <DialogHost />
      </UndoProvider>
    </SettingsProvider>,
  );
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  jest.clearAllMocks();
  mockGuard.on = false;
});
afterEach(() => act(() => resetDialogs()));

describe('Workout summary', () => {
  it('shows the PRs, the totals, and a Save as routine card for a workout without a routine', async () => {
    await logBench('2026-03-01T10:00:00Z', 100);
    const id = await logBench('2026-03-03T10:00:00Z', 105);
    mockParams = { id, summary: '1' };
    await show(<PastWorkout />);
    expect(await screen.findByText('Workout complete')).toBeOnTheScreen();
    expect(await screen.findByTestId('pr-count')).toHaveTextContent(/4 RECORDS/);
    expect(screen.getAllByText(/new heaviest 105 kg \(was 100 kg\)/)).toHaveLength(2); // summary card and set row
    expect(screen.getByTestId('workout-stats')).toHaveTextContent(/1 set · 30:00/);
    expect(screen.getAllByTestId('past-set')[0]).toHaveTextContent('105 kg × 5');
    expect(await screen.findByTestId('save-as-routine')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('summary-done'));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('shows no records for the first session, and says why', async () => {
    const id = await logBench('2026-03-01T10:00:00Z', 100);
    mockParams = { id, summary: '1' };
    await show(<PastWorkout />);
    expect(await screen.findByText(/first session sets the baseline/)).toBeOnTheScreen();
    expect(screen.queryByTestId('pr-count')).toBeNull();
  });

  it('offers to update the routine as a card, and updates it', async () => {
    const routineId = await saveRoutine(mockDb, {
      id: null,
      name: 'Push',
      notes: null,
      folder: null,
      exercises: [{ exercise_id: BENCH, notes: null, sets: [{ type: 'working', rep_min: 5, rep_max: 8, to_failure: false, rest_after_s: 120 }] }],
    });
    const w = await startFromRoutine(mockDb, routineId);
    await addExercise(mockDb, w.id, FLY, plan(1), 'kg');
    const full = (await loadWorkout(mockDb, w.id))!;
    await updateSet(mockDb, full.exercises[0].sets[0].id, { weight_kg: 100, reps: 5 });
    await completeSet(mockDb, full.exercises[0].sets[0].id, true);
    finishResult.set(w.id, await workoutShape(mockDb, w.id));
    await finishWorkout(mockDb, w.id);

    mockParams = { id: w.id, summary: '1' };
    await show(<PastWorkout />);
    expect(await screen.findByText('Update “Push”?')).toBeOnTheScreen();
    expect(screen.getByTestId('routine-diff')).toHaveTextContent('1 exercise added (Cable Fly).');
    await fireEvent.press(screen.getByTestId('update-routine'));
    expect(await screen.findByTestId('routine-updated')).toBeOnTheScreen();
    expect((await getRoutine(mockDb, routineId))!.exercises).toHaveLength(2);
  });

  it('opens the workout in progress instead of showing it', async () => {
    const w = await startWorkout(mockDb);
    mockParams = { id: w.id };
    await show(<PastWorkout />);
    await act(async () => {});
    expect(mockRouter.replace).toHaveBeenCalledWith('/workout/active');
  });
});

describe('Edit workout', () => {
  it('Cancel with no changes just leaves', async () => {
    const id = await logBench('2026-03-01T10:00:00Z', 100);
    mockParams = { id };
    await show(<EditWorkout />);
    await screen.findByText('Edit workout');
    await fireEvent.press(screen.getByTestId('edit-cancel'));
    expect(mockRouter.left).toHaveBeenCalled();
  });

  it('Cancel after a change asks first, and Discard leaves without saving', async () => {
    const id = await logBench('2026-03-01T10:00:00Z', 100);
    mockParams = { id };
    await show(<EditWorkout />);
    await screen.findByText('Edit workout');
    await fireEvent.changeText(screen.getByLabelText('Reps'), '9');
    await fireEvent.press(screen.getByTestId('edit-cancel'));
    expect(screen.getByText('Discard changes?')).toBeOnTheScreen();
    expect(mockRouter.left).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
    expect(mockRouter.left).toHaveBeenCalled();
    expect((await loadWorkout(mockDb, id))!.exercises[0].sets[0].reps).toBe(5);
  });

  it('saves changed reps and a new name', async () => {
    const id = await logBench('2026-03-01T10:00:00Z', 100);
    mockParams = { id };
    await show(<EditWorkout />);
    await screen.findByText('Edit workout');
    await fireEvent.changeText(screen.getByTestId('edit-name'), 'Bench day');
    await fireEvent.changeText(screen.getByLabelText('Reps'), '9');
    await fireEvent.press(screen.getByTestId('edit-save'));
    await act(async () => {});
    const full = (await loadWorkout(mockDb, id))!;
    expect(full.workout.name).toBe('Bench day');
    expect(full.exercises[0].sets[0].reps).toBe(9);
    expect(mockRouter.left).toHaveBeenCalled();
  });

  it('warns before dropping an unticked set', async () => {
    const id = await logBench('2026-03-01T10:00:00Z', 100);
    mockParams = { id };
    await show(<EditWorkout />);
    await screen.findByText('Edit workout');
    await fireEvent.press(screen.getByTestId('edit-add-set'));
    await fireEvent.press(screen.getAllByTestId('set-check')[1]);
    await fireEvent.press(screen.getByTestId('edit-save'));
    expect(await screen.findByText('1 set is unticked or empty and will be removed.')).toBeOnTheScreen();
  });
});

describe('edit helpers', () => {
  it('parses local dates and times and rejects bad ones', () => {
    expect(parseStart('2026-02-20', '18:30')!.getTime()).toBe(new Date(2026, 1, 20, 18, 30).getTime());
    expect(parseStart('2026-2-5', '7.05')!.getTime()).toBe(new Date(2026, 1, 5, 7, 5).getTime());
    expect(parseStart('2026-02-31', '18:30')).toBeNull();
    expect(parseStart('20/02/2026', '18:30')).toBeNull();
    expect(parseStart('2026-02-20', '25:00')).toBeNull();
  });

  it('treats a set with nothing typed as empty', () => {
    const base = { reps: null, reps_left: null, reps_right: null, duration_s: null, distance_m: null };
    expect(isEmptySet(base as never)).toBe(true);
    expect(isEmptySet({ ...base, reps: 0 } as never)).toBe(false);
  });
});
