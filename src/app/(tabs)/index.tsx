import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { Bar } from '@/components/FoodTotalsCard';
import { CalorieRing } from '@/components/CalorieRing';
import { HealthCard } from '@/components/HealthCard';
import { ResumeBanner } from '@/components/ResumeBanner';
import { TodayWorkoutCard } from '@/components/TodayWorkoutCard';
import { WeighInCard } from '@/components/WeighInCard';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { getWaist, saveWaist, waistUnitFor, type Waist } from '@/db/bodymeasurements';
import { getWeighIn, listWeighIns, saveWeighIn, type WeighIn } from '@/db/bodyweight';
import { dayTotals } from '@/db/diary';
import { goalsOn } from '@/db/goals';
import { loadSuggestion, workoutsDoneOn, type FinishedToday, type TodaySuggestion } from '@/db/today';
import { useHealth } from '@/health/useHealth';
import { useHealthSync } from '@/health/useHealthSync';
import { useStartWorkout } from '@/hooks/useStartWorkout';
import { addDays, toLocalDate } from '@/lib/dates';
import { formatGrams, formatKcal, type Nutrients } from '@/lib/nutrition';
import { weightTrend, type WeightTrend } from '@/lib/weight';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { diaryEvents } from '@/state/diaryEvents';
import { historyEvents } from '@/state/historyEvents';
import { useSettings } from '@/state/SettingsContext';
import { weightEvents } from '@/state/weightEvents';
import { space, useTheme } from '@/theme';

export default function Today() {
  const db = useSQLiteContext();
  const { settings, update } = useSettings();
  const { c } = useTheme();
  const aw = useActiveWorkout();
  const health = useHealth();
  const { starting, startEmpty, startRoutine } = useStartWorkout();
  const [refreshing, setRefreshing] = useState(false);
  const [eaten, setEaten] = useState<Nutrients | null>(null);
  const [goals, setGoals] = useState({
    kcal: settings.kcalGoal,
    protein: settings.proteinGoal,
    carbs: settings.carbsGoal,
    fat: settings.fatGoal,
  });
  const [weighIn, setWeighIn] = useState<WeighIn | null>(null);
  const [waist, setWaist] = useState<Waist | null>(null);
  const [trend, setTrend] = useState<WeightTrend>({ kind: 'not-enough' });
  const [suggestion, setSuggestion] = useState<TodaySuggestion | null>(null);
  const [doneToday, setDoneToday] = useState<FinishedToday[]>([]);

  const load = useCallback(async () => {
    const today = toLocalDate();
    const current = { kcal: settings.kcalGoal, protein: settings.proteinGoal, carbs: settings.carbsGoal, fat: settings.fatGoal };
    const [totals, g, w, wa, recent, sug, done] = await Promise.all([
      dayTotals(db, today),
      goalsOn(db, today, current),
      getWeighIn(db, today),
      getWaist(db, today),
      listWeighIns(db, addDays(today, -20), today),
      loadSuggestion(db),
      workoutsDoneOn(db, today),
    ]);
    setEaten(totals);
    setGoals(g);
    setWeighIn(w);
    setWaist(wa);
    setTrend(weightTrend(recent, today));
    setSuggestion(sug);
    setDoneToday(done);
  }, [db, settings.kcalGoal, settings.proteinGoal, settings.carbsGoal, settings.fatGoal]);

  // Reloads on focus, which includes coming back from a workout screen.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  // An undo can change the diary or history behind this screen.
  useEffect(() => diaryEvents.subscribe(() => void load()), [load]);
  useEffect(() => historyEvents.subscribe(() => void load()), [load]);
  useEffect(() => weightEvents.subscribe(() => void load()), [load]);
  // Tells Today and Progress (both listen) that new health days arrived.
  useHealthSync(health.granted, health.updatedAt, () => weightEvents.emit(), health.history);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await health.refresh();
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  const logWeight = async (kg: number, input: number, waistInput: number | null) => {
    await saveWeighIn(db, toLocalDate(), kg, input, settings.unit);
    if (waistInput != null) await saveWaist(db, toLocalDate(), waistInput, waistUnitFor(settings.unit));
    await load();
  };

  const carbsFat = settings.nutritionMode === 'full';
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
          <Row gap={space.lg}>
            <CalorieRing eaten={eaten?.kcal ?? 0} goal={goals.kcal} />
            <View style={{ flex: 1, gap: space.sm }}>
              <T variant="title" testID="today-eaten">
                Eaten {formatKcal(eaten?.kcal ?? 0)} of {formatKcal(goals.kcal)} kcal
              </T>
              <View style={{ gap: 2 }} testID="today-protein">
                <T variant="small" muted>
                  Protein {formatGrams(eaten?.protein ?? 0)} / {goals.protein} g
                </T>
                <Bar value={eaten?.protein ?? 0} goal={goals.protein} color={c.protein} />
              </View>
              {carbsFat ? (
                <>
                  <View style={{ gap: 2 }}>
                    <T variant="small" muted>
                      Carbs {formatGrams(eaten?.carbs ?? 0)} / {goals.carbs} g
                    </T>
                    <Bar value={eaten?.carbs ?? 0} goal={goals.carbs} color={c.carbs} />
                  </View>
                  <View style={{ gap: 2 }}>
                    <T variant="small" muted>
                      Fat {formatGrams(eaten?.fat ?? 0)} / {goals.fat} g
                    </T>
                    <Bar value={eaten?.fat ?? 0} goal={goals.fat} color={c.fat} />
                  </View>
                </>
              ) : null}
            </View>
          </Row>
        </Card>
      </Pressable>
      {!aw.full && suggestion ? (
        <TodayWorkoutCard
          suggestion={suggestion}
          doneToday={doneToday}
          starting={starting}
          onStartRoutine={(id) => void startRoutine(id)}
          onStartEmpty={() => void startEmpty()}
        />
      ) : null}
      <WeighInCard
        today={weighIn}
        waist={waist}
        trend={trend}
        unit={settings.unit}
        onSave={(kg, input, w) => logWeight(kg, input, w)}
      />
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
