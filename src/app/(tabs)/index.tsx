import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl } from 'react-native';

import { HealthCard } from '@/components/HealthCard';
import { ResumeBanner } from '@/components/ResumeBanner';
import { Button, Card, Screen, T } from '@/components/ui';
import { dayTotals } from '@/db/diary';
import { useHealth } from '@/health/useHealth';
import { toLocalDate } from '@/lib/dates';
import { formatGrams, formatKcal, type Nutrients } from '@/lib/nutrition';
import { useSettings } from '@/state/SettingsContext';
import { useTheme } from '@/theme';

export default function Today() {
  const db = useSQLiteContext();
  const { settings, update } = useSettings();
  const { c } = useTheme();
  const health = useHealth();
  const [refreshing, setRefreshing] = useState(false);
  const [eaten, setEaten] = useState<Nutrients | null>(null);

  useFocusEffect(
    useCallback(() => {
      void dayTotals(db, toLocalDate()).then(setEaten);
    }, [db]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await health.refresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} />}>
      <T variant="small" muted>
        {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      </T>
      <T variant="heading">Today</T>
      <ResumeBanner />
      {settings.gainPaceNotice ? (
        <Card style={{ borderColor: c.accent }}>
          <T testID="gain-pace-notice">
            Your gain target is now a lean {settings.unit === 'kg' ? '0.1 kg' : '0.25 lb'}/wk, so early weight gain is
            mostly muscle, not fat. Change it in Profile → Goals.
          </T>
          <Button title="Got it" variant="ghost" onPress={() => update({ gainPaceNotice: false })} />
        </Card>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Today's food. Open the Food tab" testID="today-food" onPress={() => router.navigate('/(tabs)/food')}>
        <Card>
          <T variant="title">
            Eaten {formatKcal(eaten?.kcal ?? 0)} of {formatKcal(settings.kcalGoal)} kcal
          </T>
          <T muted>
            Protein {formatGrams(eaten?.protein ?? 0)} / {settings.proteinGoal} g
          </T>
          <T variant="caption" muted>
            The calorie ring, today&apos;s workout and daily tips arrive in stage 7.
          </T>
        </Card>
      </Pressable>
      <HealthCard
        status={health.status}
        day={health.day}
        unit={settings.unit}
        updatedAt={health.updatedAt}
        onConnect={health.connect}
      />
    </Screen>
  );
}
