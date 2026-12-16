import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { upsertHealthDays } from '@/db/health';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { addDays, toLocalDate } from '@/lib/dates';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

import Health from '../(tabs)/health';

let mockDb: Db;
let mockHealth: Record<string, unknown>;

jest.mock('react-native-health-connect', () => ({ SdkAvailabilityStatus: {} }));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));
jest.mock('@/health/HealthContext', () => ({ useHealthOnFocus: () => mockHealth }));

const connected = (patch: Record<string, unknown> = {}) => ({
  status: { kind: 'available', granted: ['Steps', 'BodyFat', 'Vo2Max'], history: true },
  granted: ['Steps', 'BodyFat', 'Vo2Max'],
  connected: true,
  day: null,
  updatedAt: null,
  connect: jest.fn(),
  refresh: jest.fn(),
  syncNow: jest.fn(),
  ...patch,
});

const today = toLocalDate();

async function show() {
  await render(
    <GestureHandlerRootView>
      <SettingsProvider>
        <Health />
      </SettingsProvider>
    </GestureHandlerRootView>,
  );
  await act(async () => {});
}

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await act(async () => {});
};

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  mockHealth = connected();
});

it('shows only metrics with data, the day value and the latest reading', async () => {
  await upsertHealthDays(mockDb, 'steps', { [addDays(today, -1)]: 4200 });
  await upsertHealthDays(mockDb, 'body_fat_pct', { [addDays(today, -3)]: 18.2 });
  await show();
  expect(screen.getByTestId('health-value-steps')).toHaveTextContent('No data this day');
  expect(screen.getByTestId('health-value-body_fat_pct')).toHaveTextContent('18.2%');
  expect(screen.getByTestId('health-age-body_fat_pct')).toHaveTextContent('3 days earlier');
  expect(screen.queryByTestId('health-card-vo2max')).toBeNull();

  await press('date-prev');
  expect(screen.getByTestId('health-value-steps')).toHaveTextContent(`${(4200).toLocaleString()} steps`);
});

it("uses Health Connect's live count for today", async () => {
  await upsertHealthDays(mockDb, 'steps', { [today]: 100 });
  mockHealth = connected({ day: { steps: 250, activeKcal: null, weight: null }, updatedAt: new Date() });
  await show();
  expect(screen.getByTestId('health-value-steps')).toHaveTextContent('250 steps');
});

it('says when the day is before any data', async () => {
  await upsertHealthDays(mockDb, 'steps', { [today]: 100 });
  await show();
  await press('date-prev');
  expect(screen.getByTestId('health-before-data')).toBeTruthy();
});

it('hides a card from Edit cards', async () => {
  await upsertHealthDays(mockDb, 'steps', { [today]: 100 });
  await show();
  await press('edit-cards');
  await fireEvent(screen.getByTestId('card-switch-steps'), 'valueChange', false);
  await act(async () => {});
  expect(screen.queryByTestId('health-card-steps')).toBeNull();
  expect(screen.getByTestId('health-nothing')).toBeTruthy();
});

it('offers to connect when nothing is granted', async () => {
  mockHealth = connected({ status: { kind: 'available', granted: [], history: false }, granted: [], connected: false });
  await show();
  expect(screen.getByTestId('health-connect')).toBeTruthy();
});
