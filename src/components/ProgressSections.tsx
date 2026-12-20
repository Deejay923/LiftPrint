import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { BarChart, type Bar } from '@/components/BarChart';
import { LineChart } from '@/components/LineChart';
import { PhotoImage } from '@/components/PhotoImage';
import { BottomSheet } from '@/components/Sheet';
import { Button, Card, EmptyState, Row, Segmented, T } from '@/components/ui';
import type { Goals } from '@/db/goals';
import { MUSCLE_LABEL } from '@/data/exercises';
import { TODAY_WAITS, type HealthField } from '@/db/health';
import type { ProgressPhoto } from '@/db/progressPhotos';
import { ACTIVE_KCAL_SHORT } from '@/health/copy';
import { fitsAxis, type Point } from '@/lib/chart';
import { addDays, daysBetween, formatDateLabel, parseLocalDate } from '@/lib/dates';
import { formatSleep } from '@/lib/health';
import { formatKcal } from '@/lib/nutrition';
import { PHOTO_PRIVACY_NOTE, poseLabel } from '@/lib/progressPhotos';
import { bucketEnd, bucketLabel, dayStatus, MIN_LOGGED_SHARE, type BucketMode, type BucketValue, type MuscleRow, type NutritionBucket } from '@/lib/progressStats';
import { distanceUnitFor, formatNumber, fromKg, metresTo, type WeightUnit } from '@/lib/units';
import { useSettings } from '@/state/SettingsContext';
import { SCALE_NOTE } from '@/lib/weight';
import { space, useTheme } from '@/theme';

const round1 = (n: number) => String(Math.round(n * 10) / 10);

/** The dates a section covers and how its bars are grouped. */
export interface Span {
  from: string;
  to: string;
  mode: BucketMode;
}

/* ───────── Weight ───────── */

export function WeightSection({
  dots,
  avg,
  hasAny,
  headline,
  unit,
  goalKg,
  waist = [],
  waistUnit = 'cm',
}: {
  dots: Point[];
  avg: Point[];
  /** Any weigh-in at all, in any range. */
  hasAny: boolean;
  headline: string;
  unit: WeightUnit;
  goalKg: number | null;
  /** Waist entries in the range, in `waistUnit`. */
  waist?: Point[];
  waistUnit?: string;
}) {
  const { c } = useTheme();
  const [why, setWhy] = useState(false);
  if (!hasAny) {
    return (
      <Card testID="progress-weight">
        <SectionLabel>WEIGHT</SectionLabel>
        <EmptyState
          title="Log your first weigh-in on Today"
          message="Your weight trend shows up here."
          action={<Button title="Go to Today" onPress={() => router.navigate('/(tabs)')} testID="weight-go-today" />}
        />
      </Card>
    );
  }
  const goal = goalKg != null ? Math.round(fromKg(goalKg, unit) * 10) / 10 : null;
  const ys = [...dots, ...avg].map((p) => p.y);
  const goalOnChart = goal != null && fitsAxis(ys, goal);
  return (
    <Card testID="progress-weight">
      <SectionLabel>WEIGHT</SectionLabel>
      <T variant="title" testID="progress-weight-headline">
        {headline}
      </T>
      <T variant="small" muted>
        Last 7 days vs the 2 weeks before
      </T>
      {goal != null && !goalOnChart ? (
        <T variant="small" muted testID="progress-weight-goal">
          Goal {goal} {unit}
        </T>
      ) : null}
      <LineChart
        points={dots}
        line={avg}
        refLine={goal != null ? { y: goal, label: `Goal ${goal} ${unit}` } : undefined}
        formatY={round1}
        formatX={shortDate}
        accessibilityLabel={`Weight chart, dots are weigh-ins and the line is the 7-day average${dots.length ? `. Latest average ${formatWeightPoint(avg[avg.length - 1]?.y, unit)}` : ''}`}
      />
      {waist.length > 0 ? (
        <View style={{ gap: space.xs }} testID="progress-waist">
          <T variant="small" muted weight="600">
            {`Waist · latest ${round1(waist[waist.length - 1].y)} ${waistUnit}`}
          </T>
          <LineChart
            points={waist}
            height={120}
            formatY={round1}
            formatX={shortDate}
            accessibilityLabel={`Waist chart in ${waistUnit}. Latest ${round1(waist[waist.length - 1].y)} ${waistUnit}`}
          />
        </View>
      ) : null}
      <Pressable accessibilityRole="button" onPress={() => setWhy((v) => !v)} testID="progress-weight-why">
        <T variant="small" color={c.accentInk} weight="600">
          {why ? 'Hide' : 'Why weekly?'}
        </T>
      </Pressable>
      {why ? (
        <T variant="small" muted>
          {SCALE_NOTE}
        </T>
      ) : null}
    </Card>
  );
}

