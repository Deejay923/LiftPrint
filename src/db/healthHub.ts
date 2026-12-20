/** What the Health tab and the metric screens read for one chosen day. */
import { healthBounds, healthDays, type HealthDayRow, type HealthField } from '@/db/health';
import type { Db } from '@/db/types';
import { addDays } from '@/lib/dates';
import type { Reading } from '@/lib/healthCards';

export interface HealthHubData {
  date: string;
  bounds: Record<HealthField, string | null>;
  firstWeighIn: string | null;
  /** The stored days of the week ending on `date`, oldest first. */
  week: HealthDayRow[];
  /** Weigh-ins (kg) of that week. */
  weighIns: Reading[];
  /** The latest reading on or before `date` (null = none yet). */
  latest: { weight: Reading | null; body_fat_pct: Reading | null; vo2max: Reading | null; lean_mass_kg: Reading | null };
}

function latestHealthReading(db: Db, field: 'body_fat_pct' | 'vo2max' | 'lean_mass_kg', date: string): Promise<Reading | null> {
  return db.getFirstAsync<Reading>(
    `SELECT date, ${field} AS value FROM health_days WHERE date <= ? AND ${field} IS NOT NULL ORDER BY date DESC LIMIT 1`,
    date,
  );
}

export async function loadHealthHub(db: Db, date: string): Promise<HealthHubData> {
  const from = addDays(date, -6);
  const [bounds, first, week, weighIns, weight, bodyFat, vo2max, lean] = await Promise.all([
    healthBounds(db),
    db.getFirstAsync<{ date: string | null }>(`SELECT MIN(date) AS date FROM body_weights`),
    healthDays(db, from, date),
    db.getAllAsync<Reading>(`SELECT date, weight_kg AS value FROM body_weights WHERE date >= ? AND date <= ? ORDER BY date ASC`, from, date),
    db.getFirstAsync<Reading>(`SELECT date, weight_kg AS value FROM body_weights WHERE date <= ? ORDER BY date DESC LIMIT 1`, date),
    latestHealthReading(db, 'body_fat_pct', date),
    latestHealthReading(db, 'vo2max', date),
    latestHealthReading(db, 'lean_mass_kg', date),
  ]);
  return { date, bounds, firstWeighIn: first?.date ?? null, week, weighIns, latest: { weight, body_fat_pct: bodyFat, vo2max, lean_mass_kg: lean } };
}

/** The first day with any health data or weigh-in, or null when there is none. */
export function firstHealthDate(data: Pick<HealthHubData, 'bounds' | 'firstWeighIn'>): string | null {
  return [...Object.values(data.bounds), data.firstWeighIn].reduce<string | null>(
    (min, d) => (d != null && (min == null || d < min) ? d : min),
    null,
  );
}
