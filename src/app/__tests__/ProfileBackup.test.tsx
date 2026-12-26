import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DialogHost, resetDialogs } from '@/components/Dialog';
import { migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';
import { SettingsProvider } from '@/state/SettingsContext';
import { createTestDb } from '@/test/nodeDb';

import Profile from '../profile';

let mockDb: Db;
let mockSummary = { count: 0, bytes: 0 };
const mockShare = jest.fn(async () => undefined);
const mockSave = jest.fn(async () => ({ folder: 'Documents', file: 'b.zip' }));
const mockImport = jest.fn();

jest.mock('react-native-health-connect', () => ({ SdkAvailabilityStatus: {} }));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect: (cb: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));
jest.mock('@/health/HealthContext', () => ({
  useHealthOnFocus: () => ({ status: { kind: 'unavailable' }, day: null, updatedAt: null, granted: [], history: false, connected: false, refresh: jest.fn(), connect: jest.fn(), syncNow: jest.fn() }),
}));
jest.mock('@/state/ActiveWorkoutContext', () => ({
  useActiveWorkout: () => ({ full: null, reload: jest.fn(async () => undefined) }),
}));
jest.mock('@/db/backupFile', () => ({
  photoBackupSummary: async () => mockSummary,
  shareBackup: (...a: unknown[]) => (mockShare as jest.Mock)(...a),
  saveBackupToFolder: (...a: unknown[]) => (mockSave as jest.Mock)(...a),
  pickAndImportBackup: (...a: unknown[]) => mockImport(...a),
}));

const MB = 1024 * 1024;

async function show() {
  await render(
    <SettingsProvider>
      <Profile />
      <DialogHost />
    </SettingsProvider>,
  );
}

beforeEach(async () => {
  mockDb = createTestDb();
  await migrateDb(mockDb);
  mockSummary = { count: 0, bytes: 0 };
  jest.clearAllMocks();
});
afterEach(async () => {
  await act(async () => resetDialogs());
});

const exportVia = async (label: string) => {
  await fireEvent.press(screen.getByTestId('export-backup'));
  await fireEvent.press(screen.getByRole('button', { name: label }));
};

describe('Profile › Include photos', () => {
  it('is off by default, and disabled with nothing to include', async () => {
    await show();
    expect(await screen.findByTestId('include-photos-detail')).toHaveTextContent(/no photos/);
    expect(screen.getByTestId('include-photos').props.enabled).toBe(false);
    expect(screen.getByTestId('include-photos').props.accessibilityState?.disabled).toBe(true);
    await exportVia('Share');
    expect(mockShare).toHaveBeenCalledWith(mockDb, false);
  });

  it('shows the count and size, warns about body photos, and exports with photos when switched on', async () => {
    mockSummary = { count: 3, bytes: 12.4 * MB };
    await show();
    expect(await screen.findByText(/3 photos, about 12 MB/)).toBeTruthy();
    expect(screen.queryByTestId('include-photos-warning')).toBeNull();
    await fireEvent(screen.getByTestId('include-photos'), 'valueChange', true);
    expect(screen.getByTestId('include-photos-warning')).toHaveTextContent(/choose where you save it/);
    await exportVia('Share');
    expect(mockShare).toHaveBeenCalledWith(mockDb, true);
  });

  it('save to phone passes the choice too', async () => {
    mockSummary = { count: 1, bytes: 2 * MB };
    await show();
    await screen.findByText(/1 photo, about 2 MB/);
    await fireEvent(screen.getByTestId('include-photos'), 'valueChange', true);
    await exportVia('Save to phone');
    expect(mockSave).toHaveBeenCalledWith(mockDb, true);
    expect(await screen.findByText('Backup saved')).toBeTruthy();
  });

  it('past 100 MB it asks, and can export without the photos', async () => {
    mockSummary = { count: 80, bytes: 120 * MB };
    await show();
    await screen.findByText(/80 photos, about 120 MB/);
    await fireEvent(screen.getByTestId('include-photos'), 'valueChange', true);
    await exportVia('Share');
    expect(screen.getByText('Big backup')).toBeTruthy();
    expect(mockShare).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Without photos' }));
    expect(mockShare).toHaveBeenCalledWith(mockDb, false);
  });

  it('under 100 MB there is no warning dialog', async () => {
    mockSummary = { count: 10, bytes: 99 * MB };
    await show();
    await screen.findByText(/10 photos/);
    await fireEvent(screen.getByTestId('include-photos'), 'valueChange', true);
    await exportVia('Share');
    expect(screen.queryByText('Big backup')).toBeNull();
    expect(mockShare).toHaveBeenCalledWith(mockDb, true);
  });
});

describe('Profile › import result', () => {
  it('says how many photos came back, and how many could not be saved', async () => {
    mockImport.mockResolvedValue({ rows: 42, photosRestored: 5, photosFailed: 1 });
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Import backup' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Merge' }));
    expect(await screen.findByText(/42 records imported\. 5 photos restored\. 1 photo couldn't be saved/)).toBeTruthy();
  });
});
