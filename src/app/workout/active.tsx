import { router, Stack } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { memo, useCallback, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { RestBar } from '@/components/RestBar';
import { COL, SetRow } from '@/components/SetRow';
import { ActionSheet, PromptSheet, type SheetOption } from '@/components/Sheet';
import { Button, Card, EmptyState, Row, T } from '@/components/ui';
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '@/data/exercises';
import { SET_TYPE_LABEL, SET_TYPES } from '@/db/types';
import type { SetRow as SetData, WorkoutExerciseFull } from '@/db/workouts';
import { useNow } from '@/hooks/useNow';
import { formatDuration } from '@/lib/dates';
import { isUnilateral } from '@/lib/exercise';
import { countsAsWork, setVolumeKg } from '@/lib/load';
import { alignPrevious } from '@/lib/previous';
import { setLabels } from '@/lib/setFormat';
import { distanceUnitFor, exerciseUnit, formatWeight, makeStoredWeight, parseDecimal, type WeightUnit } from '@/lib/units';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { useSettings } from '@/state/SettingsContext';
import { radius, space, useTheme } from '@/theme';

type Prompt =
  | { kind: 'rename' }
  | { kind: 'notes'; weId: string; initial: string }
  | { kind: 'setup'; exerciseId: string; name: string; initial: string };

export default function ActiveWorkout() {
  useKeepAwake();
  const { c } = useTheme();
  const { settings } = useSettings();
  const aw = useActiveWorkout();
  const [setMenuId, setSetMenuId] = useState<string | null>(null);
  const [exMenu, setExMenu] = useState<{ entry: WorkoutExerciseFull; index: number } | null>(null);
  const [workoutMenu, setWorkoutMenu] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const now = useNow(1000, aw.full != null);

  // Stable across renders, so typing in one set doesn't redraw every row.
  const onLabelPress = useCallback((setId: string) => setSetMenuId(setId), []);

  if (!aw.full) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Stack.Screen options={{ headerShown: false }} />
        <EmptyState
          title="No workout in progress"
          action={<Button title="Back" onPress={() => router.back()} />}
        />
      </SafeAreaView>
    );
  }

  const { workout, exercises } = aw.full;
  const setMenu = (() => {
    for (const entry of exercises) {
      const set = entry.sets.find((s) => s.id === setMenuId);
      if (set) return { set, entry };
    }
    return null;
  })();
  const elapsed = (now - new Date(workout.started_at).getTime()) / 1000;

  const finish = () => {
    const ticked = exercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).length, 0);
    const total = exercises.reduce((n, e) => n + e.sets.length, 0);
    if (ticked === 0) {
      Dialog.alert('Nothing ticked off yet', 'Tick the sets you did with ✓. Discard this workout instead?', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: discardNow },
      ]);
      return;
    }
    const unticked = total - ticked;
    Dialog.alert(
      'Finish workout?',
      unticked > 0 ? `${unticked} unticked ${unticked === 1 ? 'set' : 'sets'} will be removed.` : undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Finish',
          onPress: async () => {
            const volume = exercises.reduce(
              (sum, e) => sum + e.sets.reduce((v, s) => v + setVolumeKg(s, e.exercise.load_type), 0),
              0,
            );
            // Same rule as History: warm-ups don't count as sets.
            const done = exercises.reduce((n, e) => n + e.sets.filter(countsAsWork).length, 0);
            router.back();
            await aw.finish();
            Dialog.alert(
              'Workout saved',
              `${done} ${done === 1 ? 'set' : 'sets'} in ${formatDuration(elapsed)}${volume > 0 ? ` · ${formatWeight(volume, settings.unit)} lifted` : ''}.`,
            );
          },
        },
      ],
    );
  };

  async function discardNow() {
    router.back();
    await aw.discard();
  }

  const confirmDiscard = () =>
    Dialog.alert('Discard workout?', 'Everything logged in this workout will be deleted.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: discardNow },
    ]);

  const setMenuOptions = (): SheetOption[] => {
    if (!setMenu) return [];
    const { set, entry } = setMenu;
    const opts: SheetOption[] = SET_TYPES.map((t) => ({
      label: SET_TYPE_LABEL[t],
      selected: set.type === t,
      onPress: () => aw.patchSet(set.id, { type: t }),
    }));
    if (isUnilateral(entry.exercise) && entry.exercise.log_type === 'weight_reps') {
      opts.push(
        set.right_weight_kg == null
          ? {
              label: 'Different weight on the right',
              onPress: () =>
                aw.patchSet(set.id, {
                  right_weight_kg: set.weight_kg ?? 0,
                  right_weight_input: set.weight_input ?? 0,
                  input_unit: set.input_unit ?? settings.unit,
                }),
            }
          : {
              label: 'Same weight both sides',
              onPress: () => aw.patchSet(set.id, { right_weight_kg: null, right_weight_input: null }),
            },
      );
    }
    opts.push({ label: 'Delete set', destructive: true, onPress: () => void aw.deleteSet(set.id) });
    return opts;
  };

  const exMenuOptions = (): SheetOption[] => {
    if (!exMenu) return [];
    const { entry, index } = exMenu;
    const ex = entry.exercise;
    const opts: SheetOption[] = [
      { label: entry.we.notes ? 'Edit note' : 'Add note for today', onPress: () => setPrompt({ kind: 'notes', weId: entry.we.id, initial: entry.we.notes ?? '' }) },
      {
        label: ex.setup_note ? 'Edit machine setup' : 'Add machine setup (seat, pin…)',
        onPress: () => setPrompt({ kind: 'setup', exerciseId: ex.id, name: ex.name, initial: ex.setup_note ?? '' }),
      },
    ];
    if (ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps') {
      opts.push({
        label: isUnilateral(ex) ? 'Log both sides together' : 'Log left and right separately',
        onPress: () => void aw.setPerSide(ex.id, !isUnilateral(ex)),
      });
    }
    if (index > 0) opts.push({ label: 'Move up', onPress: () => void aw.moveExercise(entry.we.id, -1) });
    if (index < exercises.length - 1) opts.push({ label: 'Move down', onPress: () => void aw.moveExercise(entry.we.id, 1) });
    opts.push({
      label: 'Remove exercise',
      destructive: true,
      onPress: () =>
        Dialog.alert(`Remove ${ex.name}?`, 'Its sets in this workout will be deleted.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: () => void aw.removeExercise(entry.we.id) },
        ]),
    });
    return opts;
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Minimise workout" style={styles.iconBtn}>
            <T variant="title">⌄</T>
          </Pressable>
          <Pressable style={{ flex: 1 }} onPress={() => setPrompt({ kind: 'rename' })} accessibilityRole="button" accessibilityLabel="Rename workout">
            <T variant="title" numberOfLines={1}>
              {workout.name}
            </T>
            <T variant="small" muted testID="workout-elapsed">
              {formatDuration(elapsed)}
            </T>
          </Pressable>
          <Pressable onPress={() => setWorkoutMenu(true)} accessibilityRole="button" accessibilityLabel="Workout options" style={styles.iconBtn}>
            <T variant="title">⋯</T>
          </Pressable>
          <Button title="Finish" onPress={finish} testID="finish-workout" />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {exercises.length === 0 ? (
            <EmptyState title="Add your first exercise" message="Search the library or create your own." />
          ) : null}
          {exercises.map((entry, index) => (
            <ExerciseCard
              key={entry.we.id}
              entry={entry}
              unit={exerciseUnit(entry.sets, aw.previous[entry.exercise.id] ?? [], settings.unit)}
              previous={aw.previous[entry.exercise.id] ?? []}
              onUnitChange={aw.setExerciseUnit}
              onPatch={aw.patchSet}
              onToggle={aw.toggleSet}
              onLabelPress={onLabelPress}
              onAddSet={aw.addSet}
              onMenu={() => setExMenu({ entry, index })}
            />
          ))}
          <Button title="+ Add exercise" variant="secondary" large onPress={() => router.push('/exercise/picker')} testID="add-exercise" />
        </ScrollView>

        <RestBar restUntil={workout.rest_until} notificationsOff={aw.notificationsOff} onAdjust={aw.adjustRest} onSkip={aw.skipRest} />
      </KeyboardAvoidingView>

      <ActionSheet visible={setMenu != null} title="Set type" options={setMenuOptions()} onClose={() => setSetMenuId(null)} />
      <ActionSheet visible={exMenu != null} title={exMenu?.entry.exercise.name} options={exMenuOptions()} onClose={() => setExMenu(null)} />
      <ActionSheet
        visible={workoutMenu}
        options={[
          { label: 'Rename workout', onPress: () => setPrompt({ kind: 'rename' }) },
          { label: 'Discard workout', destructive: true, onPress: confirmDiscard },
        ]}
        onClose={() => setWorkoutMenu(false)}
      />

      <PromptSheet
        visible={prompt?.kind === 'rename'}
        title="Workout name"
        initial={workout.name}
        onSubmit={(t) => void aw.rename(t)}
        onClose={() => setPrompt(null)}
      />
      <PromptSheet
        visible={prompt?.kind === 'notes'}
        title="Note for today"
        initial={prompt?.kind === 'notes' ? prompt.initial : ''}
        placeholder="e.g. left shoulder felt tight"
        multiline
        onSubmit={(t) => prompt?.kind === 'notes' && void aw.setExerciseNotes(prompt.weId, t.trim())}
        onClose={() => setPrompt(null)}
      />
      <PromptSheet
        visible={prompt?.kind === 'setup'}
        title="Machine setup"
        message={prompt?.kind === 'setup' ? `Shown every time you do ${prompt.name}.` : undefined}
        initial={prompt?.kind === 'setup' ? prompt.initial : ''}
        placeholder="e.g. seat 4, pin 3, rope attachment"
        onSubmit={(t) => prompt?.kind === 'setup' && void aw.updatePrefs(prompt.exerciseId, { setup_note: t.trim() || null })}
        onClose={() => setPrompt(null)}
      />
      <BodyweightPrompt unit={settings.unit} />
    </SafeAreaView>
  );
}

