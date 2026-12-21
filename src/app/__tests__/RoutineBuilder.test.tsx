import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { SEED_EXERCISES, seedExerciseId } from '@/data/exercises';
import { getRoutine, listRoutines } from '@/db/routines';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { pickerResult } from '@/state/pickerResult';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

import RoutineBuilder from '../routine/[id]';

let mockDb: Db;
const mockRouter = { back: jest.fn(), push: jest.fn() };
let mockParams: Record<string, string> = { id: 'new' };

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  // Runs once on mount, like the first focus.
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, []),
  usePreventRemove: () => () => {},
}));

const BENCH = seedExerciseId('barbell-bench-press');
const DB_BENCH_NAME = SEED_EXERCISES.find((e) => e.slug === 'dumbbell-bench-press')!.name;

async function setup() {
  await render(
    <SettingsProvider>
      <RoutineBuilder />
      <DialogHost />
    </SettingsProvider>,
  );
  await screen.findByText(/New routine|Edit routine/);
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  mockParams = { id: 'new' };
  mockRouter.back.mockClear();
  pickerResult.take('routine');
});
afterEach(() => act(() => resetDialogs()));

describe('Routine builder', () => {
  it('refuses to save without a name or exercises', async () => {
    await setup();
    await fireEvent.press(screen.getByTestId('routine-save'));
    expect(screen.getByText('Give the routine a name.')).toBeOnTheScreen();
    await fireEvent.press(button('OK'));

    await fireEvent.changeText(screen.getByTestId('routine-name'), 'Push');
    await fireEvent.press(screen.getByTestId('routine-save'));
    expect(screen.getByText('Add at least one exercise.')).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('adds picked exercises with their scheme, adds, removes and deletes sets, and saves', async () => {
    pickerResult.set('routine', [BENCH]);
    await setup();
    expect(await screen.findByText('Bench Press (Barbell)')).toBeOnTheScreen();
    // A compound gets the Profile compound default: Heavy compound, 4 × 5–8.
    expect(screen.getByText(/Heavy compound/)).toBeOnTheScreen();
    expect(screen.getAllByTestId('routine-set-row')).toHaveLength(4);
    expect(screen.getAllByTestId('routine-rep-min')[0].props.value).toBe('5');
    expect(screen.getAllByTestId('routine-rep-max')[0].props.value).toBe('8');

    await fireEvent.press(screen.getByTestId('routine-add-set'));
    expect(screen.getAllByTestId('routine-set-row')).toHaveLength(5);
    await fireEvent.press(screen.getByTestId('routine-remove-set'));
    expect(screen.getAllByTestId('routine-set-row')).toHaveLength(4);

    // Set 1 → warm-up, then delete the last working set (now labelled 3).
    await fireEvent.press(button('Set 1 options'));
    await fireEvent.press(button('Warm-up'));
    await fireEvent.press(button('Set 3 options'));
    await fireEvent.press(button('Delete set'));
    expect(screen.getAllByTestId('routine-set-row')).toHaveLength(3);

    await fireEvent.changeText(screen.getAllByTestId('routine-rep-min')[1], '6');
    await fireEvent.changeText(screen.getAllByTestId('routine-rep-max')[1], '10');
    await fireEvent.changeText(screen.getByTestId('routine-name'), 'Push');
    await fireEvent.press(screen.getByTestId('routine-save'));

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    const [summary] = await listRoutines(mockDb);
    expect(summary.routine.name).toBe('Push');
    const full = await getRoutine(mockDb, summary.routine.id);
    expect(full!.exercises[0].re.scheme_id).toBe('builtin:heavy');
    const sets = full!.exercises[0].sets;
    expect(sets.map((s) => s.type)).toEqual(['warmup', 'working', 'working']);
    expect([sets[1].rep_min, sets[1].rep_max, sets[1].rir]).toEqual([6, 10, 2]);
  });

  it('plans only sets and rest for a timed exercise like a carry, with no rep range or scheme', async () => {
    pickerResult.set('routine', [seedExerciseId('farmers-carry')]);
    await setup();
    expect(await screen.findByText("Farmer's Carry (Dumbbell)")).toBeOnTheScreen();
    expect(screen.getAllByTestId('routine-set-row').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('routine-rep-min')).toBeNull();
    expect(screen.queryByText('Reps')).toBeNull();
    expect(screen.getAllByTestId('routine-rest').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('routine-scheme')).toBeNull();
    await fireEvent.press(button("Farmer's Carry (Dumbbell) options"));
    expect(screen.queryByText('Rep range…')).toBeNull();
    expect(screen.queryByText('Set scheme…')).toBeNull();
  });

  it('switches the way in the chooser and keeps the sets', async () => {
    pickerResult.set('routine', [BENCH]);
    await setup();
    await screen.findByText('Bench Press (Barbell)');
    await fireEvent.press(screen.getAllByTestId('routine-remove-set')[0]);
    await fireEvent.press(screen.getByTestId('way-chip'));
    await fireEvent.press(await screen.findByTestId('way-chip-equipment-dumbbell'));
    await fireEvent.press(screen.getByTestId('way-chooser-action'));
    expect(await screen.findByText(DB_BENCH_NAME)).toBeOnTheScreen();
    expect(screen.queryByText('Bench Press (Barbell)')).toBeNull();
    expect(screen.getAllByTestId('routine-set-row')).toHaveLength(3);
  });

  it('opens the picker in replace mode with similar suggestions for that exercise', async () => {
    pickerResult.set('routine', [BENCH]);
    await setup();
    await screen.findByText('Bench Press (Barbell)');
    mockRouter.push.mockClear();
    await fireEvent.press(button('Bench Press (Barbell) options'));
    await fireEvent.press(button('Replace exercise'));
    expect(mockRouter.push).toHaveBeenCalledWith(
      expect.stringMatching(/^\/exercise\/picker\?for=routine&replace=x\d+&similar=seed%3Abarbell-bench-press$/),
    );
  });

  it('blocks a rep range with min above max', async () => {
    pickerResult.set('routine', [BENCH]);
    await setup();
    await screen.findByText('Bench Press (Barbell)');
    await fireEvent.changeText(screen.getByTestId('routine-name'), 'Push');
    await fireEvent.changeText(screen.getAllByTestId('routine-rep-min')[0], '15');
    await fireEvent.press(screen.getByTestId('routine-save'));
    expect(screen.getByText('A rep range has min above max.')).toBeOnTheScreen();
    expect(await listRoutines(mockDb)).toHaveLength(0);
  });
});
