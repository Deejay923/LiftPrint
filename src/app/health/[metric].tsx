import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BarChart } from '@/components/BarChart';
import { DateSwitcher } from '@/components/DateSwitcher';
import { DaySwipe } from '@/components/DaySwipe';
import { MetricExtras } from '@/components/MetricExtras';
import { MetricReadout } from '@/components/MetricReadout';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Screen, T } from '@/components/ui';
import { METRIC_NOTES } from '@/health/copy';
import { useHealthOnFocus } from '@/health/HealthContext';
import { useHealthHub } from '@/hooks/useHealthHub';
import { parseLocalDate, toLocalDate } from '@/lib/dates';
import {
  HEALTH_METRICS,
  isReading,
  METRIC_TITLE,
  metricOnDay,
  sleepLabel,
  weekValues,
  type HealthMetric,
} from '@/lib/healthCards';
import { distanceUnitFor, formatNumber, fromKg, metresTo } from '@/lib/units';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

const shortDay = (date: string) => parseLocalDate(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** One metric on one day, with the week leading up to it. */
export default function MetricScreen() {
  const params = useLocalSearchParams<{ metric: string; date?: string }>();
  const metric = HEALTH_METRICS.find((m) => m === params.metric);
  return metric ? <Metric metric={metric} initialDate={params.date} /> : null;
}

function Metric({ metric, initialDate }: { metric: HealthMetric; initialDate?: string }) {
  const { c } = useTheme();
  const { settings } = useSettings();
  const health = useHealthOnFocus();
  const today = toLocalDate();
  const [date, setDate] = useState(initialDate && initialDate <= today ? initialDate : today);
  const { data, live } = useHealthHub(date, health.day, health.updatedAt);
  const day = data ? metricOnDay(metric, data, live) : null;
  const week = data ? weekValues(metric, data, live) : [];
  const toChart = (v: number) =>
    metric === 'sleep_min'
      ? v / 60
      : metric === 'weight' || metric === 'lean_mass_kg'
        ? fromKg(v, settings.unit)
        : metric === 'distance_m'
          ? metresTo(v, distanceUnitFor(settings.unit))
          : v;
  const title = METRIC_TITLE[metric];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title={title} />
      <Screen edges={['bottom']}>
        <DateSwitcher date={date} onChange={setDate} max={today} />
        <DaySwipe date={date} onChange={setDate} max={today} style={{ gap: space.md }}>
          <Card>
            {metric === 'sleep_min' ? (
              <T variant="small" muted>
                {sleepLabel(date)}
              </T>
            ) : null}
            <MetricReadout metric={metric} day={day} unit={settings.unit} size="number" valueTestID="metric-value" />
          </Card>
          {data ? (
            <Card testID="metric-week">
              <T variant="small" muted weight="600">
                {isReading(metric) ? 'READINGS THAT WEEK' : 'THE WEEK'}
                {metric === 'sleep_min' ? ' (HOURS)' : ''}
              </T>
              <BarChart
                bars={week.map((v) => ({ key: v.date, value: v.value == null ? null : toChart(v.value), label: shortDay(v.date) }))}
                formatY={(v) => (metric === 'steps' || metric === 'active_kcal' ? Math.round(v).toLocaleString() : formatNumber(v, 1))}
                selected={week.length - 1}
                onSelect={(i) => setDate(week[i].date)}
                accessibilityLabel={`${title}, the 7 days ending ${shortDay(date)}. Tap a bar for that day.`}
                testID="metric-chart"
              />
            </Card>
          ) : null}
          <MetricExtras metric={metric} date={date} unit={settings.unit} heartRate={health.granted.includes('HeartRate')} />
        </DaySwipe>
        {metric === 'active_kcal' ? null : (
          <Card>
            {METRIC_NOTES[metric].map((line) => (
              <T key={line} variant="small" muted>
                {line}
              </T>
            ))}
          </Card>
        )}
        <Button
          title="See trend in Progress"
          variant="secondary"
          testID="metric-trend"
          onPress={() => router.dismissTo({ pathname: '/(tabs)/progress', params: { focus: metric } })}
        />
      </Screen>
    </SafeAreaView>
  );
}
