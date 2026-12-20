import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { upsertHealthDays } from '@/db/health';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

import MetricScreen from '../health/[metric]';

let mockDb: Db;
let mockParams = { metric: 'sleep_min', date: '2026-11-10' };
const mockRouter = { back: jest.fn(), dismissTo: jest.fn() };

jest.mock('react-native-health-connect', () => ({ SdkAvailabilityStatus: {} }));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));
jest.mock('@/health/HealthContext', () => ({ useHealthOnFocus: () => ({ day: null, updatedAt: null, granted: [] }) }));

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
});

it('shows the day from the link, steps back a day, and links to the trend', async () => {
  await upsertHealthDays(mockDb, 'sleep_min', { '2026-11-09': 420, '2026-11-10': 444 });
  await render(
    <GestureHandlerRootView>
      <SettingsProvider>
        <MetricScreen />
      </SettingsProvider>
    </GestureHandlerRootView>,
  );
  await act(async () => {});
  expect(screen.getByTestId('metric-value')).toHaveTextContent('7 h 24 min');
  await fireEvent.press(screen.getByTestId('date-prev'));
  await act(async () => {});
  expect(screen.getByTestId('metric-value')).toHaveTextContent('7 h');
  await fireEvent.press(screen.getByTestId('metric-trend'));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith({ pathname: '/(tabs)/progress', params: { focus: 'sleep_min' } });
});
