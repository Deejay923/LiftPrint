import { Platform } from 'react-native';
import * as HC from 'react-native-health-connect';

import { dayRange, getHealthStatus, grantedReadTypes, readHealthDay, readLatestWeight } from '../healthConnect';

jest.mock('react-native-health-connect', () => ({
  SdkAvailabilityStatus: { SDK_UNAVAILABLE: 1, SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2, SDK_AVAILABLE: 3 },
  getSdkStatus: jest.fn(),
  initialize: jest.fn(),
  getGrantedPermissions: jest.fn(),
  requestPermission: jest.fn(),
  aggregateRecord: jest.fn(),
  readRecords: jest.fn(),
  openHealthConnectSettings: jest.fn(),
}));

const hc = HC as jest.Mocked<typeof HC>;
const originalOS = Platform.OS;

beforeEach(() => {
  jest.resetAllMocks();
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  hc.getSdkStatus.mockResolvedValue(3);
  hc.initialize.mockResolvedValue(true);
  hc.getGrantedPermissions.mockResolvedValue([]);
});
afterAll(() => Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true }));

describe('dayRange', () => {
  it('spans local midnight to the next local midnight', () => {
    const { startTime, endTime } = dayRange('2026-03-08'); // US DST starts this day
    expect(new Date(startTime).getHours()).toBe(0);
    expect(new Date(endTime).getHours()).toBe(0);
    expect(new Date(endTime).getDate()).toBe(9);
  });
});

describe('grantedReadTypes', () => {
  it('keeps only our read permissions', () => {
    expect(
      grantedReadTypes([
        { accessType: 'read', recordType: 'Weight' },
        { accessType: 'write', recordType: 'Steps' },
        { accessType: 'read', recordType: 'HeartRate' },
        { accessType: 'read', recordType: 'Steps' },
      ]),
    ).toEqual(['Steps', 'Weight']);
  });
});

describe('getHealthStatus', () => {
  it('is unavailable off Android without touching the native module', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    expect(await getHealthStatus()).toEqual({ kind: 'unavailable' });
    expect(hc.getSdkStatus).not.toHaveBeenCalled();
  });

  it('asks for an update when the provider is outdated', async () => {
    hc.getSdkStatus.mockResolvedValue(2);
    expect(await getHealthStatus()).toEqual({ kind: 'needs_update' });
  });

  it('reports granted read types', async () => {
    hc.getGrantedPermissions.mockResolvedValue([{ accessType: 'read', recordType: 'Steps' }] as never);
    expect(await getHealthStatus()).toEqual({ kind: 'available', granted: ['Steps'] });
  });

  it('treats a native error as unavailable instead of crashing', async () => {
    hc.getSdkStatus.mockRejectedValue(new Error('boom'));
    expect(await getHealthStatus()).toEqual({ kind: 'unavailable' });
  });
});

describe('readHealthDay', () => {
  it('reads only granted types and rounds the totals', async () => {
    hc.aggregateRecord.mockImplementation((async (req: { recordType: string }) =>
      req.recordType === 'Steps'
        ? { COUNT_TOTAL: 8412.4 }
        : { ACTIVE_CALORIES_TOTAL: { inKilocalories: 419.6 } }) as never);
    const day = await readHealthDay(['Steps', 'ActiveCaloriesBurned'], '2026-12-12');
    expect(day).toEqual({ steps: 8412, activeKcal: 420, weight: null });
    expect(hc.readRecords).not.toHaveBeenCalled();
  });

  it('returns null for a type whose read fails, keeping the others', async () => {
    hc.aggregateRecord.mockImplementation((async (req: { recordType: string }) => {
      if (req.recordType === 'Steps') throw new Error('SecurityException');
      return { ACTIVE_CALORIES_TOTAL: { inKilocalories: 300 } };
    }) as never);
    const day = await readHealthDay(['Steps', 'ActiveCaloriesBurned'], '2026-12-12');
    expect(day.steps).toBeNull();
    expect(day.activeKcal).toBe(300);
  });
});

describe('readLatestWeight', () => {
  it('returns the newest weigh-in in kg', async () => {
    hc.readRecords.mockResolvedValue({
      records: [{ weight: { inKilograms: 83.9 }, time: '2026-12-11T13:00:00.000Z' }],
    } as never);
    expect(await readLatestWeight(new Date('2026-12-12T12:00:00Z'))).toEqual({ kg: 83.9, time: '2026-12-11T13:00:00.000Z' });
    expect(hc.readRecords).toHaveBeenCalledWith(
      'Weight',
      expect.objectContaining({ ascendingOrder: false, pageSize: 1 }),
    );
  });

  it('is null with no weigh-ins', async () => {
    hc.readRecords.mockResolvedValue({ records: [] } as never);
    expect(await readLatestWeight()).toBeNull();
  });
});
