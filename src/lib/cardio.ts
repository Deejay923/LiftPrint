import { formatNumber, M_PER_MI, type DistanceUnit } from './units';

/**
 * Cardio machine settings logged on a set (V4): only the ones a machine actually has are shown,
 * so a bike row asks for a level and a treadmill row for incline and speed. Outdoor cardio and
 * custom exercises have none.
 */
export type MachineSetting = 'incline' | 'speed' | 'resistance';

const SETTINGS: Record<string, MachineSetting[]> = {
  'treadmill-run': ['incline', 'speed'],
  'incline-walk': ['incline', 'speed'],
  'stationary-bike': ['resistance'],
  elliptical: ['resistance'],
  'stair-climber': ['resistance'],
  'rowing-machine': ['resistance'],
  'ski-erg': ['resistance'],
};

/** Rowers and ski ergs call it a damper (1–10), not a level. */
const DAMPER = new Set(['rowing-machine', 'ski-erg']);

export function machineSettings(exerciseId: string): MachineSetting[] {
  if (!exerciseId.startsWith('seed:')) return [];
  return SETTINGS[exerciseId.slice('seed:'.length)] ?? [];
}

export function resistanceLabel(exerciseId: string): string {
  return exerciseId.startsWith('seed:') && DAMPER.has(exerciseId.slice('seed:'.length)) ? 'Damper' : 'Level';
}

/** Speed follows the distance unit: mph with miles, km/h with km. */
export function speedUnitFor(du: DistanceUnit): 'mph' | 'km/h' {
  return du === 'mi' ? 'mph' : 'km/h';
}

const KM_PER_MI = M_PER_MI / 1000;

export function kmhFrom(value: number, du: DistanceUnit): number {
  return du === 'mi' ? value * KM_PER_MI : value;
}

/** Shown to one decimal: treadmills step in 0.1. Pass round = false for a field's own text. */
export function kmhTo(kmh: number, du: DistanceUnit, round = true): number {
  const v = du === 'mi' ? kmh / KM_PER_MI : kmh;
  return round ? Math.round(v * 10) / 10 : v;
}

export interface MachineValues {
  incline_pct: number | null;
  speed_kmh: number | null;
  resistance: number | null;
}

/** "12% · 3 mph · L8", or '' when nothing is set. */
export function formatMachine(v: MachineValues, exerciseId: string, du: DistanceUnit): string {
  const parts: string[] = [];
  if (v.incline_pct != null) parts.push(`${formatNumber(v.incline_pct, 1)}%`);
  if (v.speed_kmh != null) parts.push(`${formatNumber(kmhTo(v.speed_kmh, du), 1)} ${speedUnitFor(du)}`);
  if (v.resistance != null) parts.push(`${resistanceLabel(exerciseId) === 'Damper' ? 'D' : 'L'}${formatNumber(v.resistance, 1)}`);
  return parts.join(' · ');
}