function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function formatWeightPoint(y: number | undefined, unit: WeightUnit): string {
  return y == null ? '' : `${round1(y)} ${unit}`;
}

/* ───────── Health (steps, sleep, heart rate, body fat, VO2 max, active calories) ───────── */

/** One Health card's data, worked out by the Progress screen. */
export interface HealthCardData {
  field: HealthField;
  span: Span;
  /** Average per bucket over the days with data (null = a gap). */
  buckets: BucketValue[];
  /** Daily readings in the range, for the body fat dots. */
  daily: Point[];
  /** Average over the range and how many days it covers. */
  average: number | null;
  count: number;
  /** Only today has data so far (it isn't averaged until it's over). */
  todayOnly: boolean;
}

interface HealthCardConfig {
  title: string;
  testID: string;
  kind: 'bars' | 'line' | 'dots';
  /** Unit after a number ('' for sleep, which formats its own). */
  unit: string;
  fmt: (v: number) => string;
  /** The value drawn on the chart (sleep is stored in minutes, drawn in hours). */
  chartValue?: (v: number) => number;
  /** Words after an average: "per day" for steps, "per night" for sleep, none for readings. */
  per: string;
}

const formatCount = (v: number) => Math.round(v).toLocaleString();

const HEALTH_CARDS: Record<HealthField, HealthCardConfig> = {
  steps: { title: 'STEPS', testID: 'progress-steps', kind: 'bars', unit: 'steps', fmt: formatCount, per: 'per day' },
  sleep_min: { title: 'SLEEP', testID: 'progress-sleep', kind: 'bars', unit: '', fmt: formatSleep, chartValue: (v) => v / 60, per: 'per night' },
  resting_hr: { title: 'RESTING HEART RATE', testID: 'progress-resting-hr', kind: 'line', unit: 'bpm', fmt: (v) => String(Math.round(v)), per: '' },
  body_fat_pct: { title: 'BODY FAT', testID: 'progress-body-fat', kind: 'dots', unit: '%', fmt: round1, per: '' },
  distance_m: { title: 'DISTANCE', testID: 'progress-distance', kind: 'bars', unit: '', fmt: formatCount, per: 'per day' },
  lean_mass_kg: { title: 'LEAN MASS', testID: 'progress-lean-mass', kind: 'dots', unit: '', fmt: round1, per: '' },
  vo2max: { title: 'VO2 MAX', testID: 'progress-vo2max', kind: 'line', unit: 'ml/min/kg', fmt: round1, per: '' },
  active_kcal: { title: 'ACTIVE CALORIES', testID: 'progress-active-kcal', kind: 'bars', unit: 'kcal', fmt: formatCount, per: 'per day' },
};

/** The card's config in the user's units: distance in km or mi, lean mass in kg or lb. */
function healthCardConfig(field: HealthField, unit: WeightUnit): HealthCardConfig {
  const base = HEALTH_CARDS[field];
  if (field === 'distance_m') {
    const du = distanceUnitFor(unit);
    return { ...base, unit: du, fmt: (v) => formatNumber(metresTo(v, du), 1), chartValue: (v) => metresTo(v, du) };
  }
  if (field === 'lean_mass_kg') {
    return { ...base, unit, fmt: (v) => round1(fromKg(v, unit)), chartValue: (v) => fromKg(v, unit) };
  }
  return base;
}

