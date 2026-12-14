import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { seedExerciseId } from '@/data/exercises';
import { getExercise } from '@/db/exercises';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { addExercise, completeSet, finishWorkout, loadWorkout, startWorkout, updateSet, type PlannedSet } from '@/db/workouts';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

import ExercisePage from '../exercise/[id]';

let mockDb: Db;
let mockParams: Record<string, string> = {};
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/state/ActiveWorkoutContext', () => ({ useActiveWorkout: () => ({ full: null, reload: jest.fn(), setPerSide: jest.fn() }) }));
jest.mock('@/lib/photos', () => ({ photoUri: () => null, pickPhoto: jest.fn(), deletePhoto: jest.fn(), PhotoPermissionError: class extends Error {} }));
// The animation runs on Reanimated's UI thread; here it only needs to show up.
jest.mock('@/components/ExerciseAnimation', () => ({
  ExerciseAnimation: ({ label }: { label: string }) => {
    const { Text: RNText } = jest.requireActual<typeof import('react-native')>('react-native');
    return <RNText testID="exercise-animation">{label}</RNText>;
  },
}));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, []),
}));

const BENCH = seedExerciseId('barbell-bench-press');
const plan: PlannedSet[] = [{ type: 'working', target_rep_min: 5, target_rep_max: 8, target_to_failure: false, target_rir: null, rest_after_s: 120 }];

async function logBench(at: string, kg: number, reps = 5) {
  const now = new Date(at);
  const w = await startWorkout(mockDb, { now, name: `Push ${at.slice(5, 10)}` });
  await addExercise(mockDb, w.id, BENCH, plan, 'kg');
  const s = (await loadWorkout(mockDb, w.id))!.exercises[0].sets[0];
  await updateSet(mockDb, s.id, { weight_kg: kg, weight_input: kg, input_unit: 'kg', reps });
  await completeSet(mockDb, s.id, true, now);
  await finishWorkout(mockDb, w.id, new Date(now.getTime() + 30 * 60_000));
  return w.id;
}

async function show() {
  await render(
    <SettingsProvider>
      <ExercisePage />
      <DialogHost />
    </SettingsProvider>,
  );
  await screen.findByTestId('exercise-title');
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  jest.clearAllMocks();
});
afterEach(() => act(() => resetDialogs()));

describe('Exercise page', () => {
  it('About: written steps, cues, mistakes, the animation, and the soreness note', async () => {
    mockParams = { id: BENCH };
    await show();
    expect(screen.getByText('How to do it')).toBeTruthy();
    expect(screen.getByText(/Lie on the bench with your eyes under the bar/)).toBeTruthy();
    expect(screen.getByText('Common mistakes')).toBeTruthy();
    expect(screen.getByTestId('exercise-animation')).toBeTruthy();
    expect(screen.getByTestId('soreness-note')).toBeTruthy();
  });

  it('Watch how opens a YouTube search for the exercise', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockParams = { id: BENCH };
    await show();
    await fireEvent.press(screen.getByTestId('watch-how'));
    expect(open).toHaveBeenCalledWith(expect.stringContaining('youtube.com/results?search_query=Bench%20Press%20(Barbell)%20proper%20form'));
  });

  it('exercises without an animation still get their written steps', async () => {
    mockParams = { id: seedExerciseId('leg-curl') };
    await show();
    expect(screen.queryByTestId('exercise-animation')).toBeNull();
    expect(screen.getByText(/Adjust the machine so your knees line up with the pivot/)).toBeTruthy();
  });

  it('toggling Compound saves the override', async () => {
    mockParams = { id: seedExerciseId('cable-fly') };
    await show();
    await fireEvent.press(screen.getByLabelText('Compound'));
    await screen.findByText('✓ Compound', { exact: false });
    expect((await getExercise(mockDb, seedExerciseId('cable-fly')))!.compound_override).toBe(1);
  });

  it('History lists sessions newest first and opens the workout', async () => {
    await logBench('2026-03-01T10:00:00Z', 100);
    const second = await logBench('2026-03-04T10:00:00Z', 105);
    mockParams = { id: BENCH, tab: 'history' };
    await show();
    const sessions = await screen.findAllByTestId('exercise-session');
    expect(sessions).toHaveLength(2);
    expect(screen.getAllByText(/105 kg × 5/).length).toBeGreaterThan(0);
    await fireEvent.press(sessions[0]);
    expect(mockRouter.push).toHaveBeenCalledWith(`/workout/${second}`);
  });

  it('Records shows the bests with a chart, and an empty state before any history', async () => {
    mockParams = { id: BENCH, tab: 'records' };
    await show();
    expect(screen.getByText('No records yet')).toBeTruthy();
  });

  it('Records lists heaviest and the rep table', async () => {
    await logBench('2026-03-01T10:00:00Z', 100, 5);
    await logBench('2026-03-04T10:00:00Z', 105, 3);
    mockParams = { id: BENCH, tab: 'records' };
    await show();
    await screen.findByText('Personal records');
    expect(screen.getAllByText('Heaviest')).toHaveLength(2); // chart toggle + record row
    expect(screen.getAllByText('105 kg').length).toBeGreaterThan(0);
    expect(screen.getByText('Best by reps')).toBeTruthy();
    expect(screen.getByText('5+ reps')).toBeTruthy();
    expect(screen.getByTestId('line-chart')).toBeTruthy();
  });
});
