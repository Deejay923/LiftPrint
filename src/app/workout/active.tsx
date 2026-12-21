import { router, Stack } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useSQLiteContext } from 'expo-sqlite';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { Icon } from '@/components/Icon';
import { EquipmentChip } from '@/components/EquipmentChip';
import { PrLine } from '@/components/PrLine';
import { RepRangeSheet } from '@/components/RepRangeSheet';
import { SchemePickerSheet } from '@/components/SchemePickerSheet';
import { RestBar } from '@/components/RestBar';
import { COL, SetRow, STRIPE } from '@/components/SetRow';
import { ActionSheet, PromptSheet, type SheetOption } from '@/components/Sheet';
import { setTypeOptions } from '@/components/setMenu';
import { Button, Card, EmptyState, Row, T } from '@/components/ui';
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '@/data/exercises';
import { workoutShape } from '@/db/routines';
import { listSchemes } from '@/db/schemes';
import type { SetRow as SetData, WorkoutExerciseFull } from '@/db/workouts';
import { useHoldScroll } from '@/hooks/useHoldScroll';
import { useNow } from '@/hooks/useNow';
import { formatDuration } from '@/lib/dates';
import { carryColumns, hasReps, isCompound, isUnilateral } from '@/lib/exercise';
import { isEmptySet } from '@/lib/load';
import { firstTimeGuidance } from '@/lib/guidance';
import { photoUri } from '@/lib/photos';
import { alignPrevious } from '@/lib/previous';
import { bumpedWeight, failureFeedback, isFirstFailure, progressionFor } from '@/lib/progression';
import { describeHit, type PrHit } from '@/lib/prs';
import { describeSets, FAILURE_CAUTION_SLUGS, failureWindow, guidedLine, timedKind, type Scheme } from '@/lib/schemes';
import { setLabels } from '@/lib/setFormat';
import {
  displayWeight,
  distanceUnitFor,
  exerciseUnit,
  formatNumber,
  makeStoredWeight,
  parseDecimal,
  type WeightUnit,
} from '@/lib/units';
import { warmupRamp } from '@/lib/warmup';
import { NoActiveWorkoutError, useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { finishResult } from '@/state/finishResult';
import { useSettings } from '@/state/SettingsContext';
import { radius, space, useTheme } from '@/theme';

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
    const onBar = entry.exercise.equipment === 'barbell' || entry.exercise.equipment === 'smith';
    const bar = onBar ? settings.barWeight[unit] : null;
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

/** The rep range of the first working set that has one (unticked first). */
function firstRange(entry: WorkoutExerciseFull | null): { min: number; max: number } | null {
  if (!entry) return null;
  const work = entry.sets.filter((s) => s.type === 'working' && s.target_rep_min != null && s.target_rep_max != null);
  const s = work.find((x) => !x.completed) ?? work[0];
  return s ? { min: s.target_rep_min!, max: s.target_rep_max! } : null;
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
  prs,
  unit,
  previous,
  onPatch,
  onToggle,
  onLabelPress,
  onAddSet,
  onRemoveSet,
  showSetTip,
  onMenu,
  onUnitChange,
  schemeName,
  onScheme,
  onEquipment,
  onWarmups,
  guided,
  plates,
  caution,
  onDismissCaution,
}: {
  entry: WorkoutExerciseFull;
  /** Records broken in this workout, by set id. */
  prs: Map<string, PrHit[]>;
  /** This exercise's unit; can differ from the app-wide one (e.g. a kg-only machine). */
  unit: WeightUnit;
  onUnitChange: (weId: string, unit: WeightUnit) => void;
  previous: SetData[];
  onPatch: (setId: string, patch: Parameters<ReturnType<typeof useActiveWorkout>['patchSet']>[1]) => void;
  onToggle: (setId: string) => void;
  onLabelPress: (setId: string) => void;
  onAddSet: (weId: string) => Promise<void>;
  onRemoveSet: (setId: string) => Promise<void>;
  /** First exercise only, until the set menu has been used once. */
  showSetTip: boolean;
  onMenu: () => void;
  schemeName: string | null;
  onScheme: () => void;
  onEquipment: (exerciseId: string) => void;
  onWarmups: () => void;
  guided: boolean;
  plates: { bar: Record<WeightUnit, number>; plates: Record<WeightUnit, number[]> };
  /** Show the "to failure on this lift needs safeties" note. */
  caution: boolean;
  onDismissCaution: () => void;
}) {
  const { c } = useTheme();
  const ex = entry.exercise;
  const labels = setLabels(entry.sets.map((s) => ({ type: s.type, to_failure: s.target_to_failure, rep_max: s.target_rep_max })));
  const prevAligned = alignPrevious(entry.sets, previous);
  const perSide = isUnilateral(ex);
  const window = failureWindow(ex);
  const hint = progressionFor(ex, previous, firstRange(entry), unit, window);
  const guide = guided ? guidedLine(entry.sets, window, timedKind(ex)) : null;
  const anyFailure = entry.sets.some((s) => s.target_to_failure && !s.completed);
  const nothingDone = !entry.sets.some((s) => s.completed);
  // Never logged: say how to find a starting weight (no made-up numbers). It stays until the first
  // tick, not the first keystroke: hiding it mid-typing shifts the row and the field loses a digit.
  const firstTime =
    previous.length === 0 && nothingDone
      ? firstTimeGuidance({ log_type: ex.log_type, load_type: ex.load_type, equipment: ex.equipment, compound: isCompound(ex) }, firstRange(entry))
      : null;
  // A file check: once per photo name, not on every keystroke in this card.
  const photo = useMemo(() => photoUri(ex.photo_uri), [ex.photo_uri]);
  const openPage = () => router.push({ pathname: '/exercise/[id]', params: { id: ex.id } });
  const offerWarmups =
    isCompound(ex) && ex.log_type === 'weight_reps' && nothingDone && !entry.sets.some((s) => s.type === 'warmup');
  const lastOpen = [...entry.sets].reverse().find((s) => !s.completed);
  const barbell = ex.equipment === 'barbell' || ex.equipment === 'smith';
  // Plate-loaded machines show plates per side too, with no bar.
  const usesPlates = (barbell || ex.equipment === 'plate_loaded') && ex.log_type === 'weight_reps';
  const bar = ex.equipment === 'plate_loaded' ? 0 : plates.bar[unit];
  const plateList = plates.plates[unit];
  // Stable, so SetRow's memo still skips rows that didn't change.
  const plateSetup = useMemo(() => (usesPlates ? { bar, plates: plateList } : undefined), [usesPlates, bar, plateList]);
  const hasWeight = ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps' || ex.log_type === 'weight_duration';
  const otherUnit: WeightUnit = unit === 'kg' ? 'lb' : 'kg';
  const rpeEnabled = useSettings().settings.rpeEnabled;
  const columns =
    ex.log_type === 'duration'
      ? ['Time']
      : ex.log_type === 'weight_duration'
        ? [unit, ...carryColumns(ex, unit)]
      : ex.log_type === 'distance_duration'
        ? [distanceUnitFor(unit), 'Time']
        : [
            ex.load_type === 'assisted' ? 'Assist' : ex.log_type === 'bodyweight_reps' || ex.load_type === 'bodyweight_plus' ? `+${unit}` : unit,
            ...(perSide ? ['Left', 'Right'] : ['Reps']),
          ];

  return (
    <Card style={{ gap: space.xs }}>
      <Row style={{ justifyContent: 'space-between' }}>
        {photo ? (
          <Pressable onPress={openPage} accessibilityRole="button" accessibilityLabel={`Your photo of ${ex.name}`}>
            <Image source={{ uri: photo }} style={[styles.thumb, { backgroundColor: c.surfaceAlt }]} testID="exercise-thumb" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Pressable onPress={openPage} accessibilityRole="link" accessibilityLabel={ex.name} accessibilityHint="Opens how to, history and records" testID="exercise-name">
            <T variant="title" numberOfLines={2}>
              {ex.name}
            </T>
          </Pressable>
          <T variant="small" muted>
            {MUSCLE_LABEL[ex.primary_muscle] ?? ex.primary_muscle} · {EQUIPMENT_LABEL[ex.equipment] ?? ex.equipment}
            {perSide ? ' · each side' : ''}
          </T>
          <Row gap={space.sm} style={{ flexWrap: 'wrap' }}>
            <EquipmentChip exerciseId={ex.id} onChange={onEquipment} />
            {hasWeight ? (
              <Pressable onPress={onScheme} accessibilityRole="button" accessibilityLabel="Change scheme" testID="scheme-label" hitSlop={6}>
                <T variant="small" muted>
                  {schemeName ??
                    describeSets(
                      entry.sets
                        .filter((s) => s.type !== 'warmup')
                        .map((s) => ({ type: s.type, rep_min: s.target_rep_min, rep_max: s.target_rep_max, to_failure: Boolean(s.target_to_failure), rest_after_s: s.rest_after_s })),
                    )}{' '}
                  ▾
                </T>
              </Pressable>
            ) : null}
          </Row>
        </View>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={`${ex.name} options`} style={styles.iconBtn}>
          <T variant="title">⋯</T>
        </Pressable>
      </Row>
      {hint ? (
        <ProgressionHint hint={hint} entry={entry} prevAligned={prevAligned} onPatch={onPatch} />
      ) : null}
      {firstTime ? (
        <T variant="small" muted testID="first-time-guidance">
          💡 {firstTime}
        </T>
      ) : null}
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
      {caution && anyFailure ? (
        <View style={[styles.hint, { backgroundColor: c.surfaceAlt }]} testID="failure-caution">
          <T variant="small" style={{ flex: 1 }}>
            ⚠ Going to failure on {ex.name}: use safety pins or a spotter.
          </T>
          <Button title="Got it" variant="ghost" onPress={onDismissCaution} />
        </View>
      ) : null}
      {perSide && ex.weaker_side && nothingDone ? (
        <T variant="small" muted>
          Start with your {ex.weaker_side === 'L' ? 'left' : 'right'} (weaker) side, and match its reps on the other.
        </T>
      ) : null}
      {guide ? (
        <T variant="small" weight="600" color={c.accentInk} testID="guided-line">
          {guide}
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
              <T variant="caption" weight="700" color={c.accentInk}>
                {h} ⇄
              </T>
            </Pressable>
          ) : (
            <T key={h + i} variant="caption" muted style={{ flex: perSide && i > 0 ? 0.9 : 1, textAlign: 'center' }}>
              {h}
            </T>
          ),
        )}
        {hasReps(ex) ? (
          <T variant="caption" muted style={{ width: COL.fail, textAlign: 'center' }}>
            Fail
          </T>
        ) : null}
        <View style={{ width: COL.check }} />
      </View>

      {showSetTip ? (
        <T variant="caption" muted testID="set-menu-tip">
          Tip: tap a set number (1 ▾) to change its type or delete it. W = warm-up, D = drop set, RP = rest-pause,
          M = myo-reps mini-set. Tap F on a set if you went to failure.
        </T>
      ) : null}
      {entry.sets.map((s, i) => {
        const fb = guided ? failureFeedback(s, window, isFirstFailure(entry.sets, i)) : null;
        const pr = prs.get(s.id);
        return (
          <View key={s.id}>
            <SetRow
              label={labels[i]}
              set={s}
              exercise={ex}
              unit={unit}
              previous={prevAligned[i]}
              plates={plateSetup}
              rpeEnabled={rpeEnabled}
              onPatch={onPatch}
              onToggle={onToggle}
              onLabelPress={onLabelPress}
            />
            {pr ? (
              <PrLine indent={COL.label + space.xs} text={`${describeHit(pr[0], unit)}${pr.length > 1 ? ` +${pr.length - 1} more` : ''}`} />
            ) : null}
            {fb ? (
              <T variant="caption" color={fb.kind === 'in' ? c.success : c.warning} style={{ paddingLeft: COL.label + space.xs }} testID="failure-feedback">
                {fb.message}
              </T>
            ) : null}
          </View>
        );
      })}
      <Row style={{ justifyContent: 'center' }}>
        <Button title="+ Add set" variant="ghost" onPress={() => void onAddSet(entry.we.id)} testID="add-set" />
        <Button
          title="− Remove set"
          variant="ghost"
          disabled={!lastOpen}
          onPress={() => lastOpen && void onRemoveSet(lastOpen.id)}
          accessibilityLabel="Remove the last set not yet ticked"
          testID="remove-set"
        />
      </Row>
      {offerWarmups ? <Button title="+ Warm-up sets" variant="ghost" onPress={onWarmups} testID="add-warmups" /> : null}
    </Card>
  );
});

