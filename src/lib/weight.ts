import { addDays, daysBetween } from '@/lib/dates';
import { fromKg, type WeightUnit } from '@/lib/units';

export interface DatedWeight {
  date: string;
  weight_kg: number;
}

/** Weigh-ins needed in each 7-day window before a trend is shown. */
export const MIN_WEIGH_INS = 2;

export type WeightTrend =
  | { kind: 'ok'; currentAvgKg: number; previousAvgKg: number; deltaKg: number }
  | { kind: 'not-enough' };

function windowAverage(rows: readonly DatedWeight[], from: string, to: string): { avg: number; n: number } {
  let sum = 0;
  let n = 0;
  for (const r of rows) {
    if (r.date >= from && r.date <= to) {
      sum += r.weight_kg;
      n++;
    }
  }
  return { avg: n > 0 ? sum / n : 0, n };
}

/**
 * The average weight of the 7 days ending on `date`, or null with fewer than MIN_WEIGH_INS
 * weigh-ins in them. Unlike weightTrend it needs no earlier baseline (photo compare uses it).
 */
export function weekAverageKg(rows: readonly DatedWeight[], date: string): number | null {
  const w = windowAverage(rows, addDays(date, -6), date);
  return w.n >= MIN_WEIGH_INS ? w.avg : null;
}

/**
 * The last 7 days' average weight (today and the 6 days before) against the 14 days before those.
 * The baseline is two weeks wide because most people don't weigh in daily, and one thin week
 * shouldn't hide the trend. Each window needs MIN_WEIGH_INS weigh-ins, else there's no trend yet.
 */
export function weightTrend(rows: readonly DatedWeight[], today: string): WeightTrend {
  const cur = windowAverage(rows, addDays(today, -6), today);
  const prev = windowAverage(rows, addDays(today, -20), addDays(today, -7));
  if (cur.n < MIN_WEIGH_INS || prev.n < MIN_WEIGH_INS) return { kind: 'not-enough' };
  return { kind: 'ok', currentAvgKg: cur.avg, previousAvgKg: prev.avg, deltaKg: cur.avg - prev.avg };
}

/** A weight as the user reads it, e.g. "182.4 lb". */
export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${(Math.round(fromKg(kg, unit) * 10) / 10).toFixed(1)} ${unit}`;
}

/** "+0.4 lb vs the 2 weeks before" / "−0.4 kg vs the 2 weeks before" / "No change vs before". */
export function trendLine(t: WeightTrend, unit: WeightUnit): string {
  if (t.kind === 'not-enough') return 'Not enough weigh-ins yet';
  const d = Math.round(fromKg(Math.abs(t.deltaKg), unit) * 10) / 10;
  if (d === 0) return 'No change vs before';
  return `${t.deltaKg < 0 ? '−' : '+'}${d.toFixed(1)} ${unit} vs the 2 weeks before`;
}

export const SCALE_NOTE =
  'Water, salt, carbs and digestion swing the scale 1–2 kg in a day. The week-to-week average is the real direction.';

/**
 * The line under the weight heading on Progress. Like trendLine, but when the real reason for no
 * trend is that you haven't weighed in lately, it says so (and when) instead of "not enough".
 */
export function trendHeadline(t: WeightTrend, unit: WeightUnit, lastDate: string | null, today: string): string {
  if (t.kind === 'ok') return trendLine(t, unit);
  if (lastDate == null) return 'Not enough weigh-ins yet';
  const days = daysBetween(lastDate, today);
  if (days >= 7) return `No weigh-ins in the last 7 days (last one ${days} days ago)`;
  return 'Not enough weigh-ins yet';
}
