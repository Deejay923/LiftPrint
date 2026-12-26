import { Platform } from 'react-native';
import * as HC from 'react-native-health-connect';

import {
  connectHealth,
  dayRange,
  getHealthStatus,
  grantedReadTypes,
  readBodyFat,
  readDailyAggregates,
  readHealthDay,
  readLatestWeight,
  readSleepSessions,
  readVo2Max,
  readWeightHistory,
} from '../healthConnect.android';

jest.mock('react-native-health-connect', () => ({
  SdkAvailabilityStatus: { SDK_UNAVAILABLE: 1, SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2, SDK_AVAILABLE: 3 },
  getSdkStatus: jest.fn(),
  initialize: jest.fn(),
  getGrantedPermissions: jest.fn(),
  requestPermission: jest.fn(),
  aggregateRecord: jest.fn(),
  aggregateGroupByPeriod: jest.fn(),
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
        { accessType: 'read', recordType: 'Hydration' },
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
    expect(await getHealthStatus()).toEqual({ kind: 'available', granted: ['Steps'], history: false });
  });

  it('reports whether reading older than 30 days is allowed', async () => {
    hc.getGrantedPermissions.mockResolvedValue([
      { accessType: 'read', recordType: 'Weight' },
      { accessType: 'read', recordType: 'ReadHealthDataHistory' },
    ] as never);
    expect(await getHealthStatus()).toEqual({ kind: 'available', granted: ['Weight'], history: true });
  });

  it('treats a native error as unavailable instead of crashing', async () => {
    hc.getSdkStatus.mockRejectedValue(new Error('boom'));
    expect(await getHealthStatus()).toEqual({ kind: 'unavailable' });
  });
});