/**
 * One line of double-progression advice under the exercise name. After "add weight" the working
 * sets are already pre-filled heavier; "Keep" puts last time's weight back (and "Add" re-applies it).
 */
function ProgressionHint({
  hint,
  entry,
  prevAligned,
  onPatch,
}: {
  hint: NonNullable<ReturnType<typeof progressionFor>>;
  entry: WorkoutExerciseFull;
  prevAligned: (SetData | undefined)[];
  onPatch: (setId: string, patch: Parameters<ReturnType<typeof useActiveWorkout>['patchSet']>[1]) => void;
}) {
  const { c } = useTheme();
  const { unit, increment, lastWeight } = hint;
  const load = entry.exercise.load_type;
  const open = entry.sets
    .map((s, i) => ({ s, p: prevAligned[i] }))
    .filter((x): x is { s: SetData; p: SetData } => x.s.type === 'working' && !x.s.completed && x.p != null);
  const shown = (w: { weight_kg: number | null; weight_input: number | null; input_unit: WeightUnit | null }) => displayWeight(w, unit);
  const bumped = open.some(({ s, p }) => bumpedWeight(p, load, unit) === shown(s));
  const atLast = open.length > 0 && open.every(({ s, p }) => shown(s) === shown(p));

  const restore = () => {
    for (const { s, p } of open) {
      onPatch(s.id, {
        weight_kg: p.weight_kg,
        weight_input: p.weight_input,
        input_unit: p.input_unit,
        right_weight_kg: p.right_weight_kg,
        right_weight_input: p.right_weight_input,
      });
    }
  };
  const bump = () => {
    for (const { s, p } of open) {
      const next = bumpedWeight(p, load, unit);
      if (next == null) continue;
      // Per-side sets bump the right side too, the same as the pre-fill in insertExercise.
      const right =
        p.right_weight_kg != null
          ? bumpedWeight({ weight_kg: p.right_weight_kg, weight_input: p.right_weight_input, input_unit: p.input_unit }, load, unit)
          : null;
      onPatch(s.id, {
        ...makeStoredWeight(next, unit),
        ...(right != null ? { right_weight_kg: makeStoredWeight(right, unit).weight_kg, right_weight_input: right } : {}),
      });
    }
  };

  const action =
    hint.kind !== 'add_weight' || lastWeight == null
      ? null
      : bumped
        ? { title: `Keep ${formatNumber(lastWeight)} ${unit}`, onPress: restore }
        : atLast
          ? { title: `${load === 'assisted' ? '−' : '+'}${formatNumber(increment)} ${unit}`, onPress: bump }
          : null;

  return (
    <View style={[styles.hint, { backgroundColor: hint.kind === 'add_weight' ? c.highlightSoft : c.surfaceAlt }]} testID="progression-hint">
      <T variant="small" style={{ flex: 1 }} color={hint.kind === 'stay' ? c.textMuted : c.text}>
        {hint.message}
      </T>
      {action ? <Button title={action.title} variant="ghost" onPress={action.onPress} testID="progression-action" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.sm, paddingLeft: space.sm, minHeight: 36 },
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
  colHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs, paddingLeft: STRIPE },
  note: { borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: space.xs },
  thumb: { width: 48, height: 48, borderRadius: radius.sm },
});
