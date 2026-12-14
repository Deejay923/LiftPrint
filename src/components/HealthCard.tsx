import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, Row, T } from '@/components/ui';
import { ACTIVE_KCAL_SHORT, ACTIVE_KCAL_WHY } from '@/health/copy';
import type { HealthDay, HealthStatus } from '@/health/healthConnect';
import { formatDateLabel, toLocalDate } from '@/lib/dates';
import { formatNumber, fromKg, type WeightUnit } from '@/lib/units';
import { space, useTheme } from '@/theme';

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
  const { c } = useTheme();
  const [showWhy, setShowWhy] = useState(false);

  if (!status || status.kind === 'unavailable') return null;

  if (status.kind === 'needs_update') {
    return (
      <Card>
        <T variant="title">Health Connect</T>
        <T muted>Health Connect needs an update from the Play Store before steps and weight can show here.</T>
      </Card>
    );
  }

  if (status.granted.length === 0) {
    return (
      <Card>
        <T variant="title">See your steps and weight here</T>
        <T muted>Connect Health Connect to read steps, active calories, weigh-ins, sleep and more from your watch, scale or other apps. Read-only; nothing is written back.</T>
        <Button title="Connect Health Connect" variant="secondary" onPress={onConnect} />
      </Card>
    );
  }

  const has = (t: 'Steps' | 'ActiveCaloriesBurned' | 'Weight') => status.granted.includes(t);

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title">Activity</T>
        {updatedAt ? (
          <T variant="caption" muted>
            Health Connect ·{' '}
            {updatedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
          </T>
        ) : null}
      </Row>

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

      {has('ActiveCaloriesBurned') ? (
        <View style={{ gap: space.xs }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showWhy ? 'Hide why active calories are not counted' : 'Why active calories are not counted'}
            accessibilityState={{ expanded: showWhy }}
            onPress={() => setShowWhy((v) => !v)}
            hitSlop={8}
          >
            <Row gap={space.xs}>
              <T variant="caption" muted>
                * {ACTIVE_KCAL_SHORT}
              </T>
              <T variant="caption" color={c.accentInk} weight="600">
                {showWhy ? 'Hide' : 'Why?'}
              </T>
              <Ionicons name={showWhy ? 'chevron-up' : 'chevron-down'} size={14} color={c.accentInk} />
            </Row>
          </Pressable>
          {showWhy
            ? ACTIVE_KCAL_WHY.map((line) => (
                <T key={line} variant="caption" muted>
                  {line}
                </T>
              ))
            : null}
        </View>
      ) : null}
    </Card>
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