/** Shown instead of the cards when no Health data has ever been stored. */
export function HealthEmptySection() {
  return (
    <Card testID="progress-health-empty">
      <SectionLabel>HEALTH</SectionLabel>
      <EmptyState
        title="Steps, sleep and more can show here"
        message="Connect Health Connect on Profile to chart what your watch and phone record. A chart appears once its data arrives."
        action={<Button title="Go to Profile" onPress={() => router.push('/profile')} testID="health-go-profile" />}
      />
    </Card>
  );
}

export function HealthSection({ card }: { card: HealthCardData }) {
  const [picked, setPicked] = useState<number | null>(null);
  const { settings } = useSettings();
  const cfg = healthCardConfig(card.field, settings.unit);
  const { mode } = card.span;
  const { buckets } = card;
  const waits = TODAY_WAITS.includes(card.field);
  const grouping = mode === 'week' ? 'per week' : 'monthly averages';
  /** "8,200 steps per day", "7 h 24 min per night", "58 bpm". */
  const withUnit = (v: number) => `${cfg.fmt(v)}${cfg.unit ? ` ${cfg.unit}` : ''}${cfg.per ? ` ${cfg.per}` : ''}`;
  const latest = buckets.reduce((acc, b, i) => (b.value != null ? i : acc), buckets.length - 1);
  const idx = Math.min(picked ?? latest, buckets.length - 1);
  const sel = buckets[idx];
  const hasBuckets = buckets.some((b) => b.value != null);
  const toChart = cfg.chartValue ?? ((v: number) => v);
  const headline = card.average == null ? '—' : withUnit(card.average);
  const summary = sel ? `${bucketTitle(sel.key, mode)} · ${sel.value == null ? 'no data' : `avg ${withUnit(sel.value)}`}` : '';
  const points: Point[] = buckets.flatMap((b) => (b.value == null ? [] : [{ x: parseLocalDate(b.key).getTime(), y: toChart(b.value) }]));
  const caption =
    cfg.kind === 'bars'
      ? `Average ${cfg.per} with data, ${grouping}.${waits ? " Today counts once it's over." : ''}`
      : cfg.kind === 'line'
        ? `Average of the readings, ${grouping}.`
        : `Dots are readings; the line is the ${mode === 'week' ? 'weekly' : 'monthly'} average.`;
  return (
    <Card testID={cfg.testID}>
      <SectionLabel>{cfg.title}</SectionLabel>
      <T variant="title" testID={`${cfg.testID}-headline`}>
        {headline}
      </T>
      <T variant="small" muted>
        {caption}
      </T>
      {!hasBuckets ? (
        <T muted testID={`${cfg.testID}-waiting`}>
          {waits && card.todayOnly
            ? 'Your averages start once a full day is recorded. Today counts once it\'s over.'
            : 'No data in this range yet.'}
        </T>
      ) : cfg.kind === 'bars' ? (
        <BarChart
          bars={buckets.map((b) => ({ key: b.key, value: b.value == null ? null : toChart(b.value), label: bucketLabel(b.key, mode) }))}
          formatY={card.field === 'sleep_min' ? round1 : (v) => cfg.fmt(v)}
          selected={idx}
          onSelect={setPicked}
          accessibilityLabel={`${cfg.title.toLowerCase()} chart${card.field === 'sleep_min' ? ' in hours' : ''}. Tap a bar for that ${mode}.`}
          testID={`${cfg.testID}-chart`}
        />
      ) : (
        <LineChart
          points={cfg.kind === 'dots' ? card.daily.map((p) => ({ ...p, y: toChart(p.y) })) : points}
          line={cfg.kind === 'dots' ? points : undefined}
          formatY={round1}
          formatX={shortDate}
          accessibilityLabel={`${cfg.title.toLowerCase()} chart. Latest ${points.length ? round1(points[points.length - 1].y) : ''}${cfg.unit ? ` ${cfg.unit}` : ''}`}
        />
      )}
      {cfg.kind === 'bars' && hasBuckets ? (
        <T variant="small" testID={`${cfg.testID}-summary`}>
          {summary}
        </T>
      ) : null}
      {card.field === 'sleep_min' ? (
        <T variant="caption" muted>
          Each night counts on the day you wake up. Shown as your sleep app records it.
        </T>
      ) : null}
      {card.field === 'active_kcal' ? (
        <T variant="caption" muted testID="progress-active-kcal-note">
          For interest only. {ACTIVE_KCAL_SHORT} Watches usually overestimate calories burned, so compare days with each other, not with your food.
        </T>
      ) : null}
    </Card>
  );
}

