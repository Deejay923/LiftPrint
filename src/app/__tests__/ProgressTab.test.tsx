import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { saveWaist } from '@/db/bodymeasurements';
import { saveWeighIn } from '@/db/bodyweight';
import { upsertHealthDays, type HealthField } from '@/db/health';
import { addQuickEntry } from '@/db/diary';
import { migrateDb } from '@/db/schema';
import { saveSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { addDays, toLocalDate } from '@/lib/dates';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

import Progress from '../(tabs)/progress';

let mockDb: Db;
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn() };

jest.mock('@/lib/id', () => ({
  newId: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));

async function show() {
  await render(
    <SettingsProvider>
      <Progress />
    </SettingsProvider>,
  );
}

const T = '2026-01-01T00:00:00.000Z';
const today = () => toLocalDate();
const food = (daysAgo: number, kcal: number, protein = 30) =>
  addQuickEntry(mockDb, { date: addDays(today(), -daysAgo), meal: 'lunch', name: 'x', kcal, protein, carbs: 10, fat: 5 });

async function finishedWorkout(daysAgo: number, sets: number) {
  const ex = (await mockDb.getFirstAsync<{ id: string }>(`SELECT id FROM exercises WHERE primary_muscle = 'chest' LIMIT 1`))!.id;
  const date = addDays(today(), -daysAgo);
  await mockDb.runAsync(
    `INSERT INTO workouts (id, name, started_at, local_date, status, created_at, updated_at) VALUES ('w', 'W', ?, ?, 'done', ?, ?)`,
    `${date}T10:00:00.000Z`,
    date,
    T,
    T,
  );
  await mockDb.runAsync(`INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at) VALUES ('we', 'w', ?, 0, ?, ?)`, ex, T, T);
  for (let i = 0; i < sets; i++) {
    await mockDb.runAsync(
      `INSERT INTO sets (id, workout_exercise_id, position, type, weight_kg, reps, completed, created_at, updated_at) VALUES (?, 'we', ?, 'working', 60, 8, 1, ?, ?)`,
      `s${i}`,
      i,
      T,
      T,
    );
  }
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  jest.clearAllMocks();
});

