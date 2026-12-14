import { nowIso, toLocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';
import type { WeightUnit } from '@/lib/units';

import type { Db } from './types';

export type WeighInSource = 'app' | 'health_connect';

export interface WeighIn {
  id: string;
  date: string;
  weight_kg: number;
  weight_input: number | null;
  input_unit: WeightUnit | null;
  source: WeighInSource;
}

const COLS = `id, date, weight_kg, weight_input, input_unit, source`;

/** Latest weigh-in, for bodyweight_plus and assisted exercises. */
export async function latestBodyweightKg(db: Db): Promise<number | null> {
  const r = await db.getFirstAsync<{ weight_kg: number }>(
    `SELECT weight_kg FROM body_weights ORDER BY date DESC LIMIT 1`,
  );
  return r?.weight_kg ?? null;
}

/** Saves a weigh-in for `date` (replacing that day's, whatever its source). The app's entry wins over Health Connect. */
export async function saveWeighIn(
  db: Db,
  date: string,
  kg: number,
  input: number,
  unit: WeightUnit,
): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO body_weights (id, date, weight_kg, weight_input, input_unit, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'app', ?, ?)
     ON CONFLICT(date) DO UPDATE SET weight_kg = excluded.weight_kg, weight_input = excluded.weight_input,
       input_unit = excluded.input_unit, source = 'app', updated_at = excluded.updated_at`,
    newId(),
    date,
    kg,
    input,
    unit,
    now,
    now,
  );
}

/** Saves a weigh-in for today. */
export function saveBodyweight(db: Db, kg: number, input: number, unit: WeightUnit): Promise<void> {
  return saveWeighIn(db, toLocalDate(), kg, input, unit);
}

export async function deleteWeighIn(db: Db, date: string): Promise<void> {
  await db.runAsync(`DELETE FROM body_weights WHERE date = ?`, date);
}

export async function getWeighIn(db: Db, date: string): Promise<WeighIn | null> {
  return db.getFirstAsync<WeighIn>(`SELECT ${COLS} FROM body_weights WHERE date = ?`, date);
}

/** Weigh-ins from..to (inclusive, either optional), oldest first. */
export async function listWeighIns(db: Db, from?: string, to?: string): Promise<WeighIn[]> {
  return db.getAllAsync<WeighIn>(
    `SELECT ${COLS} FROM body_weights WHERE date >= ? AND date <= ? ORDER BY date ASC`,
    from ?? '0000-00-00',
    to ?? '9999-99-99',
  );
}

export interface HealthWeight {
  kg: number;
  /** ISO timestamp of the measurement. */
  time: string;
}

/**
 * Takes Health Connect weight readings into body_weights: one per local day (the latest reading of
 * that day). Never touches a day the app has its own entry for, and skips days whose entry you
 * deleted (their tombstone is still there), so a deleted reading doesn't keep coming back.
 * Returns how many days were added or updated.
 */
export async function importHealthWeights(db: Db, records: readonly HealthWeight[]): Promise<number> {
  const perDay = new Map<string, HealthWeight>();
  for (const r of records) {
    if (!Number.isFinite(r.kg) || r.kg <= 0) continue;
    const t = new Date(r.time);
    if (Number.isNaN(t.getTime())) continue;
    const date = toLocalDate(t);
    const prev = perDay.get(date);
    if (!prev || new Date(prev.time).getTime() < t.getTime()) perDay.set(date, r);
  }
  if (perDay.size === 0) return 0;
  const dates = [...perDay.keys()].sort();
  let changed = 0;
  await db.withTransactionAsync(async () => {
    // Two lookups for the whole import, not two per day: a full Health Connect history is years long.
    const rows = await db.getAllAsync<{ date: string; source: string; weight_kg: number }>(
      `SELECT date, source, weight_kg FROM body_weights WHERE date >= ? AND date <= ?`,
      dates[0],
      dates[dates.length - 1],
    );
    const have = new Map(rows.map((r) => [r.date, r]));
    const tombstones = await db.getAllAsync<{ key: string }>(
      `SELECT key FROM deleted_rows WHERE tbl = 'body_weights' AND key >= ? AND key <= ?`,
      dates[0],
      dates[dates.length - 1],
    );
    const deleted = new Set(tombstones.map((t) => t.key));
    for (const [date, r] of perDay) {
      const existing = have.get(date);
      if (existing) {
        if (existing.source !== 'health_connect' || Math.abs(existing.weight_kg - r.kg) < 0.0005) continue;
        await db.runAsync(`UPDATE body_weights SET weight_kg = ?, updated_at = ? WHERE date = ?`, r.kg, nowIso(), date);
        changed++;
        continue;
      }
      if (deleted.has(date)) continue;
      const now = nowIso();
      await db.runAsync(
        `INSERT INTO body_weights (id, date, weight_kg, weight_input, input_unit, source, created_at, updated_at)
         VALUES (?, ?, ?, NULL, NULL, 'health_connect', ?, ?)`,
        newId(),
        date,
        r.kg,
        now,
        now,
      );
      changed++;
    }
  });
  return changed;
}
