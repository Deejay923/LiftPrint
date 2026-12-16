import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { Bar } from '@/components/FoodTotalsCard';
import { CalorieRing } from '@/components/CalorieRing';
import { HealthCard } from '@/components/HealthCard';
import { ResumeBanner } from '@/components/ResumeBanner';
import { TabTitle } from '@/components/TabTitle';
import { TipsCard } from '@/components/TipsCard';
import { TodayWorkoutCard } from '@/components/TodayWorkoutCard';
import { WeeklyScoreCard } from '@/components/WeeklyScoreCard';
import { WeighInCard } from '@/components/WeighInCard';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { getWaist, saveOrClearWaist, waistUnitFor, type Waist } from '@/db/bodymeasurements';
import { getWeighIn, listWeighIns, saveWeighIn, type WeighIn } from '@/db/bodyweight';
import { dayTotals } from '@/db/diary';
import { goalsOn } from '@/db/goals';
import { loadTipInputs } from '@/db/tips';
import { loadSuggestion, workoutsDoneOn, type FinishedToday, type TodaySuggestion } from '@/db/today';
import { loadWeeklyScore, type WeeklyScoreData } from '@/db/weeklyScore';
import { useHealth } from '@/health/useHealth';
import { useHealthSync } from '@/health/useHealthSync';
import { useScoreSettings } from '@/hooks/useScoreSettings';
import { useStartWorkout } from '@/hooks/useStartWorkout';
import { addDays, toLocalDate } from '@/lib/dates';
import { formatGrams, formatKcal, type Nutrients } from '@/lib/nutrition';
import { pickTips, type TipInputs, type TipRule } from '@/lib/tips';
import { weightTrend, type WeightTrend } from '@/lib/weight';
import { resolveWorkoutTarget } from '@/lib/weeklyScore';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { diaryEvents, historyEvents, weightEvents } from '@/state/events';
import { useSettings } from '@/state/SettingsContext';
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
  const [tipInputs, setTipInputs] = useState<TipInputs | null>(null);
  const [score, setScore] = useState<WeeklyScoreData | null>(null);

  const scoreSettings = useScoreSettings();
  const load = useCallback(async () => {
    const today = toLocalDate();
    const { kcalGoal, proteinGoal, carbsGoal, fatGoal, weekStart, weeklyTargets } = scoreSettings;
    const current = { kcal: kcalGoal, protein: proteinGoal, carbs: carbsGoal, fat: fatGoal };
    // The tips and the score need the current program, which the suggestion already loads.
    const sugP = loadSuggestion(db);
    const [totals, g, w, wa, recent, sug, done, tipData, scoreData] = await Promise.all([
      dayTotals(db, today),
      goalsOn(db, today, current),
      getWeighIn(db, today),
      getWaist(db, today),
      listWeighIns(db, addDays(today, -20), today),
      sugP,
      workoutsDoneOn(db, today),
      sugP.then(({ program }) =>
        loadTipInputs(db, new Date(), today, weekStart, current, resolveWorkoutTarget(weeklyTargets.workouts, program.size)),
      ),
      sugP.then(({ program }) => loadWeeklyScore(db, today, scoreSettings, program)),
    ]);
    setEaten(totals);
    setGoals(g);
    setWeighIn(w);
    setWaist(wa);
    setTrend(weightTrend(recent, today));
    setSuggestion(sug);
    setDoneToday(done);
    setTipInputs(tipData);
    setScore(scoreData);
  }, [db, scoreSettings]);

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
    await saveOrClearWaist(db, toLocalDate(), waistInput, waistUnitFor(settings.unit));
    await load();
  };

  const tips = useMemo(
    () => (tipInputs ? pickTips(tipInputs, { dismissed: settings.tipsDismissed, off: settings.tipsOff }) : []),
    [tipInputs, settings.tipsDismissed, settings.tipsOff],
  );
  const dismissTip = (id: string) => {
    const today = toLocalDate();
    const ids = settings.tipsDismissed.date === today ? settings.tipsDismissed.ids : [];
    void update({ tipsDismissed: { date: today, ids: [...ids, id] } });
  };
  const turnTipsOff = (rule: TipRule) => void update({ tipsOff: [...settings.tipsOff.filter((r) => r !== rule), rule] });

  const carbsFat = settings.nutritionMode === 'full';
  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} />}>
      <T variant="small" muted>
        {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      </T>
      <TabTitle title="Today" />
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
      <TipsCard tips={tips} onDismiss={dismissTip} onTurnOff={turnTipsOff} />
      <WeighInCard
        today={weighIn}
        waist={waist}
        trend={trend}
        direction={score?.direction ?? null}
        unit={settings.unit}
        onSave={(kg, input, w) => logWeight(kg, input, w)}
      />
      {score ? <WeeklyScoreCard data={score} /> : null}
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