function BodyweightPrompt({ unit }: { unit: WeightUnit }) {
  const aw = useActiveWorkout();
  return (
    <PromptSheet
      visible={aw.bodyweightNeeded}
      title={`Your body weight (${unit})`}
      message="Bodyweight exercises count your body weight plus anything you add. It's saved as today's weigh-in."
      keyboardType="decimal-pad"
      validate={(t) => {
        const v = parseDecimal(t);
        return v != null && v > 20 && v < 700 ? null : 'Enter your weight.';
      }}
      onSubmit={(t) => {
        const v = parseDecimal(t)!;
        void aw.submitBodyweight(makeStoredWeight(v, unit).weight_kg!, v);
      }}
      onClose={aw.cancelBodyweight}
    />
  );
}

const ExerciseCard = memo(function ExerciseCard({
  entry,
  unit,
  previous,
  onPatch,
  onToggle,
  onLabelPress,
  onAddSet,
  onMenu,
  onUnitChange,
}: {
  entry: WorkoutExerciseFull;
  /** This exercise's unit; can differ from the app-wide one (e.g. a kg-only machine). */
  unit: WeightUnit;
  onUnitChange: (weId: string, unit: WeightUnit) => void;
  previous: SetData[];
  onPatch: (setId: string, patch: Parameters<ReturnType<typeof useActiveWorkout>['patchSet']>[1]) => void;
  onToggle: (setId: string) => void;
  onLabelPress: (setId: string) => void;
  onAddSet: (weId: string) => Promise<void>;
  onMenu: () => void;
}) {
  const { c } = useTheme();
  const ex = entry.exercise;
  const labels = setLabels(entry.sets.map((s) => s.type));
  const prevAligned = alignPrevious(entry.sets, previous);
  const perSide = isUnilateral(ex);
  const hasWeight = ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps';
  const otherUnit: WeightUnit = unit === 'kg' ? 'lb' : 'kg';
  const columns =
    ex.log_type === 'duration'
      ? ['Time']
      : ex.log_type === 'distance_duration'
        ? [distanceUnitFor(unit), 'Time']
        : [
            ex.load_type === 'assisted' ? 'Assist' : ex.log_type === 'bodyweight_reps' || ex.load_type === 'bodyweight_plus' ? `+${unit}` : unit,
            ...(perSide ? ['Left', 'Right'] : ['Reps']),
          ];

  return (
    <Card style={{ gap: space.xs }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T variant="title" numberOfLines={2}>
            {ex.name}
          </T>
          <T variant="small" muted>
            {MUSCLE_LABEL[ex.primary_muscle] ?? ex.primary_muscle} · {EQUIPMENT_LABEL[ex.equipment] ?? ex.equipment}
            {perSide ? ' · each side' : ''}
          </T>
        </View>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={`${ex.name} options`} style={styles.iconBtn}>
          <T variant="title">⋯</T>
        </Pressable>
      </Row>
      {ex.setup_note ? (
        <View style={[styles.note, { backgroundColor: c.surfaceAlt }]}>
          <T variant="small">⚙ {ex.setup_note}</T>
        </View>
      ) : null}
      {entry.we.notes ? (
        <T variant="small" muted>
          📝 {entry.we.notes}
        </T>
      ) : null}

      <View style={styles.colHeader}>
        <T variant="caption" muted style={{ width: COL.label, textAlign: 'center' }}>
          Set
        </T>
        <T variant="caption" muted style={{ flex: 1.3 }}>
          Previous
        </T>
        {columns.map((h, i) =>
          i === 0 && hasWeight ? (
            <Pressable
              key={h + i}
              onPress={() => onUnitChange(entry.we.id, otherUnit)}
              accessibilityRole="button"
              accessibilityLabel={`Weight in ${unit}. Switch ${ex.name} to ${otherUnit}`}
              testID="unit-toggle"
              hitSlop={8}
              style={[styles.unitToggle, { flex: 1, backgroundColor: c.surfaceAlt }]}
            >
              <T variant="caption" weight="700" color={c.accent}>
                {h} ⇄
              </T>
            </Pressable>
          ) : (
            <T key={h + i} variant="caption" muted style={{ flex: perSide && i > 0 ? 0.9 : 1, textAlign: 'center' }}>
              {h}
            </T>
          ),
        )}
        <View style={{ width: COL.check }} />
      </View>

      {entry.sets.map((s, i) => (
        <SetRow
          key={s.id}
          label={labels[i]}
          set={s}
          exercise={ex}
          unit={unit}
          previous={prevAligned[i]}
          onPatch={onPatch}
          onToggle={onToggle}
          onLabelPress={onLabelPress}
        />
      ))}
      <Button title="+ Add set" variant="ghost" onPress={() => void onAddSet(entry.we.id)} testID="add-set" />
    </Card>
  );
});

const styles = StyleSheet.create({
  unitToggle: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, paddingVertical: 2 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 3 },
  colHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs },
  note: { borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: space.xs },
});
