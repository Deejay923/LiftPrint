/**
 * A hidden diagnostic (long-press the version line on Profile) that finds out what other apps really
 * write to Health Connect on a phone, to plan which cards are worth building. The report holds counts,
 * app package names and record shapes: no health values, no locations. Nothing is stored.
 */
import {
  ExerciseType,
  getGrantedPermissions,
  initialize,
  readRecords,
  requestPermission,
  SleepStageType,
  type Permission,
  type RecordType,
} from 'react-native-health-connect';

/** Each needs its android.permission.health.READ_* in app.json (StepsCadence shares Steps'). */
export const PROBE_TYPES = [
  'Distance',
  'FloorsClimbed',
  'ElevationGained',
  'ExerciseSession',
  'HeartRate',
  'HeartRateVariabilityRmssd',
  'OxygenSaturation',
  'RespiratoryRate',
  'TotalCaloriesBurned',
  'BasalMetabolicRate',
  'Hydration',
  'BloodPressure',
  'BloodGlucose',
  'BodyTemperature',
  'SkinTemperature',
  'BodyWaterMass',
  'BoneMass',
  'LeanBodyMass',
  'Speed',
  'StepsCadence',
  'Power',
  'SleepSession',
] as const satisfies readonly RecordType[];

type ProbeType = (typeof PROBE_TYPES)[number];

const PROBE_DAYS = 7;

const nameOf = (table: Readonly<Record<string, number>>, value: number) =>
  Object.keys(table).find((k) => table[k] === value) ?? String(value);

function tally(items: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i, (counts.get(i) ?? 0) + 1);
  return [...counts].map(([k, n]) => `${k} ×${n}`).join(', ');
}

/** The extra facts worth knowing about one type's records. */
export function shapeFacts(type: string, records: readonly any[]): string[] {
  if (records.length === 0) return [];
  if (type === 'SleepSession') {
    const staged = records.filter((r) => r.stages?.length > 0);
    const stages = tally(staged.flatMap((r) => r.stages.map((s: any) => nameOf(SleepStageType, s.stage))));
    return [`sessions with stages: ${staged.length} of ${records.length}`, ...(stages ? [`stages: ${stages}`] : [])];
  }
  if (type === 'HeartRate') {
    const perDay = new Map<string, number>();
    for (const r of records) {
      for (const s of r.samples ?? []) {
        const day = String(s.time).slice(0, 10);
        perDay.set(day, (perDay.get(day) ?? 0) + 1);
      }
    }
    return [`samples per day: ${[...perDay].sort().map(([d, n]) => `${d.slice(5)}: ${n}`).join(', ')}`];
  }
  if (type === 'ExerciseSession') {
    return [
      `types: ${tally(records.map((r) => nameOf(ExerciseType, r.exerciseType)))}`,
      `route: ${tally(records.map((r) => r.exerciseRoute?.type ?? 'none'))}`,
      `with segments: ${records.filter((r) => r.segments?.length > 0).length}, with laps: ${records.filter((r) => r.laps?.length > 0).length}`,
    ];
  }
  return [];
}

async function readWeek(type: ProbeType, start: Date, end: Date): Promise<{ records: any[]; more: boolean }> {
  const records: any[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 10; page++) {
    const res = await readRecords(type, {
      timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
      pageSize: 1000,
      pageToken,
    });
    records.push(...res.records);
    pageToken = res.pageToken;
    if (!pageToken) break;
  }
  return { records, more: !!pageToken };
}

/** Asks for read access to the probe's types, then describes the last 7 days of each. */
export async function runProbe(header: string, now = new Date()): Promise<string> {
  if (!(await initialize())) return `${header}\nHealth Connect isn't available.`;
  const ask = (types: readonly ProbeType[]) =>
    requestPermission(types.map((recordType) => ({ accessType: 'read' as const, recordType }) as Permission));
  const notes: string[] = [];
  try {
    await ask(PROBE_TYPES);
  } catch (e) {
    // Skin temperature is missing from some Health Connect versions, which can sink the whole request.
    notes.push(`Permission request failed (${message(e)}); asked again without SkinTemperature.`);
    await ask(PROBE_TYPES.filter((t) => t !== 'SkinTemperature')).catch((again) => notes.push(`Failed again: ${message(again)}`));
  }
  const granted = new Set((await getGrantedPermissions()).map((p: any) => p.recordType));
  const start = new Date(now.getTime() - PROBE_DAYS * 24 * 60 * 60 * 1000);
  const lines = [header, `Last ${PROBE_DAYS} days, run ${now.toISOString()}`, ...notes];
  for (const type of PROBE_TYPES) {
    if (!granted.has(type)) {
      lines.push(`${type}: not granted`);
      continue;
    }
    try {
      const { records, more } = await readWeek(type, start, now);
      const origins = tally(records.map((r) => r.metadata?.dataOrigin ?? 'unknown'));
      lines.push(`${type}: ${records.length}${more ? '+' : ''} records${origins ? ` (${origins})` : ''}`);
      lines.push(...shapeFacts(type, records).map((f) => `  ${f}`));
    } catch (e) {
      lines.push(`${type}: read failed (${message(e)})`);
    }
  }
  return lines.join('\n');
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
