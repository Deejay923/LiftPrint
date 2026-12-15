import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { saveWeighIn } from '@/db/bodyweight';
import { addQuickEntry } from '@/db/diary';
import { migrateDb } from '@/db/schema';
import { saveSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { addDays, toLocalDate } from '@/lib/dates';
import { SettingsProvider } from '@/state/SettingsContext';
import { UndoProvider } from '@/state/UndoContext';
import { createTestDb } from '@/test/nodeDb';

import Today from '../(tabs)/index';

let mockDb: Db;
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn() };
const mockStart = jest.fn();

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));
jest.mock('@/health/useHealth', () => ({
  useHealth: () => ({ status: { kind: 'unavailable' }, day: null, updatedAt: null, granted: [], connected: false, refresh: jest.fn(), connect: jest.fn() }),
}));
jest.mock('@/health/useHealthSync', () => ({ useHealthSync: jest.fn() }));
jest.mock('@/hooks/useStartWorkout', () => ({
  useStartWorkout: () => ({ starting: null, startEmpty: jest.fn(), startRoutine: mockStart }),
}));
jest.mock('@/state/ActiveWorkoutContext', () => ({
  useActiveWorkout: () => ({ full: null, reload: jest.fn(), completedCount: () => 0, discard: jest.fn() }),
}));

async function show() {
  await render(
    <SettingsProvider>
      <UndoProvider>
        <Today />
        <DialogHost />
      </UndoProvider>
    </SettingsProvider>,
  );
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  jest.clearAllMocks();
});
afterEach(async () => {
  await act(async () => resetDialogs());
});

const quick = (kcal: number, protein: number) =>
  addQuickEntry(mockDb, { date: toLocalDate(), meal: 'lunch', name: 'x', kcal, protein, carbs: 10, fat: 5 });

