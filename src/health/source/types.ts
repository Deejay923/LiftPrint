import type { WatchSessionInput } from '@/db/watchSessions';
import { addDays, parseLocalDate } from '@/lib/dates';
import type { SleepSessionLike } from '@/lib/health';

export type HealthRecordType =
  | 'Steps'
  | 'ActiveCaloriesBurned'
  | 'Weight'
  | 'SleepSession'
  | 'RestingHeartRate'
  | 'BodyFat'
  | 'Vo2Max'
  | 'Distance'
  | 'ExerciseSession'
  | 'HeartRate'
  | 'OxygenSaturation'
  | 'LeanBodyMass'
  | 'BodyWaterMass'
  | 'BoneMass';

export const READ_TYPES: HealthRecordType[] = [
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
];

export type HealthStatus =
  /** Platform health store isn't available on this device. */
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

export interface HeartBucket {
  /** Start of the bucket (ISO). */
  time: string;
  min: number;
  avg: number;
  max: number;
}

export type AggregateType = 'Steps' | 'ActiveCaloriesBurned' | 'RestingHeartRate' | 'Distance';

/** Start and end of a local calendar day as ISO strings (DST-safe: uses local midnights). */
export function dayRange(localDate: string): { startTime: string; endTime: string } {
  const start = parseLocalDate(localDate);
  const end = parseLocalDate(addDays(localDate, 1));
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

export interface HealthSource {
  readonly SUPPORTED_TYPES: HealthRecordType[];
  getHealthStatus(): Promise<HealthStatus>;
  connectHealth(): Promise<HealthStatus>;
  openHealthSettings(): void;
  readLatestWeight(now?: Date): Promise<LatestWeight | null>;
  readWeightHistory(since: Date, now?: Date): Promise<{ kg: number; time: string }[] | null>;
  readSleepSessions(since: Date, now?: Date): Promise<SleepSessionLike[] | null>;
  readBodyFat(since: Date, now?: Date): Promise<{ value: number; time: string }[] | null>;
  readVo2Max(since: Date, now?: Date): Promise<{ value: number; time: string }[] | null>;
  readBodyMass(
    type: 'LeanBodyMass' | 'BodyWaterMass' | 'BoneMass',
    since: Date,
    now?: Date,
  ): Promise<{ value: number; time: string }[] | null>;
  readExerciseSessions(since: Date, now?: Date): Promise<WatchSessionInput[] | null>;
  readHeartBuckets(start: Date, end: Date, minutes: number): Promise<HeartBucket[] | null>;
  readOxygen(start: Date, end: Date): Promise<{ value: number; time: string }[] | null>;
  readDailyAggregates(type: AggregateType, from: string, to: string): Promise<Record<string, number> | null>;
  readHealthDay(granted: HealthRecordType[], localDate?: string): Promise<HealthDay>;
}
