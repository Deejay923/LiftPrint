/**
 * Read-only Health Connect access: steps, active calories, weight, sleep, resting heart rate, body fat and VO2 max.
 * Health Connect is the source of truth for whether we're connected (granted
 * permissions), so revoking access in Android settings is reflected immediately.
 *
 * Health Connect does not push data to apps. We read on demand (screen focus,
 * app foreground, pull-to-refresh), and the data is only as fresh as the last
 * sync from whatever app wrote it (watch, scale, Fit, etc.).
 */
import { Platform } from 'react-native';
import {
  aggregateGroupByPeriod,
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';
import type { RecordResult } from 'react-native-health-connect';

import { parseLocalDate, toLocalDate, addDays } from '@/lib/dates';
import { logError } from '@/lib/errorLog';
import type { SleepSessionLike } from '@/lib/health';

export type HealthRecordType =
  | 'Steps'
  | 'ActiveCaloriesBurned'
  | 'Weight'
  | 'SleepSession'
  | 'RestingHeartRate'
  | 'BodyFat'
  | 'Vo2Max';

export const READ_TYPES: HealthRecordType[] = [
  'Steps',
  'ActiveCaloriesBurned',
  'Weight',
  'SleepSession',
  'RestingHeartRate',
  'BodyFat',
  'Vo2Max',
];

/**
 * Without this extra permission Health Connect only returns data from the 30 days before the user
 * first allowed access, however far back we ask. It is requested together with the read types.
 */
const HISTORY_PERMISSION = { accessType: 'read' as const, recordType: 'ReadHealthDataHistory' as const };

const READ_PERMISSIONS = [...READ_TYPES.map((recordType) => ({ accessType: 'read' as const, recordType })), HISTORY_PERMISSION];

export type HealthStatus =
  /** Not Android, or Health Connect isn't on this phone. */
  | { kind: 'unavailable' }
  /** Health Connect is installed but needs an update from the Play Store. */
  | { kind: 'needs_update' }
  /** Available; `granted` lists which of our read types the user allowed (may be empty). */
  | { kind: 'available'; granted: HealthRecordType[]; /** The user allowed reading data older than 30 days. */ history: boolean };

export interface LatestWeight {
  kg: number;
  /** ISO timestamp of the measurement. */
  time: string;
}

export interface HealthDay {
  /** null = no permission or no data source. */
  steps: number | null;
  activeKcal: number | null;
  weight: LatestWeight | null;
}

/** Start and end of a local calendar day as ISO strings (DST-safe: uses local midnights). */
export function dayRange(localDate: string): { startTime: string; endTime: string } {
  const start = parseLocalDate(localDate);
  const end = parseLocalDate(addDays(localDate, 1));
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

export function grantedReadTypes(granted: { accessType?: string; recordType?: string }[]): HealthRecordType[] {
  return READ_TYPES.filter((t) => granted.some((p) => p.accessType === 'read' && p.recordType === t));
}

export function hasHistoryPermission(granted: { accessType?: string; recordType?: string }[]): boolean {
  return granted.some((p) => p.accessType === 'read' && p.recordType === 'ReadHealthDataHistory');
}

export async function getHealthStatus(): Promise<HealthStatus> {
  if (Platform.OS !== 'android') return { kind: 'unavailable' };
  try {
    const sdk = await getSdkStatus();
    if (sdk === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return { kind: 'needs_update' };
    if (sdk !== SdkAvailabilityStatus.SDK_AVAILABLE) return { kind: 'unavailable' };
    if (!(await initialize())) return { kind: 'unavailable' };
    const permissions = await getGrantedPermissions();
    return { kind: 'available', granted: grantedReadTypes(permissions), history: hasHistoryPermission(permissions) };
  } catch (e) {
    logError('Health Connect status', e);
    return { kind: 'unavailable' };
  }
}

/** Opens Health Connect's permission screen. Returns the status afterwards. */
export async function connectHealth(): Promise<HealthStatus> {
  const status = await getHealthStatus();
  if (status.kind !== 'available') return status;
  await requestPermission(READ_PERMISSIONS);
  return getHealthStatus();
}

export function openHealthSettings() {
  openHealthConnectSettings();
}

/** Runs a read, turning a missing permission or provider error into null. */
async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    logError('Health Connect read', e);
    return null;
  }
}

/** Most recent weigh-in in the last 90 days. */
export async function readLatestWeight(now = new Date()): Promise<LatestWeight | null> {
  const since = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const res = await safe(() =>
    readRecords('Weight', {
      timeRangeFilter: { operator: 'between', startTime: since.toISOString(), endTime: now.toISOString() },
      ascendingOrder: false,
      pageSize: 1,
    }),
  );
  const r = res?.records?.[0];
  if (!r) return null;
  return { kg: r.weight.inKilograms, time: r.time };
}

/**
 * Every record of one type since `since` (at most 20 pages of 500). Null when the first page can't be
 * read. Newest first, so if the cap is ever hit it's the oldest readings that are left out.
 */
async function readAllRecords<T extends 'Weight' | 'SleepSession' | 'BodyFat' | 'Vo2Max'>(
  type: T,
  since: Date,
  now: Date,
): Promise<RecordResult<T>[] | null> {
  const out: RecordResult<T>[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res = await safe(() =>
      readRecords(type, {
        timeRangeFilter: { operator: 'between', startTime: since.toISOString(), endTime: now.toISOString() },
        ascendingOrder: false,
        pageSize: 500,
        pageToken,
      }),
    );
    if (!res) return page === 0 ? null : out;
    out.push(...res.records);
    pageToken = res.pageToken;
    if (!pageToken) break;
  }
  return out;
}

/** Every weigh-in since `since`, for the weight history. Null when it can't be read. */
export async function readWeightHistory(since: Date, now = new Date()): Promise<{ kg: number; time: string }[] | null> {
  const records = await readAllRecords('Weight', since, now);
  return records && records.map((r) => ({ kg: r.weight.inKilograms, time: r.time }));
}

/** Sleep sessions that overlap [since, now], for sleepByWakeDate. Null when it can't be read. */
export async function readSleepSessions(since: Date, now = new Date()): Promise<SleepSessionLike[] | null> {
  const records = await readAllRecords('SleepSession', since, now);
  return records && records.map((r) => ({ startTime: r.startTime, endTime: r.endTime, stages: r.stages }));
}

/** Body fat readings (percent) since `since`. Null when it can't be read. */
export async function readBodyFat(since: Date, now = new Date()): Promise<{ value: number; time: string }[] | null> {
  const records = await readAllRecords('BodyFat', since, now);
  return records && records.map((r) => ({ value: r.percentage, time: r.time }));
}

/** VO2 max readings (ml/min/kg) since `since`. Null when it can't be read. */
export async function readVo2Max(since: Date, now = new Date()): Promise<{ value: number; time: string }[] | null> {
  const records = await readAllRecords('Vo2Max', since, now);
  return records && records.map((r) => ({ value: r.vo2MillilitersPerMinuteKilogram, time: r.time }));
}

export type AggregateType = 'Steps' | 'ActiveCaloriesBurned' | 'RestingHeartRate';

/** The value out of one day's aggregate, or null when the day has none (Health Connect answers 0 for "nothing"). */
function aggregateValue(type: AggregateType, result: any): number | null {
  let v: number | undefined;
  if (type === 'Steps') v = result?.COUNT_TOTAL;
  else if (type === 'ActiveCaloriesBurned') v = result?.ACTIVE_CALORIES_TOTAL?.inKilocalories;
  else v = result?.BPM_AVG;
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  return type === 'RestingHeartRate' ? Math.round(v * 10) / 10 : Math.round(v);
}

/**
 * Daily totals (steps, active kcal) or averages (resting heart rate) per local date, from..to
 * inclusive. Health Connect adds the days up itself, which removes phone + watch duplicates using the
 * user's source priority: never sum raw records. One call per calendar year (not 15 years in one).
 * The buckets are local days: the library turns our instants into local date-times in the phone's zone
 * before slicing (checked on the Pixel against single-day totals). Null when any year can't be read.
 */
export async function readDailyAggregates(
  type: AggregateType,
  from: string,
  to: string,
): Promise<Record<string, number> | null> {
  const out: Record<string, number> = {};
  let chunkFrom = from;
  while (chunkFrom <= to) {
    const yearEnd = `${chunkFrom.slice(0, 4)}-12-31`;
    const chunkTo = yearEnd < to ? yearEnd : to;
    const res = await safe(() =>
      aggregateGroupByPeriod({
        recordType: type,
        timeRangeFilter: {
          operator: 'between',
          startTime: parseLocalDate(chunkFrom).toISOString(),
          endTime: parseLocalDate(addDays(chunkTo, 1)).toISOString(),
        },
        timeRangeSlicer: { period: 'DAYS', length: 1 },
      }),
    );
    if (!res) return null;
    for (const bucket of res) {
      // startTime is a local date-time such as "2026-12-08T00:00".
      const date = String(bucket.startTime).slice(0, 10);
      const v = aggregateValue(type, bucket.result);
      if (v !== null && date >= chunkFrom && date <= chunkTo) out[date] = v;
    }
    chunkFrom = addDays(chunkTo, 1);
  }
  return out;
}

/** Steps and active calories for a local day, plus the latest weight. Only reads what's granted. */
export async function readHealthDay(granted: HealthRecordType[], localDate = toLocalDate()): Promise<HealthDay> {
  const timeRangeFilter = { operator: 'between' as const, ...dayRange(localDate) };
  const [steps, active, weight] = await Promise.all([
    granted.includes('Steps')
      ? safe(() => aggregateRecord({ recordType: 'Steps', timeRangeFilter }))
      : Promise.resolve(null),
    granted.includes('ActiveCaloriesBurned')
      ? safe(() => aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter }))
      : Promise.resolve(null),
    granted.includes('Weight') ? readLatestWeight() : Promise.resolve(null),
  ]);
  return {
    steps: steps ? Math.round(steps.COUNT_TOTAL) : null,
    activeKcal: active ? Math.round(active.ACTIVE_CALORIES_TOTAL.inKilocalories) : null,
    weight,
  };
}