describe('Today tab', () => {
  it('shows kcal left in the ring, and the protein against its goal', async () => {
    await quick(500, 40);
    await show();
    expect(await screen.findByText('Eaten 500 of 2,200 kcal')).toBeTruthy();
    expect(screen.getByTestId('ring-amount')).toHaveTextContent('1,700');
    expect(screen.getByTestId('ring-caption')).toHaveTextContent('kcal left');
    expect(screen.getByTestId('today-protein')).toHaveTextContent('Protein 40 / 150 g');
  });

  it('says over, not left, past the goal', async () => {
    await quick(2500, 40);
    await show();
    expect(await screen.findByText('Eaten 2,500 of 2,200 kcal')).toBeTruthy();
    expect(screen.getByTestId('ring-amount')).toHaveTextContent('300');
    expect(screen.getByTestId('ring-caption')).toHaveTextContent('kcal over');
  });

  it('judges today by the goals set for today, not by older ones', async () => {
    await saveSettings(mockDb, { kcalGoal: 1800 });
    await quick(500, 40);
    await show();
    expect(await screen.findByText('Eaten 500 of 1,800 kcal')).toBeTruthy();
  });

  it('hides carbs and fat in calories + protein mode', async () => {
    await saveSettings(mockDb, { nutritionMode: 'kcalProtein' });
    await show();
    await screen.findByTestId('today-protein');
    expect(screen.queryByText(/^Carbs/)).toBeNull();
    expect(screen.queryByText(/^Fat/)).toBeNull();
  });

  it('logs a weigh-in and shows it', async () => {
    await show();
    expect(await screen.findByTestId('weighin-today')).toHaveTextContent('Not logged today');
    await fireEvent.press(screen.getByTestId('weighin-log'));
    await fireEvent.changeText(screen.getByLabelText('Weight today'), '181.5');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('181.5 lb')).toBeTruthy();
    const row = await mockDb.getFirstAsync<{ weight_kg: number; weight_input: number; input_unit: string }>(`SELECT * FROM body_weights`);
    expect(row).toMatchObject({ weight_input: 181.5, input_unit: 'lb' });
    expect(row!.weight_kg).toBeCloseTo(82.33, 1);
  });

  it('saves an optional waist with the weigh-in (inches with lb), and shows it', async () => {
    await show();
    await fireEvent.press(await screen.findByTestId('weighin-log'));
    await fireEvent.changeText(screen.getByLabelText('Weight today'), '181.5');
    await fireEvent.changeText(screen.getByLabelText(/Waist \(optional\)/), '33.5');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('weighin-waist')).toHaveTextContent('Waist 33.5 in');
    const row = await mockDb.getFirstAsync<{ waist_cm: number; waist_input: number; input_unit: string }>(`SELECT * FROM body_measurements`);
    expect(row).toMatchObject({ waist_input: 33.5, input_unit: 'in' });
    expect(row!.waist_cm).toBeCloseTo(85.09, 1);
  });

  it('saves a weigh-in without a waist, and refuses a nonsense waist', async () => {
    await show();
    await fireEvent.press(await screen.findByTestId('weighin-log'));
    await fireEvent.changeText(screen.getByLabelText('Weight today'), '181.5');
    await fireEvent.changeText(screen.getByLabelText(/Waist \(optional\)/), 'abc');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText(/Enter your waist in in/)).toBeTruthy();
    expect(await mockDb.getAllAsync(`SELECT * FROM body_weights`)).toEqual([]);
    await fireEvent.changeText(screen.getByLabelText(/Waist \(optional\)/), '');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('181.5 lb')).toBeTruthy();
    expect(await mockDb.getAllAsync(`SELECT * FROM body_measurements`)).toEqual([]);
  });

  it('refuses a nonsense weight and keeps the sheet open', async () => {
    await show();
    await fireEvent.press(await screen.findByTestId('weighin-log'));
    await fireEvent.changeText(screen.getByLabelText('Weight today'), 'abc');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText(/Enter your weight in lb/)).toBeTruthy();
    expect(await mockDb.getAllAsync(`SELECT * FROM body_weights`)).toEqual([]);
  });

  it('shows the weekly trend once there are enough weigh-ins', async () => {
    const t = toLocalDate();
    for (const [d, kg] of [[-1, 80], [-3, 80], [-5, 80], [-8, 81], [-10, 81], [-12, 81]] as const) {
      await saveWeighIn(mockDb, addDays(t, d), kg, kg, 'kg');
    }
    await saveSettings(mockDb, { unit: 'kg' });
    await show();
    expect(await screen.findByText('−1.0 kg vs the 2 weeks before')).toBeTruthy();
  });

  it('says there are not enough weigh-ins yet', async () => {
    await show();
    expect(await screen.findByTestId('weighin-trend')).toHaveTextContent('Not enough weigh-ins yet');
  });

  it('suggests a routine and starts it', async () => {
    const T = '2026-01-01T00:00:00.000Z';
    const ex = (await mockDb.getFirstAsync<{ id: string }>(`SELECT id FROM exercises LIMIT 1`))!.id;
    await mockDb.runAsync(`INSERT INTO routines (id, name, position, created_at, updated_at) VALUES ('r', 'Upper', 0, ?, ?)`, T, T);
    await mockDb.runAsync(`INSERT INTO routine_exercises (id, routine_id, exercise_id, position, created_at, updated_at) VALUES ('re', 'r', ?, 0, ?, ?)`, ex, T, T);
    await show();
    expect(await screen.findByTestId('today-routine-Upper')).toHaveTextContent('Upper · 1 exercise');
    await fireEvent.press(screen.getByTestId('today-start-Upper'));
    expect(mockStart).toHaveBeenCalledWith('r');
  });

  it("shows today's finished workout instead of a suggestion", async () => {
    const T = new Date().toISOString();
    await mockDb.runAsync(`INSERT INTO workouts (id, name, started_at, ended_at, local_date, status, created_at, updated_at) VALUES ('w', 'Push day', ?, ?, ?, 'done', ?, ?)`, T, T, toLocalDate(), T, T);
    await show();
    expect(await screen.findByText('✓ Push day')).toBeTruthy();
    expect(screen.queryByTestId('today-workout')).toBeNull();
    await fireEvent.press(screen.getByTestId('today-workout-view-w'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/workout/[id]', params: { id: 'w' } });
  });

  describe('tips', () => {
    const overeatYesterday = async () => {
      const date = addDays(toLocalDate(), -1);
      for (const meal of ['lunch', 'dinner'] as const) {
        await addQuickEntry(mockDb, { date, meal, name: 'x', kcal: 1500, protein: 40, carbs: 10, fat: 5 });
      }
    };

    it('shows a tip, and Dismiss hides it for today', async () => {
      await overeatYesterday();
      await show();
      expect(await screen.findByTestId('tip-calories')).toHaveTextContent(/Yesterday was 3,000 kcal against 2,200/);
      await fireEvent.press(screen.getByTestId('tip-dismiss-calories'));
      expect(screen.queryByTestId('tip-calories')).toBeNull();
      const row = await mockDb.getFirstAsync<{ value: string }>(`SELECT value FROM settings WHERE key = 'tipsDismissed'`);
      expect(JSON.parse(row!.value)).toEqual({ date: toLocalDate(), ids: ['calories'] });
    });

    it("a tip dismissed yesterday comes back", async () => {
      await overeatYesterday();
      await saveSettings(mockDb, { tipsDismissed: { date: addDays(toLocalDate(), -1), ids: ['calories'] } });
      await show();
      expect(await screen.findByTestId('tip-calories')).toBeTruthy();
    });

    it("\"Don't show tips like this\" turns the rule off", async () => {
      await overeatYesterday();
      await show();
      await fireEvent.press(await screen.findByTestId('tip-off-calories'));
      expect(screen.queryByTestId('tip-calories')).toBeNull();
      const row = await mockDb.getFirstAsync<{ value: string }>(`SELECT value FROM settings WHERE key = 'tipsOff'`);
      expect(JSON.parse(row!.value)).toEqual(['calories']);
    });

    it('shows no tips card when there is nothing to say', async () => {
      await show();
      await screen.findByTestId('today-protein');
      expect(screen.queryByTestId('tips-card')).toBeNull();
    });
  });
});
