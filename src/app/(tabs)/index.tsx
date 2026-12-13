import { useState } from 'react';
import { RefreshControl } from 'react-native';

import { HealthCard } from '@/components/HealthCard';
import { ResumeBanner } from '@/components/ResumeBanner';
import { Card, Screen, T } from '@/components/ui';
import { useHealth } from '@/health/useHealth';
import { useSettings } from '@/state/SettingsContext';
import { useTheme } from '@/theme';

export default function Today() {
  const { settings } = useSettings();
  const { c } = useTheme();
  const health = useHealth();
  const [refreshing, setRefreshing] = useState(false);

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
      <Card>
        <T variant="title">Daily goal: {settings.kcalGoal} kcal</T>
        <T muted>
          Protein {settings.proteinGoal} g · Carbs {settings.carbsGoal} g · Fat {settings.fatGoal} g
        </T>
        <T variant="caption" muted>
          Calorie ring, today&apos;s workout and daily tips arrive in stage 7.
        </T>
      </Card>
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
