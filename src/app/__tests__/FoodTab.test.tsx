import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { addFoodEntry, addQuickEntry } from '@/db/diary';
import { createFood, getFood } from '@/db/foods';
import { migrateDb } from '@/db/schema';
import { saveSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { toLocalDate } from '@/lib/dates';
import { SettingsProvider } from '@/state/SettingsContext';
import { UndoProvider } from '@/state/UndoContext';
import { createTestDb } from '@/test/nodeDb';

import Food from '../(tabs)/food';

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
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));

async function seed() {
  const id = await createFood(mockDb, {
    name: 'Oats', brand: null, base: 'g', kcal: 400, protein: 20, carbs: 60, fat: 10, fiber: null,
    servings: [{ id: 'l0', label: '1 cup', amount: 50 }],
  });
  const food = (await getFood(mockDb, id))!;
  const date = toLocalDate();
  await addFoodEntry(mockDb, { date, meal: 'breakfast', food, quantity: 1.5, unit: 's:l0' });
  await addQuickEntry(mockDb, { date, meal: 'snacks', name: 'Cookie', kcal: 250, protein: 3, carbs: 30, fat: 12 });
}

async function show() {
  await render(
    <GestureHandlerRootView>
      <SettingsProvider>
        <UndoProvider>
          <Food />
          <DialogHost />
        </UndoProvider>
      </SettingsProvider>
    </GestureHandlerRootView>,
  );
}

/** A sideways drag across the diary: dx px of travel ending at vx px/s (right is positive). */
async function swipe(dx: number, vx = 0) {
  await act(async () => {
    fireGestureHandler(getByGestureTestId('day-swipe'), [
      { state: State.BEGAN, translationX: 0, velocityX: 0 },
      { state: State.ACTIVE, translationX: 0, velocityX: 0 },
      { translationX: dx, velocityX: vx },
      { state: State.END, translationX: dx, velocityX: vx },
    ]);
  });
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  jest.clearAllMocks();
});
afterEach(async () => {
  await act(async () => resetDialogs());
});

describe('Food tab', () => {
  it('shows the day total against the goal, per-meal kcal and each entry', async () => {
    await seed();
    await show();
    // 1.5 cups of 50 g at 400/100 g = 300 kcal, plus 250.
    expect(await screen.findByText('550 / 2,200 kcal')).toBeTruthy();
    expect(screen.getByText('1,650 left')).toBeTruthy();
    expect(screen.getByTestId('meal-kcal-breakfast')).toHaveTextContent('300 kcal');
    expect(screen.getByText('1.5 × 1 cup · P 15 · C 45 · F 7.5')).toBeTruthy();
    expect(screen.getByText('P 3 · C 30 · F 12')).toBeTruthy();
    expect(screen.getByTestId('macro-carbs')).toBeTruthy();
    expect(screen.getByTestId('macro-fat')).toBeTruthy();
  });

  it('hides carbs and fat in "Calories + protein only" mode', async () => {
    await seed();
    await saveSettings(mockDb, { nutritionMode: 'kcalProtein' });
    await show();
    expect(await screen.findByText('550 / 2,200 kcal')).toBeTruthy();
    expect(screen.getByTestId('macro-protein')).toBeTruthy();
    expect(screen.queryByTestId('macro-carbs')).toBeNull();
    expect(screen.queryByTestId('macro-fat')).toBeNull();
    expect(screen.getByText('1.5 × 1 cup · P 15')).toBeTruthy();
  });

  it('says over, not left, past the goal, and explains why exercise calories are not added', async () => {
    await saveSettings(mockDb, { kcalGoal: 200 });
    await seed();
    await show();
    expect(await screen.findByText('350 over')).toBeTruthy();
    await fireEvent.press(screen.getByText("Exercise calories aren't added. Why?"));
    expect(await screen.findByText(/Your calorie goal already includes your training/)).toBeTruthy();
  });

  it('copies from yesterday and says when there is nothing to copy', async () => {
    await seed();
    await show();
    await screen.findByText('550 / 2,200 kcal', {}, { timeout: 4000 });
    await fireEvent.press(screen.getByTestId('meal-menu-lunch'));
    await fireEvent.press(await screen.findByText('Copy from yesterday'));
    expect(await screen.findByText('Nothing to copy')).toBeTruthy();
  });

  it('opens add food for a meal and edits an entry on tap', async () => {
    await seed();
    await show();
    await screen.findByText('550 / 2,200 kcal', {}, { timeout: 4000 });
    await fireEvent.press(screen.getByTestId('add-food-lunch'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/food/add', params: { date: toLocalDate(), meal: 'lunch' } });
    await fireEvent.press(screen.getByTestId('entry-Cookie'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/food/quick-add', params: { entryId: expect.any(String) } });
  });

  it('swipes between days: right for the previous day, left for the next, a short drag does nothing', async () => {
    await seed();
    await show();
    await screen.findByText('550 / 2,200 kcal', {}, { timeout: 4000 });
    await swipe(200, 100);
    expect(await screen.findByText('Yesterday')).toBeTruthy();
    expect(await screen.findByText('0 / 2,200 kcal')).toBeTruthy();
    await swipe(-200, -100);
    expect(await screen.findByText('550 / 2,200 kcal')).toBeTruthy();
    await swipe(-50, -900); // a quick flick
    expect(await screen.findByText('Tomorrow')).toBeTruthy();
    await swipe(30, 50);
    expect(screen.getByText('Tomorrow')).toBeTruthy();
  });
});
