import type { WatchSessionInput } from '@/db/watchSessions';
import type { SleepSessionLike } from '@/lib/health';

import {
  READ_TYPES,
  type AggregateType,
  type HealthDay,
  type HealthRecordType,
  type HealthStatus,
  type HeartBucket,
  type LatestWeight,
} from './types';

export * from './types';

/** HealthKit has no body water mass or bone mass types; omitted on non-Android platforms. */
export const SUPPORTED_TYPES: HealthRecordType[] = READ_TYPES.filter(
  (t) => t !== 'BodyWaterMass' && t !== 'BoneMass',
);

export async function getHealthStatus(): Promise<HealthStatus> {
  return { kind: 'unavailable' };
}

export async function connectHealth(): Promise<HealthStatus> {
  return { kind: 'unavailable' };
}

export function openHealthSettings(): void {}

export async function readLatestWeight(_now?: Date): Promise<LatestWeight | null> {
  return null;
}

export async function readWeightHistory(_since: Date, _now?: Date): Promise<{ kg: number; time: string }[] | null> {
  return null;
}

export async function readSleepSessions(_since: Date, _now?: Date): Promise<SleepSessionLike[] | null> {
  return null;
}

export async function readBodyFat(_since: Date, _now?: Date): Promise<{ value: number; time: string }[] | null> {
  return null;
}

export async function readVo2Max(_since: Date, _now?: Date): Promise<{ value: number; time: string }[] | null> {
  return null;
}

export async function readBodyMass(
  _type: 'LeanBodyMass' | 'BodyWaterMass' | 'BoneMass',
  _since: Date,
  _now?: Date,
): Promise<{ value: number; time: string }[] | null> {
  return null;
}

export async function readExerciseSessions(_since: Date, _now?: Date): Promise<WatchSessionInput[] | null> {
  return null;
}

export async function readHeartBuckets(_start: Date, _end: Date, _minutes: number): Promise<HeartBucket[] | null> {
  return null;
}

export async function readOxygen(_start: Date, _end: Date): Promise<{ value: number; time: string }[] | null> {
  return null;
}

export async function readDailyAggregates(
  _type: AggregateType,
  _from: string,
  _to: string,
): Promise<Record<string, number> | null> {
  return null;
}

export async function readHealthDay(_granted: HealthRecordType[], _localDate?: string): Promise<HealthDay> {
  return { steps: null, activeKcal: null, weight: null };
}
