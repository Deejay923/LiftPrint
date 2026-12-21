import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';

import {
  FoodEmptySection,
  HealthEmptySection,
  HealthSection,
  MusclesSection,
  NutritionSection,
  PhotosSection,
  TrainingSection,
  WeightSection,
  type HealthCardData,
  type Span,
} from '@/components/ProgressSections';
import { TabTitle } from '@/components/TabTitle';
import { Screen, Segmented } from '@/components/ui';
import { WeeklyScoresSection } from '@/components/WeeklyScoresSection';
import { displayWaist, listWaist, waistUnitFor } from '@/db/bodymeasurements';
import { listWeighIns } from '@/db/bodyweight';
import { HEALTH_FIELDS, healthBounds, healthDays, TODAY_WAITS, type HealthField } from '@/db/health';
import { goalsForRange, type Goals } from '@/db/goals';
import { photoSummary, type ProgressPhoto } from '@/db/progressPhotos';
import { dataBounds, finishedWorkoutDates, nutritionDays, trainingSets } from '@/db/progress';
import { loadWeeklyScore, type WeeklyScoreData } from '@/db/weeklyScore';
import { useAddProgressPhoto } from '@/hooks/useAddProgressPhoto';
import { useScoreSettings } from '@/hooks/useScoreSettings';
import { rangeStart, type Point, type TimeRange } from '@/lib/chart';
import { addDays, parseLocalDate, startOfWeek, toLocalDate } from '@/lib/dates';
import { healthSeries, healthSummary } from '@/lib/health';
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
import { diaryEvents, historyEvents, photoEvents, weightEvents } from '@/state/events';
import { useSettings } from '@/state/SettingsContext';

const RANGES: { label: string; value: TimeRange }[] = [
  { label: '4W', value: '4w' },
  { label: '3M', value: '3m' },
  { label: '1Y', value: '1y' },
  { label: 'All', value: 'all' },
];

