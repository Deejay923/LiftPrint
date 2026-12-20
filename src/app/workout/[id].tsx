/**
 * A finished workout (`?summary=1` right after Finish). Shows the totals, the PRs it set, every
 * exercise with its sets, and notes. After Finish it also carries the "update routine?" and
 * "Save as routine" choices as cards, instead of dialogs chained on top of each other.
 * If the id is the workout still in progress, it opens that instead.
 */
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { HeartChart } from '@/components/HeartChart';
import { PrLine } from '@/components/PrLine';
import { ActionSheet } from '@/components/Sheet';
import { Button, Card, EmptyState, Row, T } from '@/components/ui';
import { getExercise } from '@/db/exercises';
import { workoutPrs, type ExercisePrs } from '@/db/history';
import {
  describeDiff,
  diffHasChanges,
  getRoutine,
  routineDiff,
  routineFromWorkout,
  updateRoutineFromShape,
  type RoutineDiff,
} from '@/db/routines';
import { useHealthOnFocus } from '@/health/HealthContext';
import { useHeartBuckets } from '@/hooks/useHeartBuckets';
import { exerciseWindows, hrStats } from '@/lib/hrWindows';
import { restoreRows, snapshotWorkout } from '@/db/undo';
import { ActiveWorkoutExistsError, deleteWorkout, loadWorkout, type WorkoutFull } from '@/db/workouts';
import { formatClockTime, formatDateLabel, formatDuration } from '@/lib/dates';
import { describeHit, type PrHit } from '@/lib/prs';
import { formatLoggedSet, setLabels } from '@/lib/setFormat';
import { exerciseUnit, formatWeight } from '@/lib/units';
import { workoutTotals } from '@/lib/workoutStats';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { finishResult } from '@/state/finishResult';
import { historyEvents, routineEvents } from '@/state/events';
import { useSettings } from '@/state/SettingsContext';
import { useUndo } from '@/state/UndoContext';
import { radius, space, useTheme } from '@/theme';

type RoutineCard =
  | { kind: 'update'; routineId: string; routineName: string; diff: RoutineDiff }
  | { kind: 'updated'; routineName: string }
  | { kind: 'save' }
  | { kind: 'saved'; name: string }
  | null;

