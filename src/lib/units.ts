export type WeightUnit = 'kg' | 'lb';

export const KG_PER_LB = 0.45359237;

/** Smallest plate-friendly step for each unit, used by steppers and progression. */
export const WEIGHT_INCREMENT: Record<WeightUnit, number> = { kg: 2.5, lb: 5 };

/** Precision used when a value must be converted for display. */
const DISPLAY_STEP: Record<WeightUnit, number> = { kg: 0.25, lb: 0.5 };

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value * KG_PER_LB;
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg / KG_PER_LB;
}

export function roundTo(value: number, step: number): number {
  // Work in integer multiples to avoid float drift like 102.49999.
  return Math.round(value / step) * step;
}

/** A weight as stored: kg for maths, plus exactly what the user typed. */
export interface StoredWeight {
  weight_kg: number | null;
  weight_input: number | null;
  input_unit: WeightUnit | null;
}

export function makeStoredWeight(value: number | null, unit: WeightUnit): StoredWeight {
  if (value == null || Number.isNaN(value)) {
    return { weight_kg: null, weight_input: null, input_unit: null };
  }
  return { weight_kg: toKg(value, unit), weight_input: value, input_unit: unit };
}

/**
 * The number to show in `displayUnit`. If the user typed it in that unit we show it verbatim
 * (225 lb stays 225 lb); otherwise convert from kg and round to a sensible step.
 */
export function displayWeight(w: StoredWeight, displayUnit: WeightUnit): number | null {
  if (w.weight_input != null && w.input_unit === displayUnit) return w.weight_input;
  if (w.weight_kg == null) return null;
  return roundTo(fromKg(w.weight_kg, displayUnit), DISPLAY_STEP[displayUnit]);
}

/** Converts a raw kg value (e.g. a computed e1RM) for display. */
export function kgForDisplay(kg: number, unit: WeightUnit): number {
  return roundTo(fromKg(kg, unit), DISPLAY_STEP[unit]);
}

export function formatNumber(n: number | null | undefined, maxDecimals = 2): string {
  if (n == null || Number.isNaN(n)) return '';
  const fixed = n.toFixed(maxDecimals);
  return fixed.replace(/\.?0+$/, '');
}

export function formatWeight(kg: number | null | undefined, unit: WeightUnit): string {
  if (kg == null) return '–';
  return `${formatNumber(kgForDisplay(kg, unit))} ${unit}`;
}

/** Parses user input like "102.5" or "102,5"; returns null for empty/invalid. */
export function parseDecimal(text: string): number | null {
  const cleaned = text.replace(',', '.').trim();
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export const CM_PER_IN = 2.54;
