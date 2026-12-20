import { importHealthWeights } from '@/db/bodyweight';
import { upsertHealthDays, type ExtraField, type HealthField } from '@/db/health';
import { syncWatchSessions } from '@/db/watchSessions';
import type { Db } from '@/db/types';
import {
  readBodyFat,
  readBodyMass,
  readExerciseSessions,
  readDailyAggregates,
  readSleepSessions,
  readVo2Max,
  readWeightHistory,
  type AggregateType,
  type HealthRecordType,
} from '@/health/healthConnect';
import { addDays, parseLocalDate, toLocalDate } from '@/lib/dates';
import { latestPerDay, sleepByWakeDate } from '@/lib/health';

/**
 * How far back the full import asks. Health Connect answers only with what it may share: the 30 days
 * before access was first allowed, or everything once the history permission is granted.
 */
export const FIRST_DAY = '2010-01-01';
/** Later syncs only look this far back (watches sync late, so a week, not just today). */
export const RECENT_DAYS = 7;

const AGGREGATE_FIELD: Record<AggregateType, HealthField> = {
  Steps: 'steps',
  ActiveCaloriesBurned: 'active_kcal',
  RestingHeartRate: 'resting_hr',
  Distance: 'distance_m',
};

const BODY_MASS_FIELD: Record<'LeanBodyMass' | 'BodyWaterMass' | 'BoneMass', HealthField | ExtraField> = {
  LeanBodyMass: 'lean_mass_kg',
  BodyWaterMass: 'body_water_kg',
  BoneMass: 'bone_mass_kg',
};

/** Latest reading per local day, as date → value. */
function dailyLatest(readings: readonly { value: number; time: string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [date, r] of latestPerDay(readings, (x) => x.time)) out[date] = r.value;
  return out;
}

/**
 * Copies one type's data from Health Connect into the app's own tables: all of it (`full`) or the
 * last RECENT_DAYS days. Returns how many days were added or changed, or null when Health Connect
 * couldn't be read (nothing was stored, so the caller should try the full import again later).
 */
export async function syncHealthType(db: Db, type: HealthRecordType, full: boolean, now = new Date()): Promise<number | null> {
  const today = toLocalDate(now);
  const fromDate = full ? FIRST_DAY : addDays(today, -RECENT_DAYS);
  const since = parseLocalDate(fromDate);
  switch (type) {
    case 'Weight': {
      const records = await readWeightHistory(since, now);
      return records && importHealthWeights(db, records);
    }
    case 'Steps':
    case 'ActiveCaloriesBurned':
    case 'RestingHeartRate':
    case 'Distance': {
      const values = await readDailyAggregates(type, fromDate, today);
      return values && upsertHealthDays(db, AGGREGATE_FIELD[type], values);
    }
    case 'SleepSession': {
      // A night that wakes on `fromDate` began the evening before. Read a day earlier, then keep only
      // wake dates in range, so the first day never ends up as just a nap (overwriting the full night).
      const sessions = await readSleepSessions(parseLocalDate(addDays(fromDate, -1)), now);
      if (!sessions) return null;
      const perDate = Object.entries(sleepByWakeDate(sessions)).filter(([date]) => date >= fromDate);
      return upsertHealthDays(db, 'sleep_min', Object.fromEntries(perDate));
    }
    case 'BodyFat': {
      const readings = await readBodyFat(since, now);
      return readings && upsertHealthDays(db, 'body_fat_pct', dailyLatest(readings));
    }
    case 'LeanBodyMass':
    case 'BodyWaterMass':
    case 'BoneMass': {
      const readings = await readBodyMass(type, since, now);
      return readings && upsertHealthDays(db, BODY_MASS_FIELD[type], dailyLatest(readings));
    }
    case 'ExerciseSession': {
      // A session that began the evening before can still reach into `fromDate`; keep only those that start in range.
      const sessions = await readExerciseSessions(since, now);
      return sessions && syncWatchSessions(db, fromDate, today, sessions);
    }
    // Heart rate and blood oxygen are read live on the screens that show them; nothing is stored.
    case 'HeartRate':
    case 'OxygenSaturation':
      return 0;
    case 'Vo2Max': {
      const readings = await readVo2Max(since, now);
      return readings && upsertHealthDays(db, 'vo2max', dailyLatest(readings));
    }
  }
}
