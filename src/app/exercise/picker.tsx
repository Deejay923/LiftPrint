import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { ExerciseFilterBar, FilterChip as Chip, MovementListRow, PreviewButton, useExerciseFilter, type MovementRow } from '@/components/ExerciseFilters';
import { ExercisePreviewSheet } from '@/components/ExercisePreviewSheet';
import { draftProblem, DuplicateWayNotice, MovementJoinEditor, wayFromDraft, type WayDraft } from '@/components/MovementJoin';
import { Button, Field, Row, Segmented, T } from '@/components/ui';
import { WayChooser } from '@/components/WayChooser';
import { EQUIPMENT_LABEL, MUSCLE_LABEL, SEED_EXERCISES, seedExerciseId, type Equipment, type Muscle } from '@/data/exercises';
import { createCustomExercise, listExercises, loadLastDone, WayError, type ExerciseRow } from '@/db/exercises';
import type { LoadType, LogType } from '@/db/types';
import { isUnilateral } from '@/lib/exercise';
import { similarExercises } from '@/lib/similar';
import { NoActiveWorkoutError, useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { useMovementView, useRefreshMovements } from '@/state/MovementsContext';
import { pickerResult } from '@/state/pickerResult';
import { radius, space, touch, useTheme } from '@/theme';

export default function ExercisePicker() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const aw = useActiveWorkout();
  const view = useMovementView();
  const refreshMovements = useRefreshMovements();
  /**
   * for=routine | edit: hand the selection to the routine builder or a past workout's edit
   * screen instead of the workout in progress.
   * replace=<key>: pick exactly one exercise to swap in for the routine item or workout exercise.
   */
  const { for: target, replace, similar } = useLocalSearchParams<{ for?: string; replace?: string; similar?: string }>();
  const [all, setAll] = useState<ExerciseRow[]>([]);
  const [lastDone, setLastDone] = useState<ReadonlyMap<string, number>>(new Map());
  const filter = useExerciseFilter(all, lastDone);
  const { query, setQuery, group } = filter;
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<ExerciseRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState(false);
  const [chooser, setChooser] = useState<MovementRow | null>(null);

  // Once per focus, not per keystroke: what was last done decides each movement's quick-add.
  useFocusEffect(
    useCallback(() => {
      void loadLastDone(db).then(setLastDone);
    }, [db]),
  );

  const load = () => listExercises(db).then(setAll);
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  /** Replace mode, before any search or filter: the closest swaps for the exercise going out. */
  const suggestions = useMemo(() => {
    if (!replace || !similar || query.trim() || group) return [];
    const original = all.find((e) => e.id === similar);
    return original ? similarExercises(original, all, 6, view) : [];
  }, [all, group, query, replace, similar, view]);
  const original = similar ? all.find((e) => e.id === similar) : undefined;

  const toggle = (id: string) => {
    if (replace) return void pickReplacement(id);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  /** Replace mode: one tap picks. Sets, position and notes stay; only the exercise changes. */
  const pickReplacement = async (id: string) => {
    if (adding) return;
    if (target === 'routine' || target === 'edit') {
      pickerResult.set(target, [id], replace);
      router.back();
      return;
    }
    setAdding(true);
    try {
      await aw.replaceExercise(replace!, id);
      router.back();
    } catch (e) {
      const ended = e instanceof NoActiveWorkoutError;
      Dialog.alert(
        ended ? 'No workout in progress' : "Couldn't replace the exercise",
        e instanceof Error ? e.message : String(e),
        ended ? [{ text: 'OK', onPress: () => router.back() }] : undefined,
      );
    } finally {
      setAdding(false);
    }
  };

  const add = async () => {
    if (adding) return;
    if (target === 'routine' || target === 'edit') {
      pickerResult.set(target, selected);
      router.back();
      return;
    }
    setAdding(true);
    try {
      await aw.addExercises(selected);
      router.back();
    } catch (e) {
      const ended = e instanceof NoActiveWorkoutError;
      Dialog.alert(
        ended ? 'No workout in progress' : "Couldn't add exercises",
        e instanceof Error ? e.message : String(e),
        ended ? [{ text: 'OK', onPress: () => router.back() }] : undefined,
      );
    } finally {
      setAdding(false);
    }
  };

  const renderRow = (item: ExerciseRow) => {
    const order = selected.indexOf(item.id);
    return (
      <Pressable
        onPress={() => toggle(item.id)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: order >= 0 }}
        accessibilityLabel={item.name}
        style={({ pressed }) => [
          styles.item,
          { borderBottomColor: c.border, backgroundColor: order >= 0 ? c.accentSoft : pressed ? c.surfaceAlt : 'transparent' },
        ]}
      >
        <View style={{ flex: 1 }}>
          <T weight="500">{item.name}</T>
          <T variant="small" muted>
            {MUSCLE_LABEL[item.primary_muscle] ?? item.primary_muscle} · {EQUIPMENT_LABEL[item.equipment] ?? item.equipment}
            {isUnilateral(item) ? ' · one side at a time' : ''}
            {item.is_custom ? ' · custom' : ''}
          </T>
        </View>
        {order >= 0 ? (
          <View style={[styles.badge, { backgroundColor: c.accent }]}>
            <T variant="small" weight="700" color={c.accentText}>
              {order + 1}
            </T>
          </View>
        ) : null}
        <PreviewButton name={item.name} onPress={() => setPreview(item)} />
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* Android is edge-to-edge, so without this the Add button sits behind the keyboard. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={styles.top}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Button title="Cancel" variant="ghost" onPress={() => router.back()} />
            <T variant="title">{replace ? 'Replace exercise' : 'Add exercises'}</T>
            <Button title="New" variant="ghost" onPress={() => setCreating(true)} accessibilityLabel="Create custom exercise" />
          </Row>
          <ExerciseFilterBar {...filter} />
        </View>

        <FlatList
          data={filter.rows}
          keyExtractor={(r) => (r.kind === 'movement' ? `m:${r.id}` : r.exercise.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl * 3 }}
          ListEmptyComponent={
            <View style={{ paddingVertical: space.xl, gap: space.md, alignItems: 'center' }}>
              <T muted center>
                No match for “{query}”.
              </T>
              <Button title="Create it as a custom exercise" variant="secondary" onPress={() => setCreating(true)} />
            </View>
          }
          ListHeaderComponent={
            suggestions.length ? (
              <View testID="similar-exercises">
                <T variant="small" muted weight="600" style={{ paddingTop: space.sm }}>
                  Similar to {original?.name}
                </T>
                {suggestions.map((item) => (
                  <View key={item.id}>{renderRow(item)}</View>
                ))}
                <T variant="small" muted weight="600" style={{ paddingTop: space.md }}>
                  All exercises
                </T>
              </View>
            ) : undefined
          }
          renderItem={({ item: row }) =>
            row.kind === 'movement' ? (
              <MovementListRow
                row={row}
                onOpen={() => setChooser(row)}
                onQuickAdd={() => toggle(row.last!.id)}
                quickAddSelected={!replace && selected.includes(row.last?.id ?? '')}
              />
            ) : (
              renderRow(row.exercise)
            )
          }
        />

        {selected.length > 0 ? (
          <View style={[styles.footer, { backgroundColor: c.bg, borderTopColor: c.border }]}>
            <Button
              title={`Add ${selected.length} ${selected.length === 1 ? 'exercise' : 'exercises'}`}
              large
              onPress={add}
              loading={adding}
              testID="add-selected"
            />
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <WayChooser
        visible={chooser != null}
        wayIds={chooser?.ways.map((w) => w.id) ?? []}
        preset={chooser?.preset}
        lastDone={lastDone}
        actionLabel={replace ? 'Replace' : 'Add'}
        onChoose={(id) => {
          if (replace) void pickReplacement(id);
          else setSelected((s) => (s.includes(id) ? s : [...s, id]));
        }}
        onClose={() => setChooser(null)}
      />

      <ExercisePreviewSheet
        exercise={preview}
        actionLabel={replace ? 'Replace with this' : preview && selected.includes(preview.id) ? undefined : 'Add'}
        onAction={() => {
          const id = preview!.id;
          setPreview(null);
          if (replace) void pickReplacement(id);
          else setSelected((s) => (s.includes(id) ? s : [...s, id]));
        }}
        onOpenPage={() => {
          const id = preview!.id;
          setPreview(null);
          router.push({ pathname: '/exercise/[id]', params: { id } });
        }}
        onClose={() => setPreview(null)}
      />

      <CustomExerciseForm
        visible={creating}
        initialName={query}
        useLabel={replace ? 'Replace with' : 'Add'}
        onClose={() => setCreating(false)}
        onCreate={async (input) => {
          const ex = await createCustomExercise(db, input);
          // A joined custom belongs in its movement's row: reload the view before the list.
          if (input.way) await refreshMovements();
          await load();
          setQuery('');
          if (replace) return void pickReplacement(ex.id);
          setSelected((s) => [...s, ex.id]);
        }}
        onUseExisting={(id) => {
          setCreating(false);
          setQuery('');
          if (replace) return void pickReplacement(id);
          setSelected((s) => (s.includes(id) ? s : [...s, id]));
        }}
      />
    </SafeAreaView>
  );
}

const MUSCLES = Object.keys(MUSCLE_LABEL) as Muscle[];
const EQUIPMENT = Object.keys(EQUIPMENT_LABEL) as Equipment[];

const EQUIPMENT_BY_AXIS: Record<string, Equipment> = {
  ...Object.fromEntries((Object.entries(EQUIPMENT_LABEL) as [Equipment, string][]).map(([k, v]) => [v.toLowerCase(), k])),
  'seated machine': 'machine',
  assisted: 'machine',
  weighted: 'bodyweight',
  'trap bar': 'barbell',
  't-bar': 'barbell',
  landmine: 'barbell',
  plate: 'other',
};
const SEED_EQUIPMENT = new Map<string, Equipment>(SEED_EXERCISES.map((e) => [seedExerciseId(e.slug), e.equipment]));

function inferFromDraft(
  view: ReturnType<typeof useMovementView>,
  draft: WayDraft,
): { equipment: Equipment | null; loadType: LoadType | null; oneSide: boolean | null } {
  const movement = view.movement(draft.movementId);
  if (!movement) return { equipment: null, loadType: null, oneSide: null };
  const sideVal = draft.values.arms || draft.values.legs;
  const oneSide =
    sideVal === 'One arm' || sideVal === 'One leg'
      ? true
      : sideVal === 'Both arms' || sideVal === 'Both legs'
        ? false
        : null;
  let equipment: Equipment | null = null;
  let loadType: LoadType | null = null;
  const eqVal = draft.values.equipment?.trim().toLowerCase();
  if (eqVal) {
    equipment = EQUIPMENT_BY_AXIS[eqVal] ?? null;
    if (eqVal === 'assisted') loadType = 'assisted';
  } else if (!movement.axes.some((a) => a.id === 'equipment')) {
    const seedEqs = new Set(movement.options.map((o) => SEED_EQUIPMENT.get(o.id)).filter((e): e is Equipment => e != null));
    if (seedEqs.size === 1) equipment = [...seedEqs][0];
  }
  return { equipment, loadType, oneSide };
}

function defaultLoadType(e: Equipment, isOneSide: boolean): LoadType {
  if (e === 'dumbbell' || e === 'kettlebell') return isOneSide ? 'total' : 'per_hand';
  if (e === 'bodyweight') return 'bodyweight_plus';
  return 'total';
}

const LOG_OPTIONS: { label: string; value: LogType }[] = [
  { label: 'Weight', value: 'weight_reps' },
  { label: 'Bodyweight', value: 'bodyweight_reps' },
  { label: 'Time', value: 'duration' },
  { label: 'Distance', value: 'distance_duration' },
  { label: 'Weight + time', value: 'weight_duration' },
];

const LOAD_HELP: Record<LoadType, string> = {
  total: 'The number you type is the whole weight (barbell, machine, cable, one dumbbell).',
  per_hand: 'You hold two: type the weight of one dumbbell or kettlebell.',
  bodyweight_plus: 'Your body weight plus anything you add (belt, vest). Leave blank for none.',
  assisted: 'The machine helps: type the assistance. Lower is harder.',
};

interface FormProps {
  visible: boolean;
  initialName: string;
  onClose: () => void;
  onCreate: (input: Parameters<typeof createCustomExercise>[1]) => Promise<void>;
  /** The way picked is already an exercise: use that one instead (the form closes). */
  onUseExisting: (exerciseId: string) => void;
  /** The duplicate notice's button: "Add" or "Replace with", then the exercise's name. */
  useLabel: string;
}

/** The form's fields reset each time it opens, because the body only mounts while visible. */
function CustomExerciseForm(props: FormProps) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose} statusBarTranslucent navigationBarTranslucent>
      {props.visible ? <CustomExerciseBody {...props} /> : null}
    </Modal>
  );
}

