import { fireEvent, render, screen } from '@testing-library/react-native';

import { READ_TYPES, type HealthRecordType } from '@/health/healthConnect';

import { HealthConnectSection } from '../(tabs)/profile';

jest.mock('react-native-health-connect', () => ({ SdkAvailabilityStatus: {} }));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => ({}) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn(), router: { push: jest.fn() }, Link: 'Link', useLocalSearchParams: () => ({}) }));

type Health = Parameters<typeof HealthConnectSection>[0]['health'];

function health(granted: HealthRecordType[], history = true): Health {
  return {
    status: { kind: 'available', granted, history },
    day: null,
    updatedAt: null,
    granted,
    history,
    connected: granted.length > 0,
    refresh: jest.fn(),
    connect: jest.fn(),
  } as unknown as Health;
}

describe('Profile › Health Connect', () => {
  it('offers "Allow the rest" while any of the 7 types is missing (5 of 7)', async () => {
    const h = health(['Steps', 'ActiveCaloriesBurned', 'Weight', 'SleepSession', 'RestingHeartRate']);
    await render(<HealthConnectSection health={h} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Allow the rest' }));
    expect(h.connect).toHaveBeenCalled();
  });

  it('offers "Allow past data" once every type is granted but the history permission is not', async () => {
    await render(<HealthConnectSection health={health([...READ_TYPES], false)} />);
    expect(screen.queryByRole('button', { name: 'Allow the rest' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Allow past data' })).toBeTruthy();
  });

  it('offers neither when everything is granted, and lists what each type is for', async () => {
    await render(<HealthConnectSection health={health([...READ_TYPES])} />);
    expect(screen.queryByRole('button', { name: 'Allow the rest' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Allow past data' })).toBeNull();
    expect(screen.getByText(/Reading: Steps, Active calories, Weight, Sleep, Resting heart rate, Body fat, VO2 max/)).toBeTruthy();
    expect(screen.getByText(/Health charts on Progress/)).toBeTruthy();
  });
});