/* ───────── Calories and protein ───────── */

type NutritionField = 'kcal' | 'protein';

const FIELD: Record<NutritionField, { title: string; testID: string; unit: string }> = {
  kcal: { title: 'CALORIES', testID: 'progress-kcal', unit: 'kcal' },
  protein: { title: 'PROTEIN', testID: 'progress-protein', unit: 'g' },
};

const fieldValue = (o: { kcal: number; protein: number }, field: NutritionField) => (field === 'kcal' ? o.kcal : o.protein);
const formatField = (n: number, field: NutritionField) => (field === 'kcal' ? formatKcal(n) : String(Math.round(n)));
const bucketTitle = (key: string, mode: BucketMode) => `${mode === 'week' ? 'Week of ' : ''}${bucketLabel(key, mode)}`;

/** One card in place of both nutrition charts when no food was logged in the range. */
export function FoodEmptySection() {
  return (
    <Card testID="progress-food-empty">
      <SectionLabel>CALORIES AND PROTEIN</SectionLabel>
      <EmptyState
        title="No food logged in this range"
        message="Log what you eat in the Food tab and the daily averages show up here."
        action={<Button title="Go to Food" onPress={() => router.navigate('/(tabs)/food')} />}
      />
    </Card>
  );
}

export function NutritionSection({
  field,
  span,
  buckets,
  goals,
}: {
  field: NutritionField;
  span: Span;
  /** At least one of them has a logged day (the screen shows FoodEmptySection otherwise). */
  buckets: NutritionBucket[];
  goals: Record<string, Goals>;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [days, setDays] = useState(false);
  const { title, testID, unit } = FIELD[field];
  const { mode } = span;
  const avgOf = (b: NutritionBucket) => (field === 'kcal' ? b.avgKcal : b.avgProtein);
  const goalOf = (b: NutritionBucket) => (field === 'kcal' ? b.goalKcal : b.goalProtein);
  const fmt = (n: number) => formatField(n, field);
  const bars: Bar[] = buckets.map((b) => ({ key: b.key, value: avgOf(b), label: bucketLabel(b.key, mode) }));
  // Until a bar is tapped, show the latest bucket that has food in it.
  const lastLogged = buckets.reduce((acc, b, i) => (b.loggedDays > 0 ? i : acc), buckets.length - 1);
  const sel = buckets[Math.min(picked ?? lastLogged, buckets.length - 1)];
  const avg = avgOf(sel);
  const goal = goalOf(sel);
  const summary =
    avg == null
      ? `${bucketTitle(sel.key, mode)} · ${sel.days.length > 0 ? 'no finished days logged yet' : 'nothing logged'}`
      : `${bucketTitle(sel.key, mode)} · avg ${fmt(avg)}${goal != null ? ` of ${fmt(goal)}` : ''} ${unit} · ${sel.loggedDays} logged ${sel.loggedDays === 1 ? 'day' : 'days'}`;
  return (
    <Card testID={testID}>
      <SectionLabel>{title}</SectionLabel>
      <T variant="small" muted>
        {`Average per logged day, ${mode === 'week' ? 'per week' : 'monthly averages'}. The tick is your goal.`}
      </T>
      {buckets.some((b) => b.loggedDays > 0) ? (
        <BarChart
          bars={bars}
          refValues={buckets.map(goalOf)}
          formatY={fmt}
          selected={buckets.indexOf(sel)}
          onSelect={setPicked}
          accessibilityLabel={`${title} chart. Tap a bar for that ${mode}.`}
          testID={`${testID}-chart`}
        />
      ) : (
        // Food was logged, but only today or near-empty days: say why, instead of a blank chart.
        <T muted testID={`${testID}-waiting`}>
          Your averages start with your first full day of logging. Today counts once it&apos;s over.
        </T>
      )}
      <T variant="caption" muted>
        {`Not averaged: today, until it's over, and days under ${Math.round(MIN_LOGGED_SHARE * 100)}% of their goal.`}
      </T>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="small" style={{ flex: 1 }} testID={`${testID}-summary`}>
          {summary}
        </T>
        <Button title="Days" variant="secondary" onPress={() => setDays(true)} testID={`${testID}-days`} />
      </Row>
      <DaysSheet visible={days} onClose={() => setDays(false)} bucket={sel} span={span} goals={goals} field={field} />
    </Card>
  );
}

/** Each day of the selected bucket (inside the range) against that day's own goal. */
function DaysSheet({
  visible,
  onClose,
  bucket,
  span,
  goals,
  field,
}: {
  visible: boolean;
  onClose: () => void;
  bucket: NutritionBucket;
  span: Span;
  goals: Record<string, Goals>;
  field: NutritionField;
}) {
  const { mode, from, to } = span;
  const { unit } = FIELD[field];
  const start = bucket.key < from ? from : bucket.key;
  const endRaw = bucketEnd(bucket.key, mode);
  const end = endRaw > to ? to : endRaw;
  const dates = Array.from({ length: Math.max(0, daysBetween(start, end) + 1) }, (_, i) => addDays(start, i));
  const byDate = new Map(bucket.days.map((d) => [d.date, d]));
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel="Close days list" testID="progress-days-sheet" style={{ maxHeight: '70%' }}>
      <T variant="small" muted weight="600" style={{ padding: space.lg }}>
        {bucketTitle(bucket.key, mode)}
      </T>
      <ScrollView>
        {dates.map((d) => {
          const day = byDate.get(d);
          const goal = goals[d];
          const value = day ? fieldValue(day, field) : null;
          const goalValue = goal ? fieldValue(goal, field) : null;
          const status = day ? dayStatus(day, goal, to) : null;
          const note = status === 'today' ? ' · so far' : status === 'partial' ? ' · partly logged' : '';
          return (
            <View
              key={d}
              style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.sm }}
            >
              <T>{formatDateLabel(d, to)}</T>
              <T muted={value == null}>
                {value == null
                  ? 'Not logged'
                  : `${formatField(value, field)}${goalValue != null ? ` / ${formatField(goalValue, field)}` : ''} ${unit}${note}`}
              </T>
            </View>
          );
        })}
      </ScrollView>
      <Button title="Close" variant="ghost" onPress={onClose} />
    </BottomSheet>
  );
}

