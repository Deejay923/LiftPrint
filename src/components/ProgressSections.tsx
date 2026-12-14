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
import { bucketLabel, type BucketMode, type BucketValue, type MuscleRow, type NutritionBucket } from '@/lib/progressStats';
import { fromKg, type WeightUnit } from '@/lib/units';
import { SCALE_NOTE } from '@/lib/weight';
import { radius, space, useTheme } from '@/theme';

const round1 = (n: number) => String(Math.round(n * 10) / 10);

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
        formatX={(x) => parseLocalDateLabel(x)}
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

function parseLocalDateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function formatWeightPoint(y: number | undefined, unit: WeightUnit): string {
  return y == null ? '' : `${round1(y)} ${unit}`;
}

/* ───────── Calories and protein ───────── */

export function NutritionSection({
  title,
  testID,
  field,
  unitLabel,
  data,
  mode,
  from,
  to,
  goals,
  loggedAnything,
}: {
  title: string;
  testID: string;
  field: 'kcal' | 'protein';
  unitLabel: string;
  data: NutritionBucket[];
  mode: BucketMode;
  from: string;
  to: string;
  goals: Record<string, Goals>;
  loggedAnything: boolean;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [days, setDays] = useState(false);
  if (!loggedAnything) {
    return (
      <Card testID={testID}>
        <SectionLabel>{title}</SectionLabel>
        <EmptyState
          title="No food logged in this range"
          message="Log what you eat in the Food tab and the daily averages show up here."
          action={<Button title="Go to Food" onPress={() => router.navigate('/(tabs)/food')} />}
        />
      </Card>
    );
  }
  const avgOf = (b: NutritionBucket) => (field === 'kcal' ? b.avgKcal : b.avgProtein);
  const goalOf = (b: NutritionBucket) => (field === 'kcal' ? b.goalKcal : b.goalProtein);
  const fmt = (n: number) => (field === 'kcal' ? formatKcal(n) : String(Math.round(n)));
  const bars: Bar[] = data.map((b) => ({ key: b.key, value: avgOf(b), label: bucketLabel(b.key, mode) }));
  // Until a bar is tapped, show the latest bucket that has food in it.
  const lastLogged = data.reduce((acc, b, i) => (b.loggedDays > 0 ? i : acc), data.length - 1);
  const index = Math.min(picked ?? lastLogged, data.length - 1);
  const sel = data[index];
  const prefix = mode === 'week' ? 'Week of ' : '';
  const avg = avgOf(sel);
  const goal = goalOf(sel);
  const summary =
    avg == null
      ? `${prefix}${bucketLabel(sel.key, mode)} · nothing logged`
      : `${prefix}${bucketLabel(sel.key, mode)} · avg ${fmt(avg)}${goal != null ? ` of ${fmt(goal)}` : ''} ${unitLabel} · ${sel.loggedDays} logged ${sel.loggedDays === 1 ? 'day' : 'days'}`;
  return (
    <Card testID={testID}>
      <SectionLabel>{title}</SectionLabel>
      <T variant="small" muted>
        {mode === 'week' ? 'Average per logged day, per week. The tick is your goal.' : 'Average per logged day, monthly averages. The tick is your goal.'}
      </T>
      <BarChart
        bars={bars}
        refValues={data.map(goalOf)}
        formatY={fmt}
        selected={index}
        onSelect={setPicked}
        accessibilityLabel={`${title} chart. Tap a bar for that ${mode}.`}
        testID={`${testID}-chart`}
      />
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="small" style={{ flex: 1 }} testID={`${testID}-summary`}>
          {summary}
        </T>
        <Button title="Days" variant="secondary" onPress={() => setDays(true)} testID={`${testID}-days`} />
      </Row>
      <DaysSheet
        visible={days}
        onClose={() => setDays(false)}
        bucket={sel}
        mode={mode}
        from={from}
        to={to}
        goals={goals}
        field={field}
        unitLabel={unitLabel}
        fmt={fmt}
      />
    </Card>
  );
}

function bucketEnd(key: string, mode: BucketMode): string {
  if (mode === 'week') return addDays(key, 6);
  const [y, m] = key.split('-').map(Number);
  const last = new Date(y, m, 0); // day 0 of next month = last day of this one
  return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
}

function DaysSheet({
  visible,
  onClose,
  bucket,
  mode,
  from,
  to,
  goals,
  field,
  unitLabel,
  fmt,
}: {
  visible: boolean;
  onClose: () => void;
  bucket: NutritionBucket;
  mode: BucketMode;
  from: string;
  to: string;
  goals: Record<string, Goals>;
  field: 'kcal' | 'protein';
  unitLabel: string;
  fmt: (n: number) => string;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const start = bucket.key < from ? from : bucket.key;
  const endRaw = bucketEnd(bucket.key, mode);
  const end = endRaw > to ? to : endRaw;
  const dates: string[] = [];
  for (let i = 0, n = Math.max(0, daysBetween(start, end)); i <= n && dates.length < 400; i++) dates.push(addDays(start, i));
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
            {mode === 'week' ? 'Week of ' : ''}
            {bucketLabel(bucket.key, mode)}
          </T>
          <ScrollView>
            {dates.map((d) => {
              const day = byDate.get(d);
              const goal = goals[d];
              const value = day ? (field === 'kcal' ? day.kcal : day.protein) : null;
              const goalValue = goal ? (field === 'kcal' ? goal.kcal : goal.protein) : null;
              return (
                <View
                  key={d}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.sm }}
                >
                  <T>{formatDateLabel(d, to)}</T>
                  <T muted={value == null}>
                    {value == null ? 'Not logged' : `${fmt(value)}${goalValue != null ? ` / ${fmt(goalValue)}` : ''} ${unitLabel}`}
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
  workouts,
  volume,
  mode,
  unit,
  hasWorkouts,
}: {
  workouts: BucketValue[];
  volume: BucketValue[];
  mode: BucketMode;
  unit: WeightUnit;
  hasWorkouts: boolean;
}) {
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
    value: tab === 'workouts' ? (b.value ? b.value : null) : b.value == null ? null : fromKg(b.value, unit),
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
