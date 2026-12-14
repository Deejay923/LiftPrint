import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { MusclesSection, NutritionSection, TrainingSection, WeightSection } from '@/components/ProgressSections';
import { Screen, Segmented, T } from '@/components/ui';
import { listWeighIns } from '@/db/bodyweight';
import { goalsForRange, type Goals } from '@/db/goals';
import { finishedWorkoutDates, firstDataDate, hasAnyWeighIn, nutritionDays, trainingSets } from '@/db/progress';
import { rangeStart, type Point, type TimeRange } from '@/lib/chart';
import { addDays, startOfWeek, toLocalDate } from '@/lib/dates';
import {
  bucketMode,
  muscleTable,
  weeklyNutrition,
  weeklyVolume,
  weightSeries,
  workoutsPerBucket,
  type BucketMode,
  type BucketValue,
  type MuscleRow,
  type NutritionBucket,
} from '@/lib/progressStats';
import { trendHeadline, weightTrend } from '@/lib/weight';
import { diaryEvents } from '@/state/diaryEvents';
import { historyEvents } from '@/state/historyEvents';
import { useSettings } from '@/state/SettingsContext';
import { weightEvents } from '@/state/weightEvents';

const RANGES: { label: string; value: TimeRange }[] = [
  { label: '4W', value: '4w' },
  { label: '3M', value: '3m' },
  { label: '1Y', value: '1y' },
  { label: 'All', value: 'all' },
];

interface Loaded {
  from: string;
  to: string;
  mode: BucketMode;
  dots: Point[];
  avg: Point[];
  hasWeighIn: boolean;
  headline: string;
  nutrition: NutritionBucket[];
  goals: Record<string, Goals>;
  workouts: BucketValue[];
  volume: BucketValue[];
  hasWorkouts: boolean;
  muscles: MuscleRow[];
}

export default function Progress() {
  const db = useSQLiteContext();
  const { settings } = useSettings();
  const [range, setRange] = useState<TimeRange>('3m');
  const [data, setData] = useState<Loaded | null>(null);
  const latest = useRef(0);
  const { unit, weekStart, kcalGoal, proteinGoal, carbsGoal, fatGoal } = settings;

  const load = useCallback(async () => {
    const id = ++latest.current;
    const today = toLocalDate();
    const first = rangeStart(range, today) ?? (await firstDataDate(db)) ?? today;
    const from = first > today ? today : first;
    const current = { kcal: kcalGoal, protein: proteinGoal, carbs: carbsGoal, fat: fatGoal };
    // Weigh-ins from 6 days earlier so the 7-day average is complete at the start of the range.
    const [weighIns, recent, any, days, goals, sets, workoutDates] = await Promise.all([
      listWeighIns(db, addDays(from, -6), today),
      listWeighIns(db, addDays(today, -13), today),
      hasAnyWeighIn(db),
      nutritionDays(db, from, today),
      goalsForRange(db, from, today, current),
      trainingSets(db, from, today),
      finishedWorkoutDates(db, from, today),
    ]);
    if (id !== latest.current) return; // a newer load (another range) is already running
    const mode = bucketMode(from, today);
    const series = weightSeries(weighIns, unit);
    const fromMs = new Date(from + 'T00:00:00').getTime();
    const keep = (p: Point) => p.x >= fromMs;
    setData({
      from,
      to: today,
      mode,
      dots: series.dots.filter(keep),
      avg: series.avg.filter(keep),
      hasWeighIn: any,
      headline: trendHeadline(weightTrend(recent, today), unit, weighIns.length ? weighIns[weighIns.length - 1].date : null, today),
      nutrition: weeklyNutrition(days, goals, mode, weekStart, from, today),
      goals,
      workouts: workoutsPerBucket(workoutDates, mode, weekStart, from, today),
      volume: weeklyVolume(sets, mode, weekStart, from, today),
      hasWorkouts: workoutDates.length > 0,
      muscles: muscleTable(sets, startOfWeek(today, weekStart), from, today, weekStart),
    });
  }, [db, range, unit, weekStart, kcalGoal, proteinGoal, carbsGoal, fatGoal]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => diaryEvents.subscribe(() => void load()), [load]);
  useEffect(() => historyEvents.subscribe(() => void load()), [load]);
  useEffect(() => weightEvents.subscribe(() => void load()), [load]);

  const loggedAnything = data?.nutrition.some((b) => b.loggedDays > 0) ?? false;
  return (
    <Screen>
      <T variant="heading">Progress</T>
      <Segmented options={RANGES} value={range} onChange={setRange} testIDPrefix="range" />
      {data ? (
        <>
          <WeightSection
            dots={data.dots}
            avg={data.avg}
            hasAny={data.hasWeighIn}
            headline={data.headline}
            unit={unit}
            goalKg={settings.goalWeightKg}
          />
          <NutritionSection
            title="CALORIES"
            testID="progress-kcal"
            field="kcal"
            unitLabel="kcal"
            data={data.nutrition}
            mode={data.mode}
            from={data.from}
            to={data.to}
            goals={data.goals}
            loggedAnything={loggedAnything}
          />
          <NutritionSection
            title="PROTEIN"
            testID="progress-protein"
            field="protein"
            unitLabel="g"
            data={data.nutrition}
            mode={data.mode}
            from={data.from}
            to={data.to}
            goals={data.goals}
            loggedAnything={loggedAnything}
          />
          <TrainingSection workouts={data.workouts} volume={data.volume} mode={data.mode} unit={unit} hasWorkouts={data.hasWorkouts} />
          <MusclesSection rows={data.muscles} />
        </>
      ) : null}
    </Screen>
  );
}