/* ───────── Training ───────── */

export function TrainingSection({
  span,
  workouts,
  volume,
  unit,
  hasWorkouts,
}: {
  span: Span;
  workouts: BucketValue[];
  volume: BucketValue[];
  unit: WeightUnit;
  hasWorkouts: boolean;
}) {
  const { mode } = span;
  const [tab, setTab] = useState<'workouts' | 'volume'>('workouts');
  if (!hasWorkouts) {
    return (
      <Card testID="progress-training">
        <SectionLabel>TRAINING</SectionLabel>
        <EmptyState title="Finish a workout to see training trends" />
      </Card>
    );
  }
  const per = mode === 'week' ? 'week' : 'month';
  const source = tab === 'workouts' ? workouts : volume;
  const bars: Bar[] = source.map((b) => ({
    key: b.key,
    // No workouts that week is a gap, not a zero-height bar.
    value: b.value ? (tab === 'workouts' ? b.value : fromKg(b.value, unit)) : null,
    label: bucketLabel(b.key, mode),
  }));
  const fmt = (v: number) => (tab === 'workouts' ? String(Math.round(v)) : v >= 1000 ? `${round1(v / 1000)}k` : String(Math.round(v)));
  return (
    <Card testID="progress-training">
      <SectionLabel>TRAINING</SectionLabel>
      <Segmented
        options={[
          { label: 'Workouts', value: 'workouts' as const },
          { label: 'Volume', value: 'volume' as const },
        ]}
        value={tab}
        onChange={setTab}
        testIDPrefix="training"
      />
      <T variant="small" muted>
        {tab === 'workouts' ? `Finished workouts per ${per}.` : `Total weight lifted per ${per} (${unit}). Warm-ups not counted.`}
      </T>
      <BarChart bars={bars} formatY={fmt} accessibilityLabel={`${tab === 'workouts' ? 'Workouts' : 'Volume'} per ${per} chart`} testID="progress-training-chart" />
    </Card>
  );
}

