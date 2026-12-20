import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';

import { HeartChart } from '@/components/HeartChart';
import { SleepStagesBar } from '@/components/SleepStagesBar';
import { Card, Row, T } from '@/components/ui';
import { readOxygen, readSleepSessions } from '@/health/healthConnect';
import { useHeartBuckets } from '@/hooks/useHeartBuckets';
import { addDays, parseLocalDate } from '@/lib/dates';
import { formatNumber, fromKg, type WeightUnit } from '@/lib/units';
import { readingsDuring, sleepNight } from '@/lib/sleepStages';
import type { HealthMetric } from '@/lib/healthCards';

/** The heart rate through one day (5-minute buckets) with its lowest, average and highest. */
function DayHeart({ date }: { date: string }) {
  const start = parseLocalDate(date).getTime();
  const [now] = useState(() => Date.now());
  const end = Math.min(parseLocalDate(addDays(date, 1)).getTime(), now);
  const buckets = useHeartBuckets(start, end, 5, true);
  const stats = useMemo(() => {
    if (!buckets || buckets.length === 0) return null;
    return {
      low: Math.round(Math.min(...buckets.map((b) => b.min))),
      avg: Math.round(buckets.reduce((s, b) => s + b.avg, 0) / buckets.length),
      peak: Math.round(Math.max(...buckets.map((b) => b.max))),
    };
  }, [buckets]);
  return (
    <Card testID="metric-heart">
      <T variant="small" muted weight="600">
        HEART RATE THAT DAY
      </T>
      {buckets == null ? (
        <T muted>Loading…</T>
      ) : !stats ? (
        <T muted>No heart rate was recorded this day.</T>
      ) : (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T>Low {stats.low}</T>
            <T>Average {stats.avg}</T>
            <T>Peak {stats.peak}</T>
          </Row>
          <HeartChart buckets={buckets} from={start} to={end} label={`Heart rate over the day, low ${stats.low}, average ${stats.avg}, peak ${stats.peak} beats per minute`} />
        </>
      )}
    </Card>
  );
}

/** The night ending on `date`: stages and blood oxygen during it. */
function Night({ date }: { date: string }) {
  const [state, setState] = useState<{ date: string; night: ReturnType<typeof sleepNight>; spo2: { value: number; time: string }[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const day = parseLocalDate(date);
      const sessions = (await readSleepSessions(new Date(day.getTime() - 86_400_000), new Date(parseLocalDate(addDays(date, 1)).getTime()))) ?? [];
      const night = sleepNight(sessions, date);
      const o2 = night ? ((await readOxygen(new Date(night.start), new Date(night.end))) ?? []) : [];
      if (!cancelled) setState({ date, night, spo2: night ? readingsDuring(night, o2) : [] });
    })();
    return () => {
      cancelled = true;
    };
  }, [date]);
  const mine = state?.date === date ? state : null;
  return (
    <Card testID="metric-night">
      <T variant="small" muted weight="600">
        THE NIGHT
      </T>
      {!mine ? (
        <T muted>Loading…</T>
      ) : !mine.night ? (
        <T muted>No sleep was recorded for this night.</T>
      ) : (
        <>
          <SleepStagesBar night={mine.night} />
          {mine.spo2.length > 0 ? (
            <T testID="metric-spo2">
              Blood oxygen: {Math.round(Math.min(...mine.spo2.map((r) => r.value)))}–{Math.round(Math.max(...mine.spo2.map((r) => r.value)))}% (average{' '}
              {Math.round(mine.spo2.reduce((s, r) => s + r.value, 0) / mine.spo2.length)}%, {mine.spo2.length} {mine.spo2.length === 1 ? 'reading' : 'readings'})
            </T>
          ) : null}
        </>
      )}
    </Card>
  );
}

/** Body fat, water and bone mass: the latest reading on or before the day. */
function BodyComposition({ date, unit }: { date: string; unit: WeightUnit }) {
  const db = useSQLiteContext();
  const [rows, setRows] = useState<{ label: string; text: string; date: string }[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const out: { label: string; text: string; date: string }[] = [];
      for (const [field, label, fmt] of [
        ['body_fat_pct', 'Body fat', (v: number) => `${formatNumber(v, 1)}%`],
        ['body_water_kg', 'Body water', (v: number) => `${formatNumber(fromKg(v, unit), 1)} ${unit}`],
        ['bone_mass_kg', 'Bone mass', (v: number) => `${formatNumber(fromKg(v, unit), 1)} ${unit}`],
      ] as const) {
        const r = await db.getFirstAsync<{ date: string; value: number }>(
          `SELECT date, ${field} AS value FROM health_days WHERE date <= ? AND ${field} IS NOT NULL ORDER BY date DESC LIMIT 1`,
          date,
        );
        if (r) out.push({ label, text: fmt(r.value), date: r.date });
      }
      if (!cancelled) setRows(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [db, date, unit]);
  if (!rows || rows.length === 0) return null;
  return (
    <Card testID="metric-composition">
      <T variant="small" muted weight="600">
        BODY COMPOSITION
      </T>
      {rows.map((r) => (
        <Row key={r.label} style={{ justifyContent: 'space-between' }}>
          <T>{r.label}</T>
          <T weight="600">
            {r.text}
            {r.date < date ? ` · ${r.date}` : ''}
          </T>
        </Row>
      ))}
    </Card>
  );
}

/** Extra cards under a metric's number and week chart. */
export function MetricExtras({ metric, date, unit, heartRate }: { metric: HealthMetric; date: string; unit: WeightUnit; heartRate: boolean }) {
  if (metric === 'resting_hr' && heartRate) return <DayHeart date={date} />;
  if (metric === 'sleep_min') return <Night date={date} />;
  if (metric === 'lean_mass_kg') return <BodyComposition date={date} unit={unit} />;
  return null;
}
