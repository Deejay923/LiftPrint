/**
 * The rules of the Health tab: which cards show, what each one says for a chosen day, and how that
 * day is labelled. No React, no database.
 */
import type { HealthField } from '@/db/health';
import type { HealthRecordType } from '@/health/healthConnect';
import { daysBetween, formatDateLabel, parseLocalDate, toLocalDate } from '@/lib/dates';

export type HealthMetric = HealthField | 'weight';

/** In card order. Active calories stay last: shown for interest only. */
export const HEALTH_METRICS: readonly HealthMetric[] = [
  'steps',
  'sleep_min',
  'resting_hr',
  'weight',
  'body_fat_pct',
  'vo2max',
  'active_kcal',
];

export const METRIC_TITLE: Record<HealthMetric, string> = {
  steps: 'Steps',
  sleep_min: 'Sleep',
  resting_hr: 'Resting heart rate',
  weight: 'Weight',
  body_fat_pct: 'Body fat',
  vo2max: 'VO2 max',
  active_kcal: 'Active calories',
};

const METRIC_TYPE: Record<HealthMetric, HealthRecordType> = {
  steps: 'Steps',
  sleep_min: 'SleepSession',
  resting_hr: 'RestingHeartRate',
  weight: 'Weight',
  body_fat_pct: 'BodyFat',
  vo2max: 'Vo2Max',
  active_kcal: 'ActiveCaloriesBurned',
};

/**
 * Readings (taken now and then) show the latest one on or before the day. The rest are daily values:
 * that day's number or nothing.
 */
export function isReading(metric: HealthMetric): boolean {
  return metric === 'weight' || metric === 'body_fat_pct' || metric === 'vo2max';
}

/**
 * The metrics the user has something for: access allowed and data at some time. Weight needs no
 * access, because weigh-ins can be typed into the app.
 */
export function availableMetrics(
  granted: readonly HealthRecordType[],
  bounds: Readonly<Record<HealthField, string | null>>,
  hasWeighIn: boolean,
): HealthMetric[] {
  return HEALTH_METRICS.filter((m) => (m === 'weight' ? hasWeighIn : granted.includes(METRIC_TYPE[m]) && bounds[m] != null));
}

export interface Reading {
  date: string;
  value: number;
}

/** "" for the day itself, else "3 days earlier". */
export function readingAgeLabel(readingDate: string, date: string): string {
  const days = daysBetween(readingDate, date);
  return days <= 0 ? '' : `${days} ${days === 1 ? 'day' : 'days'} earlier`;
}

/** Sleep counts on the day you wake up, so today's is "Last night". */
export function sleepLabel(date: string, today: string = toLocalDate()): string {
  if (date === today) return 'Last night';
  const day = parseLocalDate(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return `Night before ${day}`;
}

/** "Today", "Yesterday" or "Mon, Dec 7", for use inside a sentence. */
export function dayInSentence(date: string, today: string = toLocalDate()): string {
  const label = formatDateLabel(date, today);
  return label === 'Today' || label === 'Yesterday' ? label.toLowerCase() : label;
}
