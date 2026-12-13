import { Card, Screen, T } from '@/components/ui';
import { useSettings } from '@/state/SettingsContext';

export default function Today() {
  const { settings } = useSettings();
  return (
    <Screen>
      <T variant="small" muted>
        {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      </T>
      <T variant="heading">Today</T>
      <Card>
        <T variant="title">Daily goal: {settings.kcalGoal} kcal</T>
        <T muted>
          Protein {settings.proteinGoal} g · Carbs {settings.carbsGoal} g · Fat {settings.fatGoal} g
        </T>
        <T variant="caption" muted>
          Calorie ring, today&apos;s workout and daily tips arrive in stage 7.
        </T>
      </Card>
    </Screen>
  );
}
