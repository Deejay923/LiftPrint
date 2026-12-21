/**
 * Plate maths for barbells: what to load on each side for a total weight, greedy from the
 * heaviest plate. Anything that can't be made from the plates is reported as a remainder.
 */
import { formatNumber, type WeightUnit } from '@/lib/units';

export const DEFAULT_BAR: Record<WeightUnit, number> = { kg: 20, lb: 45 };
export const DEFAULT_PLATES: Record<WeightUnit, number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
};

export interface PlateResult {
  /** Plates for one side, heaviest first. */
  perSide: number[];
  /** Total weight that couldn't be loaded (both sides together); 0 when exact. */
  remainder: number;
  /** The weight is less than the bar. */
  belowBar: boolean;
}

const EPS = 1e-6;

/**
 * `sides` is 1 for a one-arm plate-loaded machine: the whole weight goes on that arm's horn,
 * so "per side" would halve it.
 */
export function platesFor(total: number, bar: number, plates: readonly number[], sides: 1 | 2 = 2): PlateResult {
  if (total < bar - EPS) return { perSide: [], remainder: 0, belowBar: true };
  let side = (total - bar) / sides;
  const perSide: number[] = [];
  for (const p of [...plates].filter((x) => x > 0).sort((a, b) => b - a)) {
    while (side >= p - EPS) {
      perSide.push(p);
      side -= p;
    }
  }
  const remainder = Math.round(side * sides * 1000) / 1000;
  return { perSide, remainder: remainder < EPS ? 0 : remainder, belowBar: false };
}

/** "45 + 25 + 5 per side", "20 + 5 on the arm", "Just the bar", "Below the 45 lb bar". */
export function describePlates(r: PlateResult, bar: number, unit: WeightUnit, sides: 1 | 2 = 2): string {
  if (r.belowBar) return `Below the ${formatNumber(bar)} ${unit} bar`;
  // Plate-loaded machines have no bar (bar 0): nothing on the sled isn't "just the bar".
  const load = r.perSide.length
    ? `${groupPlates(r.perSide)}${sides === 1 ? ' on the arm' : ' per side'}`
    : bar === 0 ? 'No plates' : 'Just the bar';
  return r.remainder > 0 ? `${load} (${formatNumber(r.remainder)} ${unit} can't be loaded)` : load;
}

/** [45, 45, 10] → "2×45 + 10". */
function groupPlates(list: number[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < list.length) {
    let j = i;
    while (j < list.length && list[j] === list[i]) j++;
    const n = j - i;
    out.push(n > 1 ? `${n}×${formatNumber(list[i])}` : formatNumber(list[i]));
    i = j;
  }
  return out.join(' + ');
}

/**
 * "45, 35, 25" → [45, 35, 25]; null if anything isn't a positive number. Plates are separated
 * by spaces, ";" or a comma followed by a space; a comma between digits is a decimal comma
 * ("2,5, 1,25" → [2.5, 1.25]), so "45,35,25" is rejected rather than misread.
 */
export function parsePlateList(text: string): number[] | null {
  const parts = text.split(/;|,\s+|,$|\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  const nums = parts.map((p) => (/^\d+(,\d+)?$/.test(p) ? Number(p.replace(',', '.')) : Number(p)));
  if (nums.some((n) => !Number.isFinite(n) || n <= 0)) return null;
  return [...new Set(nums)].sort((a, b) => b - a);
}
