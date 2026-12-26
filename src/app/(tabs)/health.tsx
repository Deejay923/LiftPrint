import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, RefreshControl, View } from 'react-native';

import { DateSwitcher } from '@/components/DateSwitcher';
import { DaySwipe } from '@/components/DaySwipe';
import { EditCardsSheet } from '@/components/EditCardsSheet';
import { MetricReadout } from '@/components/MetricReadout';
import { WatchWorkoutsCard } from '@/components/WatchWorkoutsCard';
import { TabTitle } from '@/components/TabTitle';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { firstHealthDate, type HealthHubData } from '@/db/healthHub';
import { CONNECT_BODY, CONNECT_TITLE, HEALTH_FRESHNESS, NEEDS_UPDATE, PLAY_STORE_URL } from '@/health/copy';
import { SUPPORTED_TYPES } from '@/health/source';
import { useHealthOnFocus } from '@/health/HealthContext';
import { useHealthHub } from '@/hooks/useHealthHub';
import { formatDateLabel, toLocalDate } from '@/lib/dates';
import {
  availableMetrics,
  METRIC_TITLE,
  metricOnDay,
  sleepLabel,
  type HealthMetric,
  type LiveDay,
} from '@/lib/healthCards';
import type { WeightUnit } from '@/lib/units';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

export default function Health() {
  const { c } = useTheme();
  const { settings, update } = useSettings();
  const health = useHealthOnFocus();
  const [date, setDate] = useState(toLocalDate());
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(false);
  const { data, stale, live, reload } = useHealthHub(date, health.day, health.updatedAt);
  const today = toLocalDate();

  // Coming back to the app later starts on today again; switching tabs keeps the chosen day.
  useEffect(() => {
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      else if (state === 'active' && away) {
        away = false;
        setDate(toLocalDate());
      }
    });
    return () => sub.remove();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await health.syncNow();
      await reload();
    } finally {
      setRefreshing(false);
    }
  };

  // Which cards show doesn't depend on the day, so they stay put while the next day loads.
  const known = data ?? stale;
  const available = known
    ? availableMetrics(health.granted, known.bounds, known.firstWeighIn != null)
    : [];
  const shown = available.filter((m) => !settings.healthHidden.includes(m));
  const first = known ? firstHealthDate(known) : null;

  return (
    <Screen
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} />
      }
    >
      <TabTitle title="Health" />
      {!health.status ? null : health.status.kind === 'unavailable' ? (
        <Card testID="health-unavailable">
          <T muted>Health Connect isn&apos;t available on this phone, so there is nothing to show here.</T>
        </Card>
      ) : health.status.kind === 'needs_update' ? (
        <Card>
          <T muted>{NEEDS_UPDATE}</T>
          <Button title="Update in Play Store" variant="secondary" onPress={() => Linking.openURL(PLAY_STORE_URL)} />
        </Card>
      ) : !health.connected ? (
        <Card testID="health-connect">
          <T variant="title">{CONNECT_TITLE}</T>
          <T muted>{CONNECT_BODY}</T>
          <Button title="Connect Health Connect" variant="secondary" onPress={health.connect} />
        </Card>
      ) : (
        <>
          {!settings.healthMoreAsked && SUPPORTED_TYPES.some((t) => !health.granted.includes(t)) ? (
            <Card testID="health-more">
              <T weight="600">More data available</T>
              <T muted>
                Distance, workouts from your watch, heart rate, blood oxygen and body composition can show here too. Allow them in Health Connect.
              </T>
              <Row>
                <Button
                  title="Allow"
                  variant="secondary"
                  style={{ flex: 1 }}
                  onPress={() => {
                    void update({ healthMoreAsked: true });
                    health.connect();
                  }}
                  testID="health-more-allow"
                />
                <Button title="Not now" variant="ghost" style={{ flex: 1 }} onPress={() => void update({ healthMoreAsked: true })} />
              </Row>
            </Card>
          ) : null}
          <DateSwitcher date={date} onChange={setDate} max={today} />
          <DaySwipe date={date} onChange={setDate} max={today} style={{ gap: space.md }}>
            {known && first != null && date < first ? (
              <Card testID="health-before-data">
                <T muted>No health data before {formatDateLabel(first)}.</T>
              </Card>
            ) : known && shown.length === 0 ? (
              <Card testID="health-nothing">
                <T muted>
                  {available.length === 0
                    ? 'Nothing to show yet. A card appears once your watch, phone or scale has sent data to Health Connect. Pull down to check again.'
                    : 'All cards are hidden. Use Edit cards to bring one back.'}
                </T>
              </Card>
            ) : (
              shown.map((m) => <MetricCard key={m} metric={m} date={date} data={data} live={live} unit={settings.unit} />)
            )}
            {health.granted.includes('ExerciseSession') ? (
              <WatchWorkoutsCard date={date} heartRate={health.granted.includes('HeartRate')} updatedAt={health.updatedAt} />
            ) : null}
            <View style={{ gap: space.sm }}>
              <T variant="caption" muted>
                {HEALTH_FRESHNESS}
              </T>
              {available.length > 0 ? <Button title="Edit cards" variant="ghost" onPress={() => setEditing(true)} testID="edit-cards" /> : null}
            </View>
          </DaySwipe>
          <EditCardsSheet
            visible={editing}
            metrics={available}
            hidden={settings.healthHidden}
            onChange={(healthHidden) => void update({ healthHidden })}
            onClose={() => setEditing(false)}
          />
        </>
      )}
    </Screen>
  );
}

function MetricCard({
  metric,
  date,
  data,
  live,
  unit,
}: {
  metric: HealthMetric;
  date: string;
  /** null while the day is loading. */
  data: HealthHubData | null;
  live: LiveDay | null;
  unit: WeightUnit;
}) {
  const day = data ? metricOnDay(metric, data, live) : null;
  const open = () => router.push({ pathname: '/health/[metric]', params: { metric, date } });
  return (
    // Touch anywhere; screen readers use the title button, so the values stay readable on their own.
    <Pressable accessible={false} onPress={open} testID={`health-card-${metric}`}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${METRIC_TITLE[metric]}. Details`} testID={`health-open-${metric}`} onPress={open} hitSlop={12}>
            <T variant="small" muted weight="600">
              {METRIC_TITLE[metric].toUpperCase()} ›
            </T>
          </Pressable>
          {metric === 'sleep_min' ? (
            <T variant="caption" muted>
              {sleepLabel(date)}
            </T>
          ) : null}
        </Row>
        <MetricReadout
          metric={metric}
          day={day}
          unit={unit}
          size="heading"
          valueTestID={`health-value-${metric}`}
          ageTestID={`health-age-${metric}`}
        />
      </Card>
    </Pressable>
  );
}
