import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarChart, type Bar } from '@/components/BarChart';
import { LineChart } from '@/components/LineChart';
import { Button, Card, EmptyState, Row, Segmented, T } from '@/components/ui';
import type { Goals } from '@/db/goals';
import { MUSCLE_LABEL } from '@/data/exercises';
import { fitsAxis, type Point } from '@/lib/chart';
import { addDays, daysBetween, formatDateLabel } from '@/lib/dates';
import { formatKcal } from '@/lib/nutrition';
import { bucketEnd, bucketLabel, dayStatus, MIN_LOGGED_SHARE, type BucketMode, type BucketValue, type MuscleRow, type NutritionBucket } from '@/lib/progressStats';
import { fromKg, type WeightUnit } from '@/lib/units';
import { SCALE_NOTE } from '@/lib/weight';
import { radius, space, useTheme } from '@/theme';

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
}: {
  dots: Point[];
  avg: Point[];
  /** Any weigh-in at all, in any range. */
  hasAny: boolean;
  headline: string;
  unit: WeightUnit;
  goalKg: number | null;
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
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { mode, from, to } = span;
  const { unit } = FIELD[field];
  const start = bucket.key < from ? from : bucket.key;
  const endRaw = bucketEnd(bucket.key, mode);
  const end = endRaw > to ? to : endRaw;
  const dates = Array.from({ length: Math.max(0, daysBetween(start, end) + 1) }, (_, i) => addDays(start, i));
  const byDate = new Map(bucket.days.map((d) => [d.date, d]));
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}
        onPress={onClose}
        accessibilityLabel="Close days list"
      >
        <Pressable
          onPress={() => {}}
          style={{
            backgroundColor: c.surface,
            borderColor: c.border,
            borderWidth: 1,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            maxHeight: '70%',
            paddingBottom: insets.bottom + space.md,
          }}
          testID="progress-days-sheet"
        >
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
        </Pressable>
      </Pressable>
    </Modal>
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

function SectionLabel({ children }: { children: string }) {
  return (
    <T variant="small" muted weight="600">
      {children}
    </T>
  );
}
