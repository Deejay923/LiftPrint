import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  FoodEmptySection,
  MusclesSection,
  NutritionSection,
  TrainingSection,
  WeightSection,
  type Span,
} from '@/components/ProgressSections';
import { Screen, Segmented, T } from '@/components/ui';
import { listWeighIns } from '@/db/bodyweight';
import { goalsForRange, type Goals } from '@/db/goals';
import { dataBounds, finishedWorkoutDates, nutritionDays, trainingSets } from '@/db/progress';
import { rangeStart, type Point, type TimeRange } from '@/lib/chart';
import { addDays, startOfWeek, toLocalDate } from '@/lib/dates';
import {
  bucketMode,
  muscleTable,
  weeklyNutrition,
  weeklyVolume,
  weightSeries,
  workoutsPerBucket,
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
  range: TimeRange;
  weight: { dots: Point[]; avg: Point[]; hasAny: boolean; headline: string };
  food: { span: Span; buckets: NutritionBucket[]; goals: Record<string, Goals> };
  training: { span: Span; workouts: BucketValue[]; volume: BucketValue[]; hasWorkouts: boolean; muscles: MuscleRow[] };
}

/**
 * The dates a section covers. A fixed range ends today; "All" starts at that section's own first
 * day (its first meal, workout or weigh-in), so one kind of old data doesn't stretch the others.
 */
function spanFor(range: TimeRange, today: string, first: string | null): Span {
  const start = rangeStart(range, today) ?? first ?? today;
  const from = start > today ? today : start;
  return { from, to: today, mode: bucketMode(from, today) };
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
    const bounds = await dataBounds(db);
    const weightSpan = spanFor(range, today, bounds.firstWeighIn);
    const foodSpan = spanFor(range, today, bounds.firstFood);
    const trainingSpan = spanFor(range, today, bounds.firstWorkout);
    const current = { kcal: kcalGoal, protein: proteinGoal, carbs: carbsGoal, fat: fatGoal };
    const [weighIns, recent, days, goals, sets, workoutDates] = await Promise.all([
      listWeighIns(db, weightSpan.from, today),
      listWeighIns(db, addDays(today, -20), today),
      nutritionDays(db, foodSpan.from, today),
      goalsForRange(db, foodSpan.from, today, current),
      trainingSets(db, trainingSpan.from, today),
      finishedWorkoutDates(db, trainingSpan.from, today),
    ]);
    if (id !== latest.current) return; // a newer load (another range) is already running
    const { from: tf, mode: tm } = trainingSpan;
    setData({
      range,
      weight: {
        // Only the weigh-ins the chart draws, so the average line never starts above its own dots.
        ...weightSeries(weighIns, unit),
        hasAny: bounds.lastWeighIn != null,
        headline: trendHeadline(weightTrend(recent, today), unit, bounds.lastWeighIn, today),
      },
      food: { span: foodSpan, buckets: weeklyNutrition(days, goals, foodSpan.mode, weekStart, foodSpan.from, today), goals },
      training: {
        span: trainingSpan,
        workouts: workoutsPerBucket(workoutDates, tm, weekStart, tf, today),
        volume: weeklyVolume(sets, tm, weekStart, tf, today),
        hasWorkouts: workoutDates.length > 0,
        muscles: muscleTable(sets, startOfWeek(today, weekStart), tf, today, weekStart),
      },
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

  // Any food at all, even if it's only today so far: the section explains why there's no bar yet.
  const loggedFood = data?.food.buckets.some((b) => b.days.length > 0) ?? false;
  return (
    <Screen>
      <T variant="heading">Progress</T>
      <Segmented options={RANGES} value={range} onChange={setRange} testIDPrefix="range" />
      {data ? (
        <>
          <WeightSection {...data.weight} unit={unit} goalKg={settings.goalWeightKg} />
          {loggedFood ? (
            <>
              {/* Keyed by range so a tapped bar doesn't carry over to a different week. */}
              <NutritionSection key={`kcal-${data.range}`} field="kcal" {...data.food} />
              <NutritionSection key={`protein-${data.range}`} field="protein" {...data.food} />
            </>
          ) : (
            <FoodEmptySection />
          )}
          <TrainingSection {...data.training} unit={unit} />
          <MusclesSection rows={data.training.muscles} />
        </>
      ) : null}
    </Screen>
  );
}
