import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { seedExerciseId } from '@/data/exercises';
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
  pickerResult.take();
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

  it('adds picked exercises with the default plan, adds and deletes sets, and saves', async () => {
    pickerResult.set([BENCH]);
    await setup();
    expect(await screen.findByText('Bench Press (Barbell)')).toBeOnTheScreen();
    // Default plan: 3 working sets of the Profile rep range.
    expect(screen.getAllByTestId('routine-set-row')).toHaveLength(3);
    expect(screen.getAllByTestId('routine-rep-min')[0].props.value).toBe('8');
    expect(screen.getAllByTestId('routine-rep-max')[0].props.value).toBe('12');

    await fireEvent.press(screen.getByTestId('routine-add-set'));
    expect(screen.getAllByTestId('routine-set-row')).toHaveLength(4);

    // Set 1 → warm-up, then delete set 4.
    await fireEvent.press(button('Set 1 options'));
    await fireEvent.press(button('Warm-up'));
    await fireEvent.press(button('Set 3 options'));
    await fireEvent.press(button('Delete set'));
    expect(screen.getAllByTestId('routine-set-row')).toHaveLength(3);

    await fireEvent.changeText(screen.getAllByTestId('routine-rep-min')[1], '5');
    await fireEvent.changeText(screen.getAllByTestId('routine-rep-max')[1], '8');
    await fireEvent.changeText(screen.getByTestId('routine-name'), 'Push');
    await fireEvent.press(screen.getByTestId('routine-save'));

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    const [summary] = await listRoutines(mockDb);
    expect(summary.routine.name).toBe('Push');
    const full = await getRoutine(mockDb, summary.routine.id);
    const sets = full!.exercises[0].sets;
    expect(sets.map((s) => s.type)).toEqual(['warmup', 'working', 'working']);
    expect([sets[1].rep_min, sets[1].rep_max]).toEqual([5, 8]);
  });

  it('blocks a rep range with min above max', async () => {
    pickerResult.set([BENCH]);
    await setup();
    await screen.findByText('Bench Press (Barbell)');
    await fireEvent.changeText(screen.getByTestId('routine-name'), 'Push');
    await fireEvent.changeText(screen.getAllByTestId('routine-rep-min')[0], '15');
    await fireEvent.press(screen.getByTestId('routine-save'));
    expect(screen.getByText('A rep range has min above max.')).toBeOnTheScreen();
    expect(await listRoutines(mockDb)).toHaveLength(0);
  });
});