describe('Progress tab', () => {
  it('shows an empty state in every section when there is no data', async () => {
    await show();
    expect(await screen.findByText('Log your first weigh-in on Today')).toBeTruthy();
    expect(screen.getAllByText('No food logged in this range')).toHaveLength(1); // one card for calories and protein
    expect(screen.getByText('Finish a workout to see training trends')).toBeTruthy();
    expect(screen.getByText('No sets in this range yet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('weight-go-today'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)');
  });

  it('shows the 7-day trend from date-relative weigh-ins', async () => {
    for (const [d, kg] of [[-1, 80], [-3, 80], [-5, 80], [-8, 81], [-10, 81], [-12, 81]] as const) {
      await saveWeighIn(mockDb, addDays(today(), d), kg, kg, 'kg');
    }
    await saveSettings(mockDb, { unit: 'kg' });
    await show();
    expect(await screen.findByTestId('progress-weight-headline')).toHaveTextContent('−1.0 kg vs the 2 weeks before');
    expect(screen.queryByText('Log your first weigh-in on Today')).toBeNull();
  });

  it('says when the last weigh-in was, even when it is outside the range', async () => {
    await saveWeighIn(mockDb, addDays(today(), -40), 80, 80, 'kg');
    await show();
    await fireEvent.press(screen.getByTestId('range-4w'));
    expect(await screen.findByText('No weigh-ins in the last 7 days (last one 40 days ago)')).toBeTruthy();
  });

  it('starts each section of "All" at its own first day', async () => {
    // A weigh-in two years back must not turn the calorie chart into 24 empty months.
    await saveWeighIn(mockDb, addDays(today(), -730), 80, 80, 'kg');
    await food(0, 2000);
    await finishedWorkout(0, 7);
    await show();
    await fireEvent.press(screen.getByTestId('range-all'));
    expect(await screen.findAllByText(/Average per logged day, per week/)).toHaveLength(2);
    // Avg / week divides by the days since the first workout (1 day = at least 1 week), not two years.
    expect(screen.getByTestId('sets-chest')).toHaveProp('accessibilityLabel', 'Chest: 7, 7');
  });

  it('puts the goal weight in the header when the chart axis cannot hold it', async () => {
    await saveWeighIn(mockDb, addDays(today(), -1), 80, 80, 'kg');
    await saveSettings(mockDb, { unit: 'kg', goalWeightKg: 60 });
    await show();
    expect(await screen.findByTestId('progress-weight-goal')).toHaveTextContent('Goal 60 kg');
  });

  it('averages the calories of logged days and names the selected week', async () => {
    await food(1, 2000); // yesterday: today isn't averaged until it's over
    await food(1, 400);
    await show();
    const summary = await screen.findByTestId('progress-kcal-summary');
    expect(summary).toHaveTextContent(/avg 2,400 of 2,200 kcal · 1 logged day/);
    expect(screen.getByTestId('progress-protein-summary')).toHaveTextContent(/avg 60 of 150 g · 1 logged day/);
  });

  it('lists the days of the selected week, with unlogged ones marked', async () => {
    await food(1, 1500);
    await show();
    await fireEvent.press(await screen.findByTestId('progress-kcal-days'));
    expect(await screen.findByTestId('progress-days-sheet')).toBeTruthy();
    expect(screen.getByText('1,500 / 2,200 kcal')).toBeTruthy();
  });

  it('does not average today until it is over, but lists it as "so far"', async () => {
    await food(0, 659);
    await show();
    expect(await screen.findByTestId('progress-kcal-summary')).toHaveTextContent(/no finished days logged yet/);
    expect(screen.getByTestId('progress-kcal-waiting')).toBeTruthy(); // a sentence, not an empty chart
    expect(screen.queryByTestId('progress-kcal-chart')).toBeNull();
    await fireEvent.press(screen.getByTestId('progress-kcal-days'));
    expect(await screen.findByText('659 / 2,200 kcal · so far')).toBeTruthy();
  });

  it('re-queries when the range changes', async () => {
    await food(60, 1800); // two months ago: inside 3M, outside 4W
    await show();
    expect(await screen.findByTestId('progress-kcal-summary')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('range-4w'));
    expect(await screen.findAllByText('No food logged in this range')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('range-all'));
    expect(await screen.findByTestId('progress-kcal-summary')).toBeTruthy();
  });

  it('shows hard sets per muscle with the primary at one set each', async () => {
    await finishedWorkout(0, 3);
    await show();
    const row = await screen.findByTestId('sets-chest');
    expect(row).toBeTruthy();
    await act(async () => {});
    expect(screen.getByTestId('progress-training')).toBeTruthy();
    expect(screen.queryByText('Finish a workout to see training trends')).toBeNull();
  });

  describe('Health section', () => {
    /** One value per day for the last `n` finished days (yesterday and back). */
    const health = (field: HealthField, n: number, value: (i: number) => number) =>
      upsertHealthDays(
        mockDb,
        field,
        Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(today(), -(i + 1)), value(i)])),
      );

    it('shows one card pointing to Profile when nothing has ever been imported', async () => {
      await show();
      expect(await screen.findByTestId('progress-health-empty')).toBeTruthy();
      expect(screen.queryByTestId('progress-steps')).toBeNull();
      await fireEvent.press(screen.getByTestId('health-go-profile'));
      expect(mockRouter.push).toHaveBeenCalledWith('/profile');
    });

    it('shows a card only for the types that have data', async () => {
      await health('steps', 10, () => 8000);
      await health('sleep_min', 10, () => 450);
      await show();
      expect(await screen.findByTestId('progress-steps')).toBeTruthy();
      expect(screen.getByTestId('progress-steps-headline')).toHaveTextContent('8,000 steps per day');
      expect(screen.getByTestId('progress-sleep-headline')).toHaveTextContent('7 h 30 min per night');
      expect(screen.queryByTestId('progress-resting-hr')).toBeNull();
      expect(screen.queryByTestId('progress-body-fat')).toBeNull();
      expect(screen.queryByTestId('progress-vo2max')).toBeNull();
      expect(screen.queryByTestId('progress-active-kcal')).toBeNull();
      expect(screen.queryByTestId('progress-health-empty')).toBeNull();
    });

    it('does not average today for steps until it is over, but uses last night\'s sleep', async () => {
      await upsertHealthDays(mockDb, 'steps', { [today()]: 3000 });
      await upsertHealthDays(mockDb, 'sleep_min', { [today()]: 420 });
      await show();
      expect(await screen.findByTestId('progress-steps-waiting')).toHaveTextContent(/Today counts once it/);
      expect(screen.queryByTestId('progress-steps-chart')).toBeNull();
      expect(screen.getByTestId('progress-sleep-headline')).toHaveTextContent('7 h per night');
      expect(screen.getByTestId('progress-sleep-chart')).toBeTruthy();
    });

    it('explains active calories as an estimate that is never part of the food budget', async () => {
      await health('active_kcal', 10, () => 400);
      await show();
      expect(await screen.findByTestId('progress-active-kcal-note')).toHaveTextContent(/Not added to your food budget/);
      expect(screen.getByTestId('progress-active-kcal-note')).toHaveTextContent(/overestimate/);
    });

    it('draws resting heart rate, body fat and VO2 max when they have data', async () => {
      await health('resting_hr', 10, () => 56);
      await health('body_fat_pct', 3, () => 18.5);
      await health('vo2max', 3, () => 44);
      await show();
      expect(await screen.findByTestId('progress-resting-hr-headline')).toHaveTextContent('56 bpm');
      expect(screen.getByTestId('progress-body-fat-headline')).toHaveTextContent('18.5 %');
      expect(screen.getByTestId('progress-vo2max-headline')).toHaveTextContent('44 ml/min/kg');
    });

    it('says so when a type has data, but none in the chosen range', async () => {
      await upsertHealthDays(mockDb, 'steps', { [addDays(today(), -200)]: 9000 });
      await show();
      await fireEvent.press(await screen.findByTestId('range-4w'));
      expect(await screen.findByTestId('progress-steps-waiting')).toHaveTextContent('No data in this range yet.');
    });
  });

  it('draws the waist line inside the Weight card, in the unit that follows the weight unit', async () => {
    await saveWeighIn(mockDb, addDays(today(), -2), 80, 80, 'kg');
    await saveWaist(mockDb, addDays(today(), -2), 34, 'in');
    await saveWaist(mockDb, addDays(today(), -1), 33.5, 'in');
    await show(); // the default unit is lb, so the waist is shown in inches
    expect(await screen.findByTestId('progress-waist')).toHaveTextContent('Waist · latest 33.5 in');
  });
});
