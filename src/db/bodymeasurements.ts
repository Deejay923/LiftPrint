import { nowIso } from '@/lib/dates';
import { newId } from '@/lib/id';

import type { Db } from './types';

export type LengthUnit = 'cm' | 'in';

export interface Waist {
  id: string;
  date: string;
  waist_cm: number;
  waist_input: number | null;
  input_unit: LengthUnit | null;
}

export const CM_PER_INCH = 2.54;

export function toCm(value: number, unit: LengthUnit): number {
  return unit === 'cm' ? value : value * CM_PER_INCH;
}

export function fromCm(cm: number, unit: LengthUnit): number {
  return unit === 'cm' ? cm : cm / CM_PER_INCH;
}

/** The waist unit follows the weight unit: kg → cm, lb → in. */
export function waistUnitFor(weightUnit: 'kg' | 'lb'): LengthUnit {
  return weightUnit === 'lb' ? 'in' : 'cm';
}

const COLS = `id, date, waist_cm, waist_input, input_unit`;

/** Saves the waist for `date` (replacing that day's), stored as cm plus exactly what was typed. */
export async function saveWaist(db: Db, date: string, value: number, unit: LengthUnit): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO body_measurements (id, date, waist_cm, waist_input, input_unit, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET waist_cm = excluded.waist_cm, waist_input = excluded.waist_input,
       input_unit = excluded.input_unit, updated_at = excluded.updated_at`,
    newId(),
    date,
    toCm(value, unit),
    value,
    unit,
    now,
    now,
  );
}

/**
 * The waist field of a weigh-in sheet: a value saves it, null (the field emptied) removes that day's
 * waist. The field is prefilled with the day's waist, so emptying it is a deliberate removal.
 */
export async function saveOrClearWaist(db: Db, date: string, value: number | null, unit: LengthUnit): Promise<void> {
  if (value == null) await deleteWaist(db, date);
  else await saveWaist(db, date, value, unit);
}

export async function deleteWaist(db: Db, date: string): Promise<void> {
  await db.runAsync(`DELETE FROM body_measurements WHERE date = ?`, date);
}

export async function getWaist(db: Db, date: string): Promise<Waist | null> {
  return db.getFirstAsync<Waist>(`SELECT ${COLS} FROM body_measurements WHERE date = ?`, date);
}

/** Waist entries from..to (inclusive, either optional), oldest first. */
export async function listWaist(db: Db, from?: string, to?: string): Promise<Waist[]> {
  return db.getAllAsync<Waist>(
    `SELECT ${COLS} FROM body_measurements WHERE date >= ? AND date <= ? ORDER BY date ASC`,
    from ?? '0000-00-00',
    to ?? '9999-99-99',
  );
}

/** The waist shown in `unit`: exactly what was typed when it was typed in that unit, else converted (0.1 steps). */
export function displayWaist(w: Pick<Waist, 'waist_cm' | 'waist_input' | 'input_unit'>, unit: LengthUnit): number {
  if (w.waist_input != null && w.input_unit === unit) return w.waist_input;
  return Math.round(fromCm(w.waist_cm, unit) * 10) / 10;
}

/** Parses a typed waist in `unit`; null when it isn't a plausible waist (40–250 cm). */
export function parseWaistInput(text: string, unit: LengthUnit): number | null {
  const n = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return null;
  const cm = toCm(n, unit);
  return cm >= 40 && cm <= 250 ? n : null;
}

/** An error for a typed waist, or null. Empty is fine: the waist is optional. */
export function waistError(text: string, unit: LengthUnit): string | null {
  if (text.trim() === '') return null;
  return parseWaistInput(text, unit) == null ? `Enter your waist in ${unit}, like ${unit === 'cm' ? '85' : '33.5'}.` : null;
}
