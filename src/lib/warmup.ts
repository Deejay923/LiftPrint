/**
 * Warm-up ramp from the first working weight: bar × 10, ~50% × 5, ~70% × 3, ~85% × 1. Light
 * weights get fewer steps. Weights are rounded to the unit's increment; steps under the bar (or
 * at zero), steps within one increment of the previous one and anything at or above the working
 * weight are dropped.
 */
import { roundTo, WEIGHT_INCREMENT, type WeightUnit } from '@/lib/units';

export interface WarmupStep {
  weight: number;
  reps: number;
}

export function warmupRamp(working: number, unit: WeightUnit, bar: number | null): WarmupStep[] {
  if (!(working > 0)) return [];
  const inc = WEIGHT_INCREMENT[unit];
  const light = bar != null ? working <= bar * 2 : working < (unit === 'kg' ? 20 : 45);
  const pcts: [number, number][] = light ? [[0.6, 6]] : [[0.5, 5], [0.7, 3], [0.85, 1]];
  const steps: WarmupStep[] = [];
  if (bar != null && working > bar) steps.push({ weight: bar, reps: 10 });
  for (const [pct, reps] of pcts) {
    const w = roundTo(working * pct, inc);
    if (w <= 0 || w >= working) continue;
    if (bar != null && w < bar) continue;
    const last = steps[steps.length - 1];
    // A step one increment above the last isn't worth doing.
    if (last && w <= last.weight + inc) continue;
    steps.push({ weight: w, reps });
  }
  return steps;
}
