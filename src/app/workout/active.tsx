import { router, Stack } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { Icon } from '@/components/Icon';
import { RepRangeSheet } from '@/components/RepRangeSheet';
import { SchemePickerSheet } from '@/components/SchemePickerSheet';
import { RestBar } from '@/components/RestBar';
import { ActionSheet, PromptSheet, type SheetOption } from '@/components/Sheet';
import { setTypeOptions } from '@/components/setMenu';
import { Button, EmptyState, T } from '@/components/ui';
import { workoutShape } from '@/db/routines';
import { listSchemes } from '@/db/schemes';
import type { WorkoutExerciseFull } from '@/db/workouts';
import { useHoldScroll } from '@/hooks/useHoldScroll';
import { useNow } from '@/hooks/useNow';
import { useSiblingHints } from '@/hooks/useSiblingHints';
import { formatDuration } from '@/lib/dates';
import { hasBar, isUnilateral } from '@/lib/exercise';
import { isEmptySet } from '@/lib/load';
import { FAILURE_CAUTION_SLUGS, type Scheme } from '@/lib/schemes';
import { displayWeight, exerciseUnit, makeStoredWeight, parseDecimal, type WeightUnit } from '@/lib/units';
import { warmupRamp } from '@/lib/warmup';
import { NoActiveWorkoutError, useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { finishResult } from '@/state/finishResult';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';
import { ExerciseCard, firstRange } from '@/components/ExerciseCard';

type Prompt =
  | { kind: 'rename' }
  | { kind: 'notes'; weId: string; initial: string }
  | { kind: 'setup'; exerciseId: string; name: string; initial: string };

export default function ActiveWorkout() {
  useKeepAwake();
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings, update } = useSettings();
  const aw = useActiveWorkout();
  const scroll = useHoldScroll();
  const [setMenuId, setSetMenuId] = useState<string | null>(null);
  const [exMenu, setExMenu] = useState<{ entry: WorkoutExerciseFull; index: number } | null>(null);
  const [workoutMenu, setWorkoutMenu] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [rangeFor, setRangeFor] = useState<WorkoutExerciseFull | null>(null);
  const [schemeFor, setSchemeFor] = useState<WorkoutExerciseFull | null>(null);
  const [sideFor, setSideFor] = useState<WorkoutExerciseFull | null>(null);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  /** Between Finish and the summary screen: hides the "no workout" state for that moment. */
  const [finishing, setFinishing] = useState(false);
  const now = useNow(1000, aw.full != null);
  // Until previous has loaded for an exercise, don't call it history-less (no hint flash).
  const siblingHints = useSiblingHints(
    (aw.full?.exercises ?? []).map((e) => ({ exercise: e.exercise, hasOwnHistory: aw.previous[e.exercise.id] === undefined || aw.previous[e.exercise.id].length > 0 })),
    settings.unit,
  );

  // Names for the scheme labels; refreshed when the picker closes (a scheme may have been added).
  useEffect(() => {
    if (schemeFor == null) void listSchemes(db).then(setSchemes);
  }, [db, schemeFor]);

  // Stable across renders, so typing in one set doesn't redraw every row.
  const tipSeen = settings.setMenuTipSeen;
  const onLabelPress = useCallback(
    (setId: string) => {
      setSetMenuId(setId);
      if (!tipSeen) void update({ setMenuTipSeen: true });
    },
    [tipSeen, update],
  );

  const removeSet = (setId: string) => {
    scroll.hold();
    return aw.deleteSet(setId);
  };

  if (finishing) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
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
    const all = exercises.flatMap((e) => e.sets);
    // Matches finishWorkout: typed reps, time or distance count, ticked or not.
    const unticked = all.filter((s) => !s.completed);
    const typed = unticked.filter((s) => !isEmptySet(s)).length;
    const blank = unticked.length - typed;
    if (blank === all.length) {
      Dialog.alert('Nothing logged yet', 'Type your reps or tick a set with ✓. Discard this workout instead?', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: discardNow },
      ]);
      return;
    }
    const notes = [
      typed > 0 ? `${typed} ${typed === 1 ? "set you didn't tick has" : "sets you didn't tick have"} numbers in ${typed === 1 ? 'it' : 'them'} and will be saved.` : '',
      blank > 0 ? `${blank} blank ${blank === 1 ? 'set' : 'sets'} will be removed.` : '',
    ].filter(Boolean);
    Dialog.alert(
      'Finish workout?',
      notes.join(' ') || undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Finish',
          onPress: async () => {
            // The routine card on the summary compares what the user set up (sets added or
            // deleted, exercises added or removed), not what got logged, so skipping a set at
            // the gym doesn't nag. Blank sets are gone after Finish, so take the shape now.
            setFinishing(true);
            try {
              if (workout.routine_id) finishResult.set(workout.id, await workoutShape(db, workout.id));
              await aw.finish();
            } catch (e) {
              setFinishing(false);
              Dialog.alert("Couldn't finish the workout", e instanceof Error ? e.message : String(e));
              return;
            }
            router.replace({ pathname: '/workout/[id]', params: { id: workout.id, summary: '1' } });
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
    const opts = setTypeOptions(set, entry.exercise, (p) => aw.patchSet(set.id, p));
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
    opts.push({ label: 'Delete set', destructive: true, onPress: () => void removeSet(set.id) });
    return opts;
  };

  /** Runs a change to the workout, showing a dialog instead of failing silently. */
  const run = (action: Promise<unknown>, what: string) =>
    void action.catch((e: unknown) => {
      const ended = e instanceof NoActiveWorkoutError;
      Dialog.alert(ended ? 'No workout in progress' : `Couldn't ${what}`, e instanceof Error ? e.message : String(e));
    });

  /** Warm-up ramp from the first working set's weight, in that exercise's unit. */
  const addWarmups = (entry: WorkoutExerciseFull) => {
    const unit = exerciseUnit(entry.sets, aw.previous[entry.exercise.id] ?? [], settings.unit);
    const first = entry.sets.find((s) => s.type === 'working');
    const working = first ? displayWeight(first, unit) : null;
    if (!working) return Dialog.alert('Enter a working weight first', 'Warm-ups are worked out from the weight of your first working set.');
    const bar = hasBar(entry.exercise) ? settings.barWeight[unit] : null;
    const steps = warmupRamp(working, unit, bar);
    if (steps.length === 0) return Dialog.alert('No warm-up needed', 'That weight is light enough to start with.');
    run(aw.addWarmups(entry.we.id, steps, unit), 'add warm-up sets');
  };

  const exMenuOptions = (): SheetOption[] => {
    if (!exMenu) return [];
    const { entry, index } = exMenu;
    const ex = entry.exercise;
    const opts: SheetOption[] = [
      { label: 'How to, history & records', onPress: () => router.push({ pathname: '/exercise/[id]', params: { id: ex.id } }) },
      { label: entry.we.notes ? 'Edit note' : 'Add note for today', onPress: () => setPrompt({ kind: 'notes', weId: entry.we.id, initial: entry.we.notes ?? '' }) },
      {
        label: ex.setup_note ? 'Edit machine setup' : 'Add machine setup (seat, pin…)',
        onPress: () => setPrompt({ kind: 'setup', exerciseId: ex.id, name: ex.name, initial: ex.setup_note ?? '' }),
      },
    ];
    opts.push({
      label: 'Replace exercise',
      onPress: () => router.push(`/exercise/picker?replace=${entry.we.id}&similar=${encodeURIComponent(ex.id)}`),
    });
    if (ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps') {
      opts.push({ label: 'Set scheme…', onPress: () => setSchemeFor(entry) });
      opts.push({ label: 'Rep range…', onPress: () => setRangeFor(entry) });
      opts.push({ label: 'Add warm-up sets', onPress: () => addWarmups(entry) });
      if (isUnilateral(ex)) opts.push({ label: 'Weaker side…', onPress: () => setSideFor(entry) });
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
          <Pressable onPress={() => run(aw.startRest(), 'start the rest timer')} accessibilityRole="button" accessibilityLabel="Start rest timer" testID="start-rest" style={styles.iconBtn}>
            <Icon name="timer" size={22} color={c.text} />
          </Pressable>
          <Pressable onPress={() => setWorkoutMenu(true)} accessibilityRole="button" accessibilityLabel="Workout options" style={styles.iconBtn}>
            <T variant="title">⋯</T>
          </Pressable>
          <Button title="Finish" onPress={finish} testID="finish-workout" />
        </View>

        <ScrollView {...scroll.scrollProps} contentContainerStyle={[styles.content, { minHeight: scroll.minHeight }]} keyboardShouldPersistTaps="handled">
          {exercises.length === 0 ? (
            <EmptyState title="Add your first exercise" message="Search the library or create your own." />
          ) : null}
          {exercises.map((entry, index) => (
            <ExerciseCard
              key={entry.we.id}
              entry={entry}
              prs={aw.prs}
              unit={exerciseUnit(entry.sets, aw.previous[entry.exercise.id] ?? [], settings.unit)}
              previous={aw.previous[entry.exercise.id] ?? []}
              onUnitChange={aw.setExerciseUnit}
              onPatch={aw.editSet}
              onToggle={aw.toggleSet}
              onLabelPress={onLabelPress}
              onAddSet={aw.addSet}
              onRemoveSet={removeSet}
              showSetTip={index === 0 && !settings.setMenuTipSeen}
              onMenu={() => setExMenu({ entry, index })}
              schemeName={schemes.find((x) => x.id === entry.we.scheme_id)?.name ?? null}
              onScheme={() => setSchemeFor(entry)}
              siblingHint={siblingHints[entry.exercise.id] ?? null}
              onEquipment={(id) => run(aw.replaceExercise(entry.we.id, id), 'change the equipment')}
              onWarmups={() => addWarmups(entry)}
              guided={settings.guidedMode}
              plates={{ bar: settings.barWeight, plates: settings.plates }}
              caution={FAILURE_CAUTION_SLUGS.has(entry.exercise.id.replace(/^seed:/, '')) && !settings.dismissedCautions.includes(entry.exercise.id)}
              onDismissCaution={() => update({ dismissedCautions: [...settings.dismissedCautions, entry.exercise.id] })}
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
      <SchemePickerSheet
        visible={schemeFor != null}
        title={`Scheme · ${schemeFor?.exercise.name ?? ''}`}
        currentId={schemeFor?.we.scheme_id}
        alwaysLabel={schemeFor ? `Always use for ${schemeFor.exercise.name}` : undefined}
        onPick={(scheme, always) => {
          if (!schemeFor) return;
          run(aw.changeScheme(schemeFor.we.id, scheme.id, always), 'change the scheme');
        }}
        onClose={() => setSchemeFor(null)}
      />
      <ActionSheet
        visible={sideFor != null}
        title="Weaker side"
        options={(
          [
            ['No weaker side', null],
            ['Left', 'L'],
            ['Right', 'R'],
          ] as const
        ).map(([label, v]) => ({
          label,
          selected: (sideFor?.exercise.weaker_side ?? null) === v,
          onPress: () => sideFor && void aw.updatePrefs(sideFor.exercise.id, { weaker_side: v }),
        }))}
        onClose={() => setSideFor(null)}
      />
      <RepRangeSheet
        visible={rangeFor != null}
        title={`Rep range · ${rangeFor?.exercise.name ?? ''}`}
        note="Changes the sets you haven't ticked yet."
        min={firstRange(rangeFor)?.min ?? settings.repMin}
        max={firstRange(rangeFor)?.max ?? settings.repMax}
        onChange={(min, max) => {
          if (!rangeFor) return;
          void aw.setRepRange(rangeFor.we.id, min, max);
          setRangeFor((r) =>
            r ? { ...r, sets: r.sets.map((s) => (s.type === 'working' && !s.completed ? { ...s, target_rep_min: min, target_rep_max: max } : s)) } : r,
          );
        }}
        onClose={() => setRangeFor(null)}
      />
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

const styles = StyleSheet.create({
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
});
