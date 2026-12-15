import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';

import { READ_TYPES, type HealthRecordType } from '@/health/healthConnect';

import { HealthConnectSection } from '../(tabs)/profile';

jest.mock('react-native-health-connect', () => ({ SdkAvailabilityStatus: {} }));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => ({}) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn(), router: { push: jest.fn() }, Link: 'Link', useLocalSearchParams: () => ({}) }));

const mockCount = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/db/health', () => ({
  ...jest.requireActual<object>('@/db/health'),
  importedHealthCount: (...a: unknown[]) => mockCount(...a),
  deleteImportedHealthData: (...a: unknown[]) => mockDelete(...a),
}));
jest.mock('@/health/healthConnect', () => ({
  ...jest.requireActual<object>('@/health/healthConnect'),
  openHealthSettings: jest.fn(),
}));

beforeEach(async () => {
  mockCount.mockResolvedValue({ days: 0, weighIns: 0 });
  mockDelete.mockResolvedValue(undefined);
  await act(async () => resetDialogs());
});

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

describe('Profile › Health Connect › imported data', () => {
  const show = (h: Health) =>
    render(
      <>
        <HealthConnectSection health={h} />
        <DialogHost />
      </>,
    );

  it('shows nothing when the app holds no Health Connect data', async () => {
    await show(health([]));
    expect(screen.queryByTestId('health-delete-imported')).toBeNull();
  });

  it('sends the user to Health Connect first while access is on, and deletes nothing', async () => {
    mockCount.mockResolvedValue({ days: 30, weighIns: 4 });
    await show(health(['Steps']));
    expect(await screen.findByTestId('health-imported-detail')).toHaveTextContent(/30 days of health data, 4 weigh-ins/);
    await fireEvent.press(screen.getByTestId('health-delete-imported'));
    expect(screen.getByText('Turn off access first')).toBeTruthy();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('deletes after a confirm once access is off', async () => {
    mockCount.mockResolvedValue({ days: 1, weighIns: 0 });
    await show(health([]));
    expect(await screen.findByTestId('health-imported-detail')).toHaveTextContent(/1 day of health data\.$/);
    mockCount.mockResolvedValue({ days: 0, weighIns: 0 });
    await fireEvent.press(screen.getByTestId('health-delete-imported'));
    await fireEvent.press(screen.getByTestId('dialog-destructive'));
    expect(mockDelete).toHaveBeenCalled();
    expect(screen.queryByTestId('health-delete-imported')).toBeNull();
  });
});