/* ───────── Sets per muscle ───────── */

export function MusclesSection({ rows }: { rows: MuscleRow[] }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Card testID="progress-muscles">
      <SectionLabel>SETS PER MUSCLE</SectionLabel>
      {rows.length === 0 ? (
        <EmptyState title="No sets in this range yet" message="Hard sets per muscle show up after you finish a workout." />
      ) : (
        <BarChart
          orientation="horizontal"
          bars={rows.map((r) => ({
            key: r.muscle,
            label: MUSCLE_LABEL[r.muscle as keyof typeof MUSCLE_LABEL] ?? r.muscle,
            value: r.thisWeek,
            secondary: r.avgPerWeek,
          }))}
          formatY={round1}
          legend={{ primary: 'This week', secondary: 'Avg / week' }}
          accessibilityLabel="Hard sets per muscle, this week and weekly average"
          testID="progress-muscles-chart"
        />
      )}
      <Pressable accessibilityRole="button" onPress={() => setOpen((v) => !v)} testID="progress-muscles-how">
        <T variant="small" color={c.accentInk} weight="600">
          {open ? 'Hide' : 'How this is counted'}
        </T>
      </Pressable>
      {open ? (
        <View style={{ gap: space.xs }}>
          <T variant="small" muted>
            Hard sets are completed sets that aren&apos;t warm-ups. Drop and rest-pause sets count as one each. Cardio isn&apos;t
            counted. Secondary muscles count as half a set.
          </T>
          <T variant="small" muted>
            Roughly 10–20 hard sets per muscle per week is the range most people grow in. Fewer still works, especially when
            you&apos;re new. More isn&apos;t always better if recovery suffers.
          </T>
        </View>
      ) : null}
    </Card>
  );
}

/* ───────── Photos ───────── */

/** The newest progress photo, "Add photo" and "All photos". Photos stay on the phone (see the note). */
export function PhotosSection({
  count,
  newest,
  onAdd,
  busy,
}: {
  count: number;
  newest: ProgressPhoto | null;
  onAdd: () => void;
  busy?: boolean;
}) {
  return (
    <Card testID="progress-photos">
      <SectionLabel>PHOTOS</SectionLabel>
      {newest ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Newest photo from ${formatDateLabel(newest.date)}. Open it`}
          testID="progress-photo-newest"
          onPress={() => router.push({ pathname: '/photos/[id]', params: { id: newest.id } })}
          style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}
        >
          <PhotoImage file={newest.file} compact style={{ width: 72, height: 96 }} />
          <View style={{ flex: 1 }}>
            <T weight="600">{formatDateLabel(newest.date)}</T>
            <T variant="small" muted>
              {[poseLabel(newest.pose), `${count} ${count === 1 ? 'photo' : 'photos'}`].filter(Boolean).join(' · ')}
            </T>
          </View>
        </Pressable>
      ) : (
        <T muted>No photos yet. Add one now and a later one will show how far you&apos;ve come.</T>
      )}
      <Row>
        <Button title="Add photo" variant="secondary" loading={busy} onPress={onAdd} testID="progress-photo-add" />
        {count > 0 ? <Button title="All photos" variant="ghost" onPress={() => router.push('/photos' as Href)} testID="progress-photos-all" /> : null}
      </Row>
      <T variant="caption" muted>
        {PHOTO_PRIVACY_NOTE}
      </T>
    </Card>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <T variant="small" muted weight="600">
      {children}
    </T>
  );
}
