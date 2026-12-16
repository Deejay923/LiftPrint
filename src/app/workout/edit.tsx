/**
 * Editing a finished workout (`?id=`). Works on an in-memory draft, like the routine builder:
 * nothing is written until Save (one transaction, saveWorkoutEdit), and Cancel or back with
 * changes asks first, so a stray tap can't damage history. No rest timer, notifications,
 * progression hints or routine prompt here.
 */
import { router, Stack, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { COL, SetRow, STRIPE } from '@/components/SetRow';
import { ActionSheet, PromptSheet, type SheetOption } from '@/components/Sheet';
import { Button, Card, EmptyState, Field, Row, T } from '@/components/ui';
import { getExercise, type ExerciseRow } from '@/db/exercises';
import { SET_TYPE_HELP, SET_TYPE_LABEL, SET_TYPES } from '@/db/types';
import {
  draftFromWorkout,
  latestBodyweightKg,
  loadWorkout,
  plannedHitFailure,
  saveWorkoutEdit,
  type DraftWorkoutExercise,
  type SetPatch,
  type SetRow as SetData,
  type WorkoutDraft,
} from '@/db/workouts';
import { useHoldScroll } from '@/hooks/useHoldScroll';
import { toLocalDate } from '@/lib/dates';
import { hasReps, isUnilateral } from '@/lib/exercise';
import { newId } from '@/lib/id';
import { needsBodyweight } from '@/lib/load';
import { setLabels } from '@/lib/setFormat';
import { distanceUnitFor, exerciseUnit, type WeightUnit } from '@/lib/units';
import { historyEvents } from '@/state/events';
import { pickerResult } from '@/state/pickerResult';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const timeText = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** A set with nothing typed in it: saved as nothing, like an unticked one. */
export function isEmptySet(s: SetData): boolean {
  return s.reps == null && s.reps_left == null && s.reps_right == null && s.duration_s == null && s.distance_m == null;
}

/** Parses the date and time fields as local time; null if either is invalid. */
export function parseStart(date: string, time: string): Date | null {
  const dm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date.trim());
  const tm = /^(\d{1,2})[:.](\d{2})$/.exec(time.trim());
  if (!dm || !tm) return null;
  const [y, mo, d] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];
  const [h, mi] = [Number(tm[1]), Number(tm[2])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const out = new Date(y, mo - 1, d, h, mi);
  return out.getMonth() === mo - 1 ? out : null; // rejects 31 Feb
}

/** A blank, ticked set after `last` (copying its type, targets and values), or a first one. */
function newSet(weId: string, last: SetData | undefined): SetData {
  const base: SetData = {
    id: newId(),
    workout_exercise_id: weId,
    position: (last?.position ?? -1) + 1,
    type: 'working',
    weight_kg: null,
    weight_input: null,
    input_unit: null,
    right_weight_kg: null,
    right_weight_input: null,
    reps: null,
    reps_left: null,
    reps_right: null,
    bodyweight_kg: null,
    duration_s: null,
    distance_m: null,
    incline_pct: null,
    speed_kmh: null,
    resistance: null,
    target_rep_min: null,
    target_rep_max: null,
    target_to_failure: 0,
    target_rir: null,
    rest_after_s: null,
    hit_failure: 0,
    target_duration_s: null,
    completed: 1,
    completed_at: null,
  };
  if (!last) return base;
  return {
    ...last,
    id: base.id,
    position: base.position,
    type: last.type === 'warmup' ? 'working' : last.type,
    hit_failure: plannedHitFailure(last.type === 'warmup' ? 'working' : last.type, last.target_to_failure),
    completed: 1,
    completed_at: null,
  };
}

