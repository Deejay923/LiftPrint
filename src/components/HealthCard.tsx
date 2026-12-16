import { Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';

import { ActiveKcalNote } from '@/components/ActiveKcalNote';
import { Button, Card, Row, T } from '@/components/ui';
import { CONNECT_BODY, CONNECT_TITLE, NEEDS_UPDATE } from '@/health/copy';
import type { HealthDay, HealthStatus } from '@/health/healthConnect';
import { formatDateLabel, toLocalDate } from '@/lib/dates';
import { formatNumber, fromKg, type WeightUnit } from '@/lib/units';
import { space } from '@/theme';

/** "184.6 lb · Today" from a Health Connect weigh-in. */
export function formatHealthWeight(kg: number, time: string, unit: WeightUnit): string {
  return `${formatNumber(fromKg(kg, unit), 1)} ${unit} · ${formatDateLabel(toLocalDate(new Date(time)))}`;
}

/** Today's steps, active calories and latest weight from Health Connect (read-only). */
export function HealthCard({
  status,
  day,
  unit,
  updatedAt,
  onConnect,
}: {
  status: HealthStatus | null;
  day: HealthDay | null;
  unit: WeightUnit;
  updatedAt: Date | null;
  onConnect: () => void;
}) {
  if (!status || status.kind === 'unavailable') return null;

  if (status.kind === 'needs_update') {
    return (
      <Card>
        <T variant="title">Health Connect</T>
        <T muted>{NEEDS_UPDATE}</T>
      </Card>
    );
  }

  if (status.granted.length === 0) {
    return (
      <Card>
        <T variant="title">{CONNECT_TITLE}</T>
        <T muted>{CONNECT_BODY}</T>
        <Button title="Connect Health Connect" variant="secondary" onPress={onConnect} />
      </Card>
    );
  }

  const has = (t: 'Steps' | 'ActiveCaloriesBurned' | 'Weight') => status.granted.includes(t);

  const openHealth = () => router.navigate('/(tabs)/health' as Href);

  return (
    // A tap anywhere opens Health. Screen readers get the header button instead, so the numbers
    // inside stay readable on their own.
    <Pressable accessible={false} onPress={openHealth}>
      <Card>
        <Pressable accessibilityRole="button" accessibilityLabel="Activity. Open the Health tab" testID="today-health" onPress={openHealth}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="title">Activity ›</T>
            {updatedAt ? (
              <T variant="caption" muted>
                Health Connect ·{' '}
                {updatedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
              </T>
            ) : null}
          </Row>
        </Pressable>

        <Row gap={space.lg}>
          {has('Steps') ? <Stat testID="health-steps" value={day?.steps} label="steps" /> : null}
          {has('ActiveCaloriesBurned') ? (
            <Stat testID="health-active-kcal" value={day?.activeKcal} label="active kcal*" muted />
          ) : null}
        </Row>

        {has('Weight') ? (
          <T testID="health-weight" muted>
            Weight:{' '}
            {day?.weight ? formatHealthWeight(day.weight.kg, day.weight.time, unit) : 'no weigh-ins in the last 90 days'}
          </T>
        ) : null}

        {has('ActiveCaloriesBurned') ? <ActiveKcalNote /> : null}
      </Card>
    </Pressable>
  );
}

function Stat({ value, label, muted, testID }: { value: number | null | undefined; label: string; muted?: boolean; testID?: string }) {
  return (
    <View testID={testID}>
      <T variant="heading" muted={muted}>
        {value == null ? '–' : value.toLocaleString()}
      </T>
      <T variant="caption" muted>
        {label}
      </T>
    </View>
  );
}
