/**
 * The rules of the Health tab: which cards show, what each one says for a chosen day, and how that
 * day is labelled. No React, no database.
 */
import { TODAY_WAITS, type HealthField } from '@/db/health';
import type { HealthHubData } from '@/db/healthHub';
import type { HealthRecordType } from '@/health/healthConnect';
import { addDays, daysBetween, formatDateLabel, parseLocalDate, toLocalDate } from '@/lib/dates';
import { formatSleep, healthSummary, type HealthDayValue } from '@/lib/health';
import { distanceUnitFor, formatNumber, fromKg, metresTo, type WeightUnit } from '@/lib/units';

export type HealthMetric = HealthField | 'weight';

/** In card order. Active calories stay last: shown for interest only. */
export const HEALTH_METRICS: readonly HealthMetric[] = [
  'steps',
  'distance_m',
  'sleep_min',
  'resting_hr',
  'weight',
  'body_fat_pct',
  'lean_mass_kg',
  'vo2max',
  'active_kcal',
];

export const METRIC_TITLE: Record<HealthMetric, string> = {
  steps: 'Steps',
  distance_m: 'Distance',
  sleep_min: 'Sleep',
  resting_hr: 'Resting heart rate',
  weight: 'Weight',
  body_fat_pct: 'Body fat',
  lean_mass_kg: 'Lean mass',
  vo2max: 'VO2 max',
  active_kcal: 'Active calories',
};

const METRIC_TYPE: Record<HealthMetric, HealthRecordType> = {
  steps: 'Steps',
  distance_m: 'Distance',
  sleep_min: 'SleepSession',
  resting_hr: 'RestingHeartRate',
  weight: 'Weight',
  body_fat_pct: 'BodyFat',
  lean_mass_kg: 'LeanBodyMass',
  vo2max: 'Vo2Max',
  active_kcal: 'ActiveCaloriesBurned',
};

/** Metrics measured now and then, rather than once a day. */
export type ReadingMetric = 'weight' | 'body_fat_pct' | 'vo2max' | 'lean_mass_kg';

/**
 * Readings (taken now and then) show the latest one on or before the day. The rest are daily values:
 * that day's number or nothing.
 */
export function isReading(metric: HealthMetric): metric is ReadingMetric {
  return metric === 'weight' || metric === 'body_fat_pct' || metric === 'vo2max' || metric === 'lean_mass_kg';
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

export function formatMetric(metric: HealthMetric, value: number, unit: WeightUnit): string {
  switch (metric) {
    case 'steps':
      return `${Math.round(value).toLocaleString()} steps`;
    case 'distance_m': {
      const du = distanceUnitFor(unit);
      return `${formatNumber(metresTo(value, du), 2)} ${du}`;
    }
    case 'lean_mass_kg':
      return `${formatNumber(fromKg(value, unit), 1)} ${unit}`;
    case 'sleep_min':
      return formatSleep(value);
    case 'resting_hr':
      return `${Math.round(value)} bpm`;
    case 'weight':
      return `${formatNumber(fromKg(value, unit), 1)} ${unit}`;
    case 'body_fat_pct':
      return `${formatNumber(value, 1)}%`;
    case 'vo2max':
      return `${formatNumber(value, 1)} ml/min/kg`;
    case 'active_kcal':
      return `${Math.round(value).toLocaleString()} kcal`;
  }
}

/** Today's numbers as Health Connect reports them right now (the same as Today's card). */
export interface LiveDay {
  steps: number | null;
  activeKcal: number | null;
}

/** The stored (or live) values of one metric for the week ending on `data.date`, one per day. */
export function weekValues(metric: HealthMetric, data: HealthHubData, live: LiveDay | null): HealthDayValue[] {
  const stored =
    metric === 'weight'
      ? new Map(data.weighIns.map((w) => [w.date, w.value]))
      : new Map(data.week.map((r) => [r.date, r[metric]]));
  const liveValue = metric === 'steps' ? live?.steps : metric === 'active_kcal' ? live?.activeKcal : null;
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(data.date, i - 6);
    const value = date === data.date && liveValue != null ? liveValue : (stored.get(date) ?? null);
    return { date, value };
  });
}

export interface MetricOnDay {
  /** null = nothing that day (daily values) or no reading yet (readings). */
  value: number | null;
  /** Readings: "3 days earlier" when the value is older than the day. */
  age: string;
  /** Daily values: the average of the 7 days ending on the day, over the days with data. */
  average: number | null;
}

/** What a card or a metric screen says about `data.date`. `live` is only passed for today. */
export function metricOnDay(
  metric: HealthMetric,
  data: HealthHubData,
  live: LiveDay | null,
  today: string = toLocalDate(),
): MetricOnDay {
  if (isReading(metric)) {
    const reading = data.latest[metric];
    return { value: reading?.value ?? null, age: reading ? readingAgeLabel(reading.date, data.date) : '', average: null };
  }
  const values = weekValues(metric, data, live);
  // Steps and calories grow all day, so today stays out of the average until it's over, whether the
  // number comes live from Health Connect or from the last sync (as on Progress).
  const exclude = data.date === today && TODAY_WAITS.includes(metric) ? today : undefined;
  return {
    value: values[values.length - 1].value,
    age: '',
    average: healthSummary(values, addDays(data.date, -6), data.date, exclude).average,
  };
}