export default function EditWorkout() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const { id } = useLocalSearchParams<{ id: string }>();

  const scroll = useHoldScroll();
  const [draft, setDraft] = useState<WorkoutDraft | null | undefined>(undefined);
  const [exercises, setExercises] = useState<Record<string, ExerciseRow>>({});
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [minutes, setMinutes] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exMenu, setExMenu] = useState<number | null>(null);
  const [setMenu, setSetMenu] = useState<{ ex: number; setId: string } | null>(null);
  const [noteFor, setNoteFor] = useState<number | null>(null);

  useEffect(() => {
    void loadWorkout(db, id).then((full) => {
      if (!full || full.workout.status !== 'done') return setDraft(null);
      const d = draftFromWorkout(full);
      const start = new Date(d.started_at);
      setDraft(d);
      setDate(toLocalDate(start));
      setTime(timeText(start));
      setMinutes(String(Math.round(d.duration_s / 60)));
      setExercises(Object.fromEntries(full.exercises.map((e) => [e.exercise.id, e.exercise])));
    });
  }, [db, id]);

  const change = useCallback((fn: (d: WorkoutDraft) => WorkoutDraft) => {
    setDraft((d) => (d ? fn(d) : d));
    setDirty(true);
  }, []);
  const changeExercise = useCallback(
    (i: number, fn: (e: DraftWorkoutExercise) => DraftWorkoutExercise) =>
      change((d) => ({ ...d, exercises: d.exercises.map((e, k) => (k === i ? fn(e) : e)) })),
    [change],
  );
  const patchSet = useCallback(
    (setId: string, patch: Partial<SetData>) =>
      change((d) => ({
        ...d,
        exercises: d.exercises.map((e) =>
          e.sets.some((s) => s.id === setId) ? { ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) } : e,
        ),
      })),
    [change],
  );
  const onPatch = useCallback((setId: string, patch: SetPatch) => patchSet(setId, patch), [patchSet]);
  const onToggle = useCallback(
    (setId: string) =>
      change((d) => ({
        ...d,
        exercises: d.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, completed: s.completed ? 0 : 1 } : s)) })),
      })),
    [change],
  );

  // Exercises chosen in the picker (?for=edit) arrive here when this screen is shown again.
  useFocusEffect(
    useCallback(() => {
      const sel = pickerResult.take('edit');
      if (!sel?.ids.length) return;
      void (async () => {
        const rows = (await Promise.all(sel.ids.map((x) => getExercise(db, x)))).filter((r): r is ExerciseRow => r != null);
        setExercises((m) => ({ ...m, ...Object.fromEntries(rows.map((r) => [r.id, r])) }));
        if (sel.replace) {
          const row = rows[0];
          if (row) change((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === sel.replace ? { ...e, exercise_id: row.id } : e)) }));
          return;
        }
        change((d) => ({
          ...d,
          exercises: [
            ...d.exercises,
            ...rows.map((r) => {
              const weId = newId();
              return { id: weId, exercise_id: r.id, notes: null, scheme_id: null, sets: [{ ...newSet(weId, undefined), completed: 1 }] };
            }),
          ],
        }));
      })();
    }, [change, db]),
  );

  const allowLeaveRef = useRef<() => void>(() => {});
  const allowLeave = usePreventRemove(dirty && !saving, ({ repeat }) => {
    Dialog.alert('Discard changes?', 'Your changes to this workout will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          allowLeaveRef.current();
          repeat();
        },
      },
    ]);
  });
  useEffect(() => {
    allowLeaveRef.current = allowLeave;
  }, [allowLeave]);

  if (draft === undefined) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (draft === null) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Stack.Screen options={{ headerShown: false }} />
        <EmptyState title="Workout not found" message="Only finished workouts can be edited here." action={<Button title="Back" onPress={() => router.back()} />} />
      </SafeAreaView>
    );
  }

  const writeDraft = async (d: WorkoutDraft) => {
    setSaving(true);
    try {
      await saveWorkoutEdit(db, d);
      historyEvents.emit();
      allowLeave();
      router.back();
    } catch (e) {
      setSaving(false);
      Dialog.alert("Couldn't save the workout", e instanceof Error ? e.message : String(e));
    }
  };

  const save = async () => {
    const start = parseStart(date, time);
    if (!start) return Dialog.alert("Can't save yet", 'Enter the date as YYYY-MM-DD and the start time as HH:MM.');
    if (start.getTime() > Date.now() + 60_000) return Dialog.alert("Can't save yet", "The start time can't be in the future.");
    const mins = Number(minutes.trim());
    if (!Number.isFinite(mins) || mins < 0 || mins > 24 * 60) return Dialog.alert("Can't save yet", 'Enter the duration in minutes.');
    if (!draft.name.trim()) return Dialog.alert("Can't save yet", 'Give the workout a name.');

    // Bodyweight moves need a body weight for volume: today's sets share one, else the latest weigh-in.
    let bw: number | null | undefined;
    const exercisesOut: DraftWorkoutExercise[] = [];
    for (const e of draft.exercises) {
      const ex = exercises[e.exercise_id];
      let sets = e.sets.map((s) => (isEmptySet(s) ? { ...s, completed: 0 } : s));
      if (ex && needsBodyweight(ex.load_type) && sets.some((s) => s.bodyweight_kg == null)) {
        const known = draft.exercises.flatMap((x) => x.sets).find((s) => s.bodyweight_kg != null)?.bodyweight_kg;
        if (bw === undefined) bw = known ?? (await latestBodyweightKg(db));
        sets = sets.map((s) => (s.bodyweight_kg == null ? { ...s, bodyweight_kg: bw ?? null } : s));
      }
      exercisesOut.push({ ...e, sets });
    }
    // The fields only hold whole minutes: keep the stored seconds unless the user changed them.
    const original = new Date(draft.started_at);
    const startedAt =
      date === toLocalDate(original) && time === timeText(original) ? draft.started_at : start.toISOString();
    const durationS = minutes === String(Math.round(draft.duration_s / 60)) ? draft.duration_s : Math.round(mins * 60);
    const next: WorkoutDraft = { ...draft, started_at: startedAt, duration_s: durationS, exercises: exercisesOut };
    const dropped = exercisesOut.reduce((n, e) => n + e.sets.filter((s) => !s.completed).length, 0);
    if (dropped > 0) {
      return Dialog.alert('Save changes?', `${dropped} ${dropped === 1 ? 'set is' : 'sets are'} unticked or empty and will be removed.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save', onPress: () => void writeDraft(next) },
      ]);
    }
    await writeDraft(next);
  };

  const exMenuOptions = (): SheetOption[] => {
    if (exMenu == null || !draft.exercises[exMenu]) return [];
    const i = exMenu;
    const e = draft.exercises[i];
    const opts: SheetOption[] = [
      { label: e.notes ? 'Edit note' : 'Add note', onPress: () => setNoteFor(i) },
      {
        label: 'Replace exercise',
        onPress: () => router.push(`/exercise/picker?for=edit&replace=${e.id}&similar=${encodeURIComponent(e.exercise_id)}`),
      },
    ];
    if (i > 0) opts.push({ label: 'Move up', onPress: () => change((d) => ({ ...d, exercises: swap(d.exercises, i, i - 1) })) });
    if (i < draft.exercises.length - 1) opts.push({ label: 'Move down', onPress: () => change((d) => ({ ...d, exercises: swap(d.exercises, i, i + 1) })) });
    opts.push({
      label: 'Remove exercise',
      destructive: true,
      onPress: () => change((d) => ({ ...d, exercises: d.exercises.filter((_, k) => k !== i) })),
    });
    return opts;
  };

  const menuSet = setMenu ? draft.exercises[setMenu.ex]?.sets.find((s) => s.id === setMenu.setId) : undefined;
  const setMenuOptions = (): SheetOption[] => {
    if (!setMenu || !menuSet) return [];
    const { ex } = setMenu;
    const exercise = exercises[draft.exercises[ex].exercise_id];
    const failed = menuSet.hit_failure === 1;
    return [
      ...SET_TYPES.map((t) => ({
        label: SET_TYPE_LABEL[t],
        detail: SET_TYPE_HELP[t],
        selected: menuSet.type === t,
        onPress: () => patchSet(menuSet.id, { type: t, ...(t === 'warmup' ? { hit_failure: 0 } : {}) }),
      })),
      ...(menuSet.type !== 'warmup' && exercise && hasReps(exercise)
        ? [{ label: 'Went to failure', selected: failed, onPress: () => patchSet(menuSet.id, { hit_failure: failed ? 0 : 1 }) }]
        : []),
      {
        label: 'Delete set',
        destructive: true,
        onPress: () => {
          scroll.hold();
          changeExercise(ex, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== menuSet.id) }));
        },
      },
    ];
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row style={[styles.header, { borderBottomColor: c.border }]}>
          <Button title="Cancel" variant="ghost" onPress={() => router.back()} testID="edit-cancel" />
          <T variant="title" style={{ flex: 1, textAlign: 'center' }}>
            Edit workout
          </T>
          <Button title="Save" onPress={save} loading={saving} testID="edit-save" />
        </Row>

        <ScrollView {...scroll.scrollProps} contentContainerStyle={[styles.content, { minHeight: scroll.minHeight }]} keyboardShouldPersistTaps="handled">
          <Field
            label="Name"
            value={draft.name}
            onChangeText={(t) => change((d) => ({ ...d, name: t }))}
            testID="edit-name"
          />
          <Row>
            <View style={{ flex: 1.4 }}>
              <Field label="Date" value={date} onChangeText={(t) => { setDate(t); setDirty(true); }} placeholder="YYYY-MM-DD" testID="edit-date" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Start" value={time} onChangeText={(t) => { setTime(t); setDirty(true); }} placeholder="HH:MM" testID="edit-time" />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Minutes"
                value={minutes}
                onChangeText={(t) => { setMinutes(t); setDirty(true); }}
                keyboardType="number-pad"
                testID="edit-minutes"
              />
            </View>
          </Row>
          <Field
            label="Notes (optional)"
            value={draft.notes ?? ''}
            onChangeText={(t) => change((d) => ({ ...d, notes: t }))}
            multiline
          />

          {draft.exercises.map((e, i) => (
            <EditExerciseCard
              key={e.id}
              entry={e}
              exercise={exercises[e.exercise_id]}
              fallbackUnit={settings.unit}
              onPatch={onPatch}
              onToggle={onToggle}
              onLabelPress={(setId) => setSetMenu({ ex: i, setId })}
              onMenu={() => setExMenu(i)}
              onAddSet={() => changeExercise(i, (x) => ({ ...x, sets: [...x.sets, newSet(x.id, x.sets[x.sets.length - 1])] }))}
              onRemoveSet={() => {
                scroll.hold();
                changeExercise(i, (x) => ({ ...x, sets: x.sets.slice(0, -1) }));
              }}
            />
          ))}
          <Button title="+ Add exercise" variant="secondary" large onPress={() => router.push('/exercise/picker?for=edit')} testID="edit-add-exercise" />
        </ScrollView>
      </KeyboardAvoidingView>

      <ActionSheet
        visible={exMenu != null}
        title={exMenu != null ? exercises[draft.exercises[exMenu]?.exercise_id]?.name : undefined}
        options={exMenuOptions()}
        onClose={() => setExMenu(null)}
      />
      <ActionSheet visible={menuSet != null} title="Set type" options={setMenuOptions()} onClose={() => setSetMenu(null)} />
      <PromptSheet
        visible={noteFor != null}
        title="Exercise note"
        initial={noteFor != null ? (draft.exercises[noteFor]?.notes ?? '') : ''}
        placeholder="e.g. left shoulder felt tight"
        multiline
        onSubmit={(t) => noteFor != null && changeExercise(noteFor, (x) => ({ ...x, notes: t.trim() || null }))}
        onClose={() => setNoteFor(null)}
      />
    </SafeAreaView>
  );
}

function EditExerciseCard({
  entry,
  exercise,
  fallbackUnit,
  onPatch,
  onToggle,
  onLabelPress,
  onMenu,
  onAddSet,
  onRemoveSet,
}: {
  entry: DraftWorkoutExercise;
  exercise: ExerciseRow | undefined;
  fallbackUnit: WeightUnit;
  onPatch: (setId: string, patch: SetPatch) => void;
  onToggle: (setId: string) => void;
  onLabelPress: (setId: string) => void;
  onMenu: () => void;
  onAddSet: () => void;
  onRemoveSet: () => void;
}) {
  if (!exercise) return null;
  const unit = exerciseUnit(entry.sets, [], fallbackUnit);
  const labels = setLabels(entry.sets.map((s) => ({ type: s.type, to_failure: s.target_to_failure, rep_max: s.target_rep_max })));
  const perSide = isUnilateral(exercise);
  const columns =
    exercise.log_type === 'duration'
      ? ['Time']
      : exercise.log_type === 'weight_duration'
        ? [unit, 'Time']
      : exercise.log_type === 'distance_duration'
        ? [distanceUnitFor(unit), 'Time']
        : [
            exercise.load_type === 'assisted' ? 'Assist' : exercise.log_type === 'bodyweight_reps' || exercise.load_type === 'bodyweight_plus' ? `+${unit}` : unit,
            ...(perSide ? ['Left', 'Right'] : ['Reps']),
          ];
  return (
    <Card style={{ gap: space.xs }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title" numberOfLines={2} style={{ flex: 1 }}>
          {exercise.name}
        </T>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={`${exercise.name} options`} style={styles.iconBtn}>
          <T variant="title">⋯</T>
        </Pressable>
      </Row>
      {entry.notes ? (
        <T variant="small" muted>
          📝 {entry.notes}
        </T>
      ) : null}
      <View style={styles.colHeader}>
        <T variant="caption" muted style={{ width: COL.label, textAlign: 'center' }}>
          Set
        </T>
        <View style={{ flex: 1.3 }} />
        {columns.map((h, k) => (
          <T key={h + k} variant="caption" muted style={{ flex: perSide && k > 0 ? 0.9 : 1, textAlign: 'center' }}>
            {h}
          </T>
        ))}
        <View style={{ width: COL.check }} />
      </View>
      {entry.sets.map((s, k) => (
        <SetRow key={s.id} label={labels[k]} set={s} exercise={exercise} unit={unit} onPatch={onPatch} onToggle={onToggle} onLabelPress={onLabelPress} />
      ))}
      <Row style={{ justifyContent: 'center' }}>
        <Button title="+ Add set" variant="ghost" onPress={onAddSet} testID="edit-add-set" />
        <Button title="− Remove set" variant="ghost" disabled={entry.sets.length === 0} onPress={onRemoveSet} testID="edit-remove-set" />
      </Row>
    </Card>
  );
}

function swap<T>(list: T[], a: number, b: number): T[] {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, justifyContent: 'space-between' },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 3 },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  colHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs, paddingLeft: STRIPE },
});