describe('connectHealth', () => {
  it('asks for the history permission along with the read types', async () => {
    hc.getSdkStatus.mockResolvedValue(3);
    hc.initialize.mockResolvedValue(true as never);
    hc.getGrantedPermissions.mockResolvedValue([] as never);
    await connectHealth();
    const asked = hc.requestPermission.mock.calls[0][0] as { recordType: string }[];
    expect(asked.map((p) => p.recordType)).toEqual([
      'Steps',
      'ActiveCaloriesBurned',
      'Weight',
      'SleepSession',
      'RestingHeartRate',
      'BodyFat',
      'Vo2Max',
      'Distance',
      'ExerciseSession',
      'HeartRate',
      'OxygenSaturation',
      'LeanBodyMass',
      'BodyWaterMass',
      'BoneMass',
      'ReadHealthDataHistory',
    ]);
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

describe('readWeightHistory', () => {
  const rec = (kg: number, time: string) => ({ weight: { inKilograms: kg }, time });

  it('follows pageToken until there are no more pages', async () => {
    hc.readRecords
      .mockResolvedValueOnce({ records: [rec(80, '2026-12-01T07:00:00Z')], pageToken: 'p2' } as never)
      .mockResolvedValueOnce({ records: [rec(79.5, '2026-12-08T07:00:00Z')] } as never);
    const out = await readWeightHistory(new Date('2026-01-01'), new Date('2026-12-14'));
    expect(out).toEqual([{ kg: 80, time: '2026-12-01T07:00:00Z' }, { kg: 79.5, time: '2026-12-08T07:00:00Z' }]);
    expect(hc.readRecords).toHaveBeenCalledTimes(2);
    expect(hc.readRecords.mock.calls[1][1]).toMatchObject({ pageToken: 'p2' });
  });

  it('is null when the first read fails, and keeps what it has when a later page fails', async () => {
    hc.readRecords.mockRejectedValueOnce(new Error('no permission'));
    expect(await readWeightHistory(new Date('2026-01-01'))).toBeNull();
    hc.readRecords
      .mockResolvedValueOnce({ records: [rec(80, '2026-12-01T07:00:00Z')], pageToken: 'p2' } as never)
      .mockRejectedValueOnce(new Error('boom'));
    expect(await readWeightHistory(new Date('2026-01-01'))).toEqual([{ kg: 80, time: '2026-12-01T07:00:00Z' }]);
  });
});

describe('readDailyAggregates', () => {
  const bucket = (day: string, result: object) => ({ startTime: `${day}T00:00`, endTime: `${day}T23:59`, result });

  it('keys each bucket by its local start date, rounds, and drops empty days', async () => {
    hc.aggregateGroupByPeriod.mockResolvedValue([
      bucket('2026-12-08', { COUNT_TOTAL: 8664.6 }),
      bucket('2026-12-09', { COUNT_TOTAL: 0 }),
      bucket('2026-12-10', { COUNT_TOTAL: 6696 }),
    ] as never);
    const out = await readDailyAggregates('Steps', '2026-12-08', '2026-12-10');
    expect(out).toEqual({ '2026-12-08': 8665, '2026-12-10': 6696 });
    const req = hc.aggregateGroupByPeriod.mock.calls[0][0];
    expect(req).toMatchObject({ recordType: 'Steps', timeRangeSlicer: { period: 'DAYS', length: 1 } });
    // Local midnights, like dayRange.
    expect(req.timeRangeFilter).toMatchObject({ operator: 'between', ...{ startTime: dayRange('2026-12-08').startTime, endTime: dayRange('2026-12-10').endTime } });
  });

  it('reads the right field for each type', async () => {
    hc.aggregateGroupByPeriod.mockResolvedValue([bucket('2026-12-08', { ACTIVE_CALORIES_TOTAL: { inKilocalories: 419.6 } })] as never);
    expect(await readDailyAggregates('ActiveCaloriesBurned', '2026-12-08', '2026-12-08')).toEqual({ '2026-12-08': 420 });
    hc.aggregateGroupByPeriod.mockResolvedValue([bucket('2026-12-08', { BPM_AVG: 56.44 })] as never);
    expect(await readDailyAggregates('RestingHeartRate', '2026-12-08', '2026-12-08')).toEqual({ '2026-12-08': 56.4 });
  });

  it('asks one calendar year at a time', async () => {
    hc.aggregateGroupByPeriod.mockResolvedValue([] as never);
    await readDailyAggregates('Steps', '2024-06-15', '2026-02-10');
    const ranges = hc.aggregateGroupByPeriod.mock.calls.map(([r]) => [
      new Date((r.timeRangeFilter as { startTime: string }).startTime).getFullYear(),
      new Date((r.timeRangeFilter as { endTime: string }).endTime).getFullYear(),
    ]);
    expect(ranges).toEqual([
      [2024, 2025], // 2024-06-15 .. 2025-01-01 00:00
      [2025, 2026],
      [2026, 2026],
    ]);
  });

  it('is null when any year cannot be read', async () => {
    hc.aggregateGroupByPeriod.mockResolvedValueOnce([] as never).mockRejectedValueOnce(new Error('boom'));
    expect(await readDailyAggregates('Steps', '2025-06-01', '2026-02-01')).toBeNull();
  });
});

describe('readSleepSessions, readBodyFat, readVo2Max', () => {
  it('maps the records', async () => {
    hc.readRecords.mockResolvedValueOnce({
      records: [{ startTime: 'a', endTime: 'b', stages: [{ startTime: 'a', endTime: 'b', stage: 4 }], title: 'x' }],
    } as never);
    expect(await readSleepSessions(new Date('2026-01-01'))).toEqual([
      { startTime: 'a', endTime: 'b', stages: [{ startTime: 'a', endTime: 'b', stage: 4 }] },
    ]);
    expect(hc.readRecords.mock.calls[0][0]).toBe('SleepSession');
    hc.readRecords.mockResolvedValueOnce({ records: [{ percentage: 18.5, time: 't' }] } as never);
    expect(await readBodyFat(new Date('2026-01-01'))).toEqual([{ value: 18.5, time: 't' }]);
    hc.readRecords.mockResolvedValueOnce({ records: [{ vo2MillilitersPerMinuteKilogram: 44, time: 't' }] } as never);
    expect(await readVo2Max(new Date('2026-01-01'))).toEqual([{ value: 44, time: 't' }]);
  });
  it('is null when the read fails', async () => {
    hc.readRecords.mockRejectedValue(new Error('no permission'));
    expect(await readSleepSessions(new Date('2026-01-01'))).toBeNull();
    expect(await readBodyFat(new Date('2026-01-01'))).toBeNull();
    expect(await readVo2Max(new Date('2026-01-01'))).toBeNull();
  });
});
