import { nowIso } from '@/lib/dates';

import { runInTransaction } from './tx';
import type { Db } from './types';

/** The daily values kept per local day. All nullable: null = no data, never 0. */
export const HEALTH_FIELDS = ['steps', 'active_kcal', 'resting_hr', 'sleep_min', 'body_fat_pct', 'vo2max', 'distance_m', 'lean_mass_kg'] as const;
export type HealthField = (typeof HEALTH_FIELDS)[number];
/** Stored the same way, but only shown on the lean mass detail screen (no card of their own). */
export const EXTRA_FIELDS = ['body_water_kg', 'bone_mass_kg'] as const;
export type ExtraField = (typeof EXTRA_FIELDS)[number];

/** Totals that grow all day (steps, active calories): today isn't averaged until it's over (F11). */
export const TODAY_WAITS: readonly HealthField[] = ['steps', 'active_kcal', 'distance_m'];

export interface HealthDayRow {
  date: string;
  steps: number | null;
  active_kcal: number | null;
  resting_hr: number | null;
  sleep_min: number | null;
  body_fat_pct: number | null;
  vo2max: number | null;
  distance_m: number | null;
  lean_mass_kg: number | null;
  body_water_kg: number | null;
  bone_mass_kg: number | null;
}

const COLS = `date, ${[...HEALTH_FIELDS, ...EXTRA_FIELDS].join(', ')}`;

/**
 * Stores one field's daily values (date → value). Health Connect is the source of truth, so a value
 * overwrites what was stored; a day Health Connect no longer reports is left as it was. One
 * transaction and one lookup for the whole import (a full history is thousands of days). Returns how
 * many days were added or changed.
 */
export async function upsertHealthDays(db: Db, field: HealthField | ExtraField, values: Readonly<Record<string, number>>): Promise<number> {
  if (!(HEALTH_FIELDS as readonly string[]).includes(field) && !(EXTRA_FIELDS as readonly string[]).includes(field)) throw new Error(`Unknown health field: ${field}`);
  const dates = Object.keys(values)
    .filter((d) => Number.isFinite(values[d]))
    .sort();
  if (dates.length === 0) return 0;
  let changed = 0;
  await runInTransaction(db, async () => {
    const rows = await db.getAllAsync<{ date: string; v: number | null }>(
      `SELECT date, ${field} AS v FROM health_days WHERE date >= ? AND date <= ?`,
      dates[0],
      dates[dates.length - 1],
    );
    const have = new Map(rows.map((r) => [r.date, r.v]));
    for (const date of dates) {
      const value = values[date];
      if (have.has(date)) {
        const old = have.get(date);
        if (old != null && Math.abs(old - value) < 0.0005) continue;
        await db.runAsync(`UPDATE health_days SET ${field} = ?, updated_at = ? WHERE date = ?`, value, nowIso(), date);
      } else {
        const now = nowIso();
        await db.runAsync(`INSERT INTO health_days (date, ${field}, created_at, updated_at) VALUES (?, ?, ?, ?)`, date, value, now, now);
      }
      changed++;
    }
  });
  return changed;
}

/** Days from..to (inclusive), oldest first. */
export async function healthDays(db: Db, from: string, to: string): Promise<HealthDayRow[]> {
  return db.getAllAsync<HealthDayRow>(`SELECT ${COLS} FROM health_days WHERE date >= ? AND date <= ? ORDER BY date ASC`, from, to);
}

/** The first date each field has data (null = never), for the "All" range and for which cards to show. */
export async function healthBounds(db: Db): Promise<Record<HealthField, string | null>> {
  const row = await db.getFirstAsync<Record<HealthField, string | null>>(
    `SELECT ${HEALTH_FIELDS.map((f) => `MIN(CASE WHEN ${f} IS NOT NULL THEN date END) AS ${f}`).join(', ')} FROM health_days`,
  );
  return row ?? { steps: null, active_kcal: null, resting_hr: null, sleep_min: null, body_fat_pct: null, vo2max: null, distance_m: null, lean_mass_kg: null };
}

/** How much Health Connect data the app has kept: days in health_days and imported weigh-ins. */
export async function importedHealthCount(db: Db): Promise<{ days: number; weighIns: number }> {
  const days = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM health_days`);
  const weighIns = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM body_weights WHERE source = 'health_connect'`);
  return { days: days?.n ?? 0, weighIns: weighIns?.n ?? 0 };
}

/**
 * Deletes everything the app copied from Health Connect: the daily values and the weigh-ins it
 * imported. Weigh-ins and waist entries made in the app stay. Nothing in Health Connect changes.
 * Only meant for when access is off: a sync with access on reads it all again.
 */
export async function deleteImportedHealthData(db: Db): Promise<void> {
  await runInTransaction(db, async () => {
    await db.runAsync(`DELETE FROM health_days`);
    await db.runAsync(`DELETE FROM watch_sessions`);
    await db.runAsync(`DELETE FROM body_weights WHERE source = 'health_connect'`);
  });
}