function CustomExerciseBody({ initialName, onClose, onCreate, onUseExisting, useLabel }: FormProps) {
  const { c } = useTheme();
  const view = useMovementView();
  const [draft, setDraft] = useState<WayDraft | null>(null);
  const [wayError, setWayError] = useState<string | WayError | null>(null);
  const [name, setName] = useState(initialName.trim());
  const [muscle, setMuscle] = useState<Muscle>('chest');
  const [equipment, setEquipment] = useState<Equipment>('barbell');
  const [logType, setLogType] = useState<LogType>('weight_reps');
  const [loadType, setLoadType] = useState<LoadType>('total');
  const [compound, setCompound] = useState(false);
  const [oneSide, setOneSide] = useState(false);
  const [touchedEquipment, setTouchedEquipment] = useState(false);
  const [touchedLogType, setTouchedLogType] = useState(false);
  const [touchedLoadType, setTouchedLoadType] = useState(false);
  const [touchedOneSide, setTouchedOneSide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const pickEquipment = (e: Equipment) => {
    setTouchedEquipment(true);
    setEquipment(e);
    if (!touchedLoadType) setLoadType(defaultLoadType(e, oneSide));
    if (e === 'bodyweight' && !touchedLogType) setLogType('bodyweight_reps');
  };

  const applyDraft = (next: WayDraft | null) => {
    setDraft(next);
    setWayError(null);
    const inferred = next ? inferFromDraft(view, next) : { equipment: null, loadType: null, oneSide: null };
    const nextOneSide = touchedOneSide ? oneSide : (inferred.oneSide ?? false);
    if (!touchedOneSide) setOneSide(nextOneSide);
    const nextEquipment = touchedEquipment ? equipment : (inferred.equipment ?? 'barbell');
    if (!touchedEquipment) setEquipment(nextEquipment);
    if (!touchedLogType) setLogType(nextEquipment === 'bodyweight' ? 'bodyweight_reps' : 'weight_reps');
    if (!touchedLoadType) setLoadType(inferred.loadType ?? defaultLoadType(nextEquipment, nextOneSide));
  };

  const save = async () => {
    const problem = draftProblem(view, draft);
    if (problem) return setWayError(problem);
    setSaving(true);
    try {
      await onCreate({
        name,
        primary_muscle: muscle,
        equipment,
        log_type: logType,
        load_type: loadType,
        is_compound: compound,
        is_unilateral: oneSide,
        way: draft ? wayFromDraft(draft) : null,
      });
      onClose();
    } catch (e) {
      // A way problem shows by the movement section; anything else (the name, the database) by the name.
      if (e instanceof WayError) setWayError(e);
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const weighted = logType === 'weight_reps' || logType === 'bodyweight_reps' || logType === 'weight_duration';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: space.lg }}>
          <Button title="Cancel" variant="ghost" onPress={onClose} />
          <T variant="title">New exercise</T>
          <Button title="Save" variant="ghost" onPress={save} loading={saving} />
        </Row>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 }} keyboardShouldPersistTaps="handled">
          <Field label="Name" value={name} onChangeText={(t) => { setName(t); setError(null); }} error={error} placeholder="e.g. Landmine Press" />

          <T variant="small" muted weight="600">Main muscle</T>
          <View style={styles.wrap}>
            {MUSCLES.map((m) => (
              <Chip key={m} label={MUSCLE_LABEL[m]} active={muscle === m} onPress={() => setMuscle(m)} />
            ))}
          </View>

          <T variant="small" muted weight="600">Equipment</T>
          <View style={styles.wrap}>
            {EQUIPMENT.map((e) => (
              <Chip key={e} label={EQUIPMENT_LABEL[e]} active={equipment === e} onPress={() => pickEquipment(e)} />
            ))}
          </View>

          <T variant="small" muted weight="600">What you log</T>
          <Segmented
            options={LOG_OPTIONS}
            value={logType}
            onChange={(v) => {
              setTouchedLogType(true);
              setLogType(v);
            }}
          />

          {weighted ? (
            <>
              <T variant="small" muted weight="600">The weight you type is…</T>
              <Segmented
                options={[
                  { label: 'Total', value: 'total' as LoadType },
                  { label: 'Per hand', value: 'per_hand' as LoadType },
                  { label: 'BW +', value: 'bodyweight_plus' as LoadType },
                  { label: 'Assisted', value: 'assisted' as LoadType },
                ]}
                value={loadType}
                onChange={(v) => {
                  setTouchedLoadType(true);
                  setLoadType(v);
                }}
              />
              <T variant="caption" muted>{LOAD_HELP[loadType]}</T>

              <Toggle
                label="Compound lift"
                hint="Moves more than one joint, like a squat, press or row. Used for default rep ranges."
                value={compound}
                onChange={setCompound}
              />
              <Toggle
                label="One side at a time"
                hint="Single-arm or single-leg: you log left and right reps separately."
                value={oneSide}
                onChange={(v) => {
                  setTouchedOneSide(true);
                  setOneSide(v);
                  if (!touchedLoadType) setLoadType(defaultLoadType(equipment, v));
                }}
              />
            </>
          ) : null}

          <MovementJoinEditor draft={draft} onChange={applyDraft} />
          {wayError ? <DuplicateWayNotice error={wayError} actionLabel={useLabel} onUse={onUseExisting} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      style={[styles.toggle, { borderColor: c.border }]}
    >
      <View style={{ flex: 1 }}>
        <T weight="500">{label}</T>
        <T variant="caption" muted>{hint}</T>
      </View>
      <View style={[styles.switch, { backgroundColor: value ? c.accent : c.surfaceAlt }]}>
        <View style={[styles.knob, { alignSelf: value ? 'flex-end' : 'flex-start' }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: space.lg, gap: space.sm, paddingBottom: space.sm },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 36, justifyContent: 'center' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch.large,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
  },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  footer: { padding: space.lg, borderTopWidth: StyleSheet.hairlineWidth },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  switch: { width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: 'center' },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
});