export default function PastWorkout() {
  const db = useSQLiteContext();
  const { showUndo } = useUndo();
  const { c } = useTheme();
  const { settings } = useSettings();
  const aw = useActiveWorkout();
  const health = useHealthOnFocus();
  const { id, summary } = useLocalSearchParams<{ id: string; summary?: string }>();
  const isSummary = summary === '1';

  const [full, setFull] = useState<WorkoutFull | null | undefined>(undefined);
  const [prs, setPrs] = useState<ExercisePrs[]>([]);
  const [routineName, setRoutineName] = useState<string | null>(null);
  const [card, setCard] = useState<RoutineCard>(null);
  /** The summary card is worked out once; answering it must not bring it back. */
  const cardDecided = useRef(false);
  const [menu, setMenu] = useState(false);

  const load = useCallback(async () => {
    const f = await loadWorkout(db, id);
    if (f?.workout.status === 'active') {
      router.replace('/workout/active');
      return;
    }
    setFull(f);
    if (!f) return;
    setPrs(await workoutPrs(db, f));
    const routine = f.workout.routine_id ? await getRoutine(db, f.workout.routine_id) : null;
    setRoutineName(routine?.routine.name ?? null);
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  /** Set while this screen deletes its workout, so the reload it triggers doesn't flash "not found". */
  const deleting = useRef(false);
  useEffect(() => historyEvents.subscribe(() => void (deleting.current || load())), [load]);

  // After Finish: work out which card to show, once.
  useEffect(() => {
    if (!isSummary || !full || cardDecided.current) return;
    cardDecided.current = true;
    void (async () => {
      const routineId = full.workout.routine_id;
      if (!routineId) return setCard({ kind: 'save' });
      const shape = finishResult.peek(full.workout.id);
      const routine = await getRoutine(db, routineId);
      if (!routine || !shape) return;
      const names = new Map(full.exercises.map((e) => [e.exercise.id, e.exercise.name]));
      for (const e of routine.exercises) names.set(e.exercise.id, e.exercise.name);
      // Exercises added but never ticked are gone from the workout after Finish; look them up.
      for (const e of shape) {
        if (!names.has(e.exercise_id)) {
          const row = await getExercise(db, e.exercise_id);
          if (row) names.set(row.id, row.name);
        }
      }
      const diff = routineDiff(routine, shape, names);
      if (diffHasChanges(diff)) setCard({ kind: 'update', routineId, routineName: routine.routine.name, diff });
    })();
  }, [db, full, isSummary]);

  const hitsBySet = useMemo(() => {
    const m = new Map<string, PrHit[]>();
    for (const p of prs) for (const [sid, hits] of p.hits) m.set(sid, hits);
    return m;
  }, [prs]);

  const hrOn = health.granted.includes('HeartRate');
  const w0 = full ? Date.parse(full.workout.started_at) : null;
  const w1 = full?.workout.ended_at ? Date.parse(full.workout.ended_at) : null;
  const buckets = useHeartBuckets(w0, w1, 1, hrOn);
  const windows = useMemo(
    () =>
      full && full.workout.ended_at
        ? exerciseWindows(
            full.workout,
            full.exercises.map((e) => ({ key: e.we.id, sets: e.sets })),
          )
        : [],
    [full],
  );

  if (full === undefined) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (full === null) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Stack.Screen options={{ headerShown: false }} />
        <EmptyState title="Workout not found" message="It may have been deleted." action={<Button title="Back" onPress={() => router.back()} />} />
      </SafeAreaView>
    );
  }

  const { workout, exercises } = full;
  const totals = workoutTotals(full);
  const started = new Date(workout.started_at);
  const prCount = prs.reduce((n, p) => n + [...p.hits.values()].reduce((k, h) => k + h.length, 0), 0);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/workout'));

  const saveAsRoutine = () =>
    Dialog.prompt('Save as routine', {
      message: 'Saves the exercises and sets you did (not the weights; those come from your history).',
      placeholder: 'e.g. Push',
      initial: workout.name,
      validate: (t) => (t.trim() ? null : 'Give the routine a name.'),
      onSubmit: async (name) => {
        try {
          await routineFromWorkout(db, workout.id, name.trim());
          routineEvents.emit();
          setCard((cur) => (cur ? { kind: 'saved', name: name.trim() } : cur));
          await load();
        } catch (e) {
          Dialog.alert("Couldn't save the routine", e instanceof Error ? e.message : String(e));
        }
      },
    });

  const updateRoutine = async (routineId: string, name: string) => {
    const shape = finishResult.peek(workout.id);
    if (!shape) return setCard(null);
    try {
      await updateRoutineFromShape(db, routineId, shape);
      finishResult.clear(workout.id);
      routineEvents.emit();
      setCard({ kind: 'updated', routineName: name });
    } catch (e) {
      Dialog.alert("Couldn't update the routine", e instanceof Error ? e.message : String(e));
    }
  };

  const repeat = async () => {
    try {
      await aw.startRepeat(workout.id);
      router.push('/workout/active');
    } catch (e) {
      if (e instanceof ActiveWorkoutExistsError) {
        Dialog.alert('Workout in progress', 'Finish or discard the workout in progress before starting another.', [
          { text: 'OK', style: 'cancel' },
          { text: 'Resume', onPress: () => router.push('/workout/active') },
        ]);
      } else {
        Dialog.alert("Couldn't start the workout", e instanceof Error ? e.message : String(e));
      }
    }
  };

  const confirmDelete = () =>
    Dialog.alert(`Delete “${workout.name}”?`, 'Its sets are removed from your history, and records are worked out again without it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            deleting.current = true;
            const snapshot = await snapshotWorkout(db, workout.id);
            await deleteWorkout(db, workout.id);
            finishResult.clear(workout.id);
            historyEvents.emit();
            routineEvents.emit();
            close();
            showUndo(`Deleted ${workout.name}`, async () => {
              await restoreRows(db, snapshot);
              historyEvents.emit();
              routineEvents.emit();
            });
          } catch (e) {
            deleting.current = false;
            Dialog.alert("Couldn't delete the workout", e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);

  const whole = buckets && w0 != null && w1 != null ? hrStats(buckets, w0, w1) : null;
  const windowOf = (weId: string) => windows.find((w) => w.keys.includes(weId));
  const hrFor = (weId: string) => {
    const w = windowOf(weId);
    return w && buckets ? hrStats(buckets, w.start, w.end) : null;
  };
  const marks = windows.slice(0, -1).map((w) => w.end);

  const stats = [
    `${totals.setCount} ${totals.setCount === 1 ? 'set' : 'sets'}`,
    totals.durationS != null ? formatDuration(totals.durationS) : '',
    totals.volumeKg > 0 ? formatWeight(totals.volumeKg, settings.unit) : '',
  ].filter(Boolean);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <Row style={[styles.header, { borderBottomColor: c.border }]}>
        {isSummary ? (
          <View style={styles.iconBtn} />
        ) : (
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Back" style={styles.iconBtn}>
            <T variant="title">‹</T>
          </Pressable>
        )}
        <T variant="title" numberOfLines={1} style={{ flex: 1 }}>
          {isSummary ? 'Workout complete' : workout.name}
        </T>
        <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Workout options" style={styles.iconBtn} testID="workout-menu">
          <T variant="title">⋯</T>
        </Pressable>
        {isSummary ? <Button title="Done" onPress={close} testID="summary-done" /> : null}
      </Row>

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={{ gap: space.xs }}>
          {isSummary ? (
            <T variant="heading" numberOfLines={2}>
              {workout.name}
            </T>
          ) : null}
          <T muted>
            {formatDateLabel(workout.local_date)} · {formatClockTime(started)}
            {routineName ? ` · from “${routineName}”` : ''}
          </T>
          <T weight="600" testID="workout-stats">
            {stats.join(' · ')}
          </T>
        </Card>

        {whole && buckets && w0 != null && w1 != null ? (
          <Card style={{ gap: space.xs }} testID="workout-heart">
            <T variant="small" muted weight="600">
              HEART RATE
            </T>
            <T weight="600">
              ♥ {whole.avg} avg · {whole.peak} peak bpm
            </T>
            <HeartChart buckets={buckets} from={w0} to={w1} marks={marks} label={`Heart rate during the workout, average ${whole.avg}, peak ${whole.peak} beats per minute`} />
            <T variant="caption" muted>
              From your watch via Health Connect. Dashed lines mark where one exercise ended and the next began.
            </T>
          </Card>
        ) : null}

        {prs.length > 0 ? (
          <Card style={{ gap: space.xs, borderColor: c.highlight }}>
            <T variant="small" weight="700" color={c.highlightInk} testID="pr-count">
              🏆 {prCount} {prCount === 1 ? 'RECORD' : 'RECORDS'}
            </T>
            {prs.map(({ exercise, hits }) => {
              const all = [...hits.values()].flat();
              const unit = exerciseUnit(
                exercises.find((e) => e.exercise.id === exercise.id)?.sets ?? [],
                [],
                settings.unit,
              );
              return (
                <T key={exercise.id} variant="small">
                  <T variant="small" weight="700">
                    {exercise.name}:
                  </T>{' '}
                  {all.map((h) => describeHit(h, unit)).join(', ')}
                </T>
              );
            })}
          </Card>
        ) : isSummary ? (
          <T variant="small" muted>
            {"No new records this time. They need an earlier session to beat, so a lift's first session sets the baseline."}
          </T>
        ) : null}

        {card?.kind === 'update' ? (
          <Card style={{ gap: space.sm }} >
            <T weight="700">Update “{card.routineName}”?</T>
            <T variant="small" muted testID="routine-diff">
              {describeDiff(card.diff)}
            </T>
            <Row>
              <Button title="Keep routine" variant="secondary" style={{ flex: 1 }} onPress={() => { finishResult.clear(workout.id); setCard(null); }} testID="keep-routine" />
              <Button title="Update routine" style={{ flex: 1 }} onPress={() => void updateRoutine(card.routineId, card.routineName)} testID="update-routine" />
            </Row>
          </Card>
        ) : null}
        {card?.kind === 'updated' ? (
          <T variant="small" muted testID="routine-updated">
            “{card.routineName}” updated.
          </T>
        ) : null}
        {card?.kind === 'save' && !workout.routine_id ? (
          <Card style={{ gap: space.sm }}>
            <T weight="700">Do this again?</T>
            <T variant="small" muted>
              Save it as a routine to start it in one tap next time.
            </T>
            <Button title="Save as routine" variant="secondary" onPress={saveAsRoutine} testID="save-as-routine" />
          </Card>
        ) : null}
        {card?.kind === 'saved' ? (
          <T variant="small" muted testID="routine-saved">
            Saved as “{card.name}”.
          </T>
        ) : null}

        {exercises.map((entry) => {
          const unit = exerciseUnit(entry.sets, [], settings.unit);
          const labels = setLabels(entry.sets.map((s) => ({ type: s.type, to_failure: s.target_to_failure, rep_max: s.target_rep_max })));
          return (
            <Card key={entry.we.id} style={{ gap: space.xs }}>
              <Pressable
                onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: entry.exercise.id } })}
                accessibilityRole="link"
                accessibilityLabel={entry.exercise.name}
                accessibilityHint="Opens how to, history and records"
                testID="past-exercise-name"
              >
                <T variant="title" numberOfLines={2}>
                  {entry.exercise.name} ›
                </T>
              </Pressable>
              {hrFor(entry.we.id) ? (
                <T variant="small" muted testID="exercise-hr">
                  ♥ {hrFor(entry.we.id)!.avg} avg · {hrFor(entry.we.id)!.peak} peak
                  {windowOf(entry.we.id)!.keys.length > 1 ? ' (shared with the exercises it was mixed with)' : ''}
                </T>
              ) : null}
              {entry.we.notes ? (
                <T variant="small" muted>
                  📝 {entry.we.notes}
                </T>
              ) : null}
              {entry.sets.map((s, i) => {
                const hits = hitsBySet.get(s.id);
                return (
                  <View key={s.id}>
                    <Row gap={space.sm} style={[styles.setRow, { borderLeftColor: s.type === 'working' ? 'transparent' : c.highlight }]}>
                      <View style={[styles.setLabel, { backgroundColor: c.surfaceAlt }]}>
                        <T variant="small" weight="700">
                          {labels[i]}
                        </T>
                      </View>
                      <T style={{ flex: 1 }} testID="past-set">
                        {formatLoggedSet(s, entry.exercise, unit)}
                      </T>
                    </Row>
                    {hits ? (
                      <PrLine indent={36 + space.xs + 3 + space.sm} text={hits.map((h) => describeHit(h, unit)).join(' · ')} />
                    ) : null}
                  </View>
                );
              })}
            </Card>
          );
        })}

        {workout.notes ? (
          <Card>
            <T variant="small" muted weight="600">
              NOTES
            </T>
            <T>{workout.notes}</T>
          </Card>
        ) : null}
      </ScrollView>

      <ActionSheet
        visible={menu}
        title={workout.name}
        options={[
          { label: 'Edit', onPress: () => router.push({ pathname: '/workout/edit', params: { id: workout.id } }) },
          { label: 'Repeat workout', onPress: () => void repeat() },
          { label: 'Save as routine', onPress: saveAsRoutine },
          { label: 'Delete workout', destructive: true, onPress: confirmDelete },
        ]}
        onClose={() => setMenu(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: space.sm },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 2 },
  setRow: { minHeight: 36, borderLeftWidth: 3, paddingLeft: space.xs, borderRadius: radius.sm },
  setLabel: { width: 36, minHeight: 28, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