interface Loaded {
  range: TimeRange;
  weight: { dots: Point[]; avg: Point[]; hasAny: boolean; headline: string; waist: Point[] };
  health: HealthCardData[];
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

const FOCUS_DELAY_MS = 500;

/** Card order on screen. */
const HEALTH_ORDER: HealthField[] = ['steps', 'distance_m', 'sleep_min', 'resting_hr', 'body_fat_pct', 'lean_mass_kg', 'vo2max', 'active_kcal'];

export default function Progress() {
  const db = useSQLiteContext();
  const { settings } = useSettings();
  const [range, setRange] = useState<TimeRange>('3m');
  const [data, setData] = useState<Loaded | null>(null);
  const [photos, setPhotos] = useState<{ count: number; newest: ProgressPhoto | null }>({ count: 0, newest: null });
  const [score, setScore] = useState<WeeklyScoreData | null>(null);
  const latest = useRef(0);
  const addPhoto = useAddProgressPhoto();
  const { unit, weekStart, kcalGoal, proteinGoal, carbsGoal, fatGoal, healthHidden } = settings;

  const load = useCallback(async () => {
    const id = ++latest.current;
    const today = toLocalDate();
    const bounds = await dataBounds(db);
    const weightSpan = spanFor(range, today, bounds.firstWeighIn);
    const foodSpan = spanFor(range, today, bounds.firstFood);
    const trainingSpan = spanFor(range, today, bounds.firstWorkout);
    const current = { kcal: kcalGoal, protein: proteinGoal, carbs: carbsGoal, fat: fatGoal };
    const healthFirst = await healthBounds(db);
    const healthSpans = Object.fromEntries(
      HEALTH_FIELDS.filter((f) => healthFirst[f] != null).map((f) => [f, spanFor(range, today, healthFirst[f])]),
    ) as Partial<Record<HealthField, Span>>;
    const healthFrom = Object.values(healthSpans).reduce<string | null>((min, sp) => (min == null || sp.from < min ? sp.from : min), null);
    const [weighIns, waists, healthRows, recent, days, goals, sets, workoutDates] = await Promise.all([
      listWeighIns(db, weightSpan.from, today),
      listWaist(db, weightSpan.from, today),
      healthFrom ? healthDays(db, healthFrom, today) : Promise.resolve([]),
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
        waist: waists.map((w) => ({ x: parseLocalDate(w.date).getTime(), y: displayWaist(w, waistUnitFor(unit)) })),
        headline: trendHeadline(weightTrend(recent, today), unit, bounds.lastWeighIn, today),
      },
      health: HEALTH_ORDER.flatMap((field): HealthCardData[] => {
        const span = healthSpans[field];
        if (!span) return [];
        const values = healthRows.map((r) => ({ date: r.date, value: r[field] }));
        const exclude = TODAY_WAITS.includes(field) ? today : undefined;
        const { average, count } = healthSummary(values, span.from, today, exclude);
        return [
          {
            field,
            span,
            buckets: healthSeries(values, span.mode, weekStart, span.from, today, exclude),
            daily: values
              .filter((v) => v.value != null && v.date >= span.from)
              .map((v) => ({ x: parseLocalDate(v.date).getTime(), y: v.value as number })),
            average,
            count,
            todayOnly: exclude !== undefined && count === 0 && values.some((v) => v.value != null && v.date >= today),
          },
        ];
      }),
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

  // Photos don't depend on the range, so they load apart from the charts.
  const loadPhotos = useCallback(async () => setPhotos(await photoSummary(db)), [db]);
  // The weekly scores ignore the range too.
  const scoreSettings = useScoreSettings();
  const loadScore = useCallback(
    async () => setScore(await loadWeeklyScore(db, toLocalDate(), scoreSettings)),
    [db, scoreSettings],
  );
  useFocusEffect(
    useCallback(() => {
      void load();
      void loadPhotos();
      void loadScore();
    }, [load, loadPhotos, loadScore]),
  );
  // Also on mount: the tabs mount at launch (lazy: false), so the charts are ready before the first tap.
  // From a promise callback, like the subscriptions: the hooks lint reads a direct call as a sync setState.
  useEffect(() => {
    void Promise.resolve().then(() => Promise.all([load(), loadPhotos(), loadScore()]));
  }, [load, loadPhotos, loadScore]);
  useEffect(() => photoEvents.subscribe(() => void loadPhotos()), [loadPhotos]);
  // An undo or a health sync can change the data behind the charts and the scores.
  useEffect(() => {
    const reload = () => {
      void load();
      void loadScore();
    };
    const offs = [diaryEvents, historyEvents, weightEvents].map((e) => e.subscribe(reload));
    return () => offs.forEach((off) => off());
  }, [load, loadScore]);

  // A metric screen's "See trend in Progress" arrives with ?focus=<metric>: scroll to its chart.
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const loaded = data !== null;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const tops = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!focus || !loaded) return;
    // Once the charts are in, waits for the cards above to settle, which moves the one we want.
    const timer = setTimeout(() => {
      const y = tops.current[focus];
      if (y !== undefined) scrollRef.current?.scrollTo({ y, animated: true });
      router.setParams({ focus: undefined });
    }, FOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [focus, loaded]);
  const markTop = (metric: string, e: LayoutChangeEvent) => {
    tops.current[metric] = e.nativeEvent.layout.y;
  };

  // Any food at all, even if it's only today so far: the section explains why there's no bar yet.
  const loggedFood = data?.food.buckets.some((b) => b.days.length > 0) ?? false;
  return (
    <Screen scrollRef={scrollRef}>
      <TabTitle title="Progress" />
      {score ? <WeeklyScoresSection data={score} /> : null}
      <Segmented options={RANGES} value={range} onChange={setRange} testIDPrefix="range" />
      {data ? (
        <>
          {healthHidden.includes('weight') ? null : (
            <View onLayout={(e) => markTop('weight', e)}>
              <WeightSection {...data.weight} unit={unit} goalKg={settings.goalWeightKg} waistUnit={waistUnitFor(unit)} />
            </View>
          )}
          <PhotosSection count={photos.count} newest={photos.newest} onAdd={addPhoto.add} busy={addPhoto.busy} />
          {data.health.length > 0 ? (
            // Keyed by range so a tapped bar doesn't carry over to a different week.
            data.health
              .filter((card) => !healthHidden.includes(card.field))
              .map((card) => (
                <View key={`${card.field}-${data.range}`} onLayout={(e) => markTop(card.field, e)}>
                  <HealthSection card={card} />
                </View>
              ))
          ) : (
            <HealthEmptySection />
          )}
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
      {addPhoto.sheets}
    </Screen>
  );
}
