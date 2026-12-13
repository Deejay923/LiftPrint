/**
 * Routine builder (`id` = 'new' or a routine id). Edits an in-memory draft; Save writes it in
 * one transaction, Cancel or back with changes asks first. Exercises come from the picker
 * (?for=routine), which hands its selection back through pickerResult.
 */
import { router, Stack, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { RepRangeSheet } from '@/components/RepRangeSheet';
import { ActionSheet, PromptSheet, type SheetOption } from '@/components/Sheet';
import { Button, Card, EmptyState, Field, Row, T } from '@/components/ui';
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '@/data/exercises';
import { getExercise, type ExerciseRow } from '@/db/exercises';
import { draftFromRoutine, getRoutine, saveRoutine, validateDraft, type DraftExercise, type DraftSet } from '@/db/routines';
import { SET_TYPE_LABEL, SET_TYPES } from '@/db/types';
import { formatDuration, parseDuration } from '@/lib/dates';
import { isCompound } from '@/lib/exercise';
import { setLabels } from '@/lib/setFormat';
import { defaultPlan } from '@/state/ActiveWorkoutContext';
import { pickerResult } from '@/state/pickerResult';
import { useSettings } from '@/state/SettingsContext';
import { radius, space, touch, useTheme } from '@/theme';

type Item = DraftExercise & { key: string };

let keySeq = 0;
const nextKey = () => `x${++keySeq}`;

export default function RoutineBuilder() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const { id, folder: folderParam } = useLocalSearchParams<{ id: string; folder?: string }>();
  const isNew = id === 'new';

  const [loaded, setLoaded] = useState(isNew);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [folder, setFolder] = useState<string | null>(folderParam || null);
  const [items, setItems] = useState<Item[]>([]);
  const [exercises, setExercises] = useState<Record<string, ExerciseRow>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exMenu, setExMenu] = useState<number | null>(null);
  const [typeMenu, setTypeMenu] = useState<{ ex: number; set: number } | null>(null);
  const [rangeFor, setRangeFor] = useState<number | null>(null);
  const [noteFor, setNoteFor] = useState<number | null>(null);

  useEffect(() => {
    if (isNew) return;
    void getRoutine(db, id).then((full) => {
      if (!full) return setLoaded(true);
      const d = draftFromRoutine(full);
      setName(d.name);
      setNotes(d.notes ?? '');
      setFolder(d.folder);
      setItems(d.exercises.map((e) => ({ ...e, key: nextKey() })));
      setExercises(Object.fromEntries(full.exercises.map((e) => [e.exercise.id, e.exercise])));
      setLoaded(true);
    });
  }, [db, id, isNew]);

  const change = (fn: (items: Item[]) => Item[]) => {
    setItems(fn);
    setDirty(true);
  };

  // Exercises chosen in the picker arrive here when the builder is shown again.
  useFocusEffect(
    useCallback(() => {
      const ids = pickerResult.take();
      if (!ids?.length) return;
      void (async () => {
        const rows = (await Promise.all(ids.map((x) => getExercise(db, x)))).filter((r): r is ExerciseRow => r != null);
        setExercises((m) => ({ ...m, ...Object.fromEntries(rows.map((r) => [r.id, r])) }));
        setItems((list) => [
          ...list,
          ...rows.map((r) => ({
            key: nextKey(),
            exercise_id: r.id,
            notes: null,
            sets: defaultPlan(settings).map((p) => ({
              type: p.type,
              rep_min: p.target_rep_min,
              rep_max: p.target_rep_max,
              to_failure: false,
              rest_after_s: p.rest_after_s,
            })),
          })),
        ]);
        setDirty(true);
      })();
    }, [db, settings]),
  );

  /** Turns the guard off for one deliberate exit (Save, or Discard in the dialog). */
  const allowLeaveRef = useRef<() => void>(() => {});
  const allowLeave = usePreventRemove(dirty && !saving, ({ repeat }) => {
    Dialog.alert('Discard changes?', 'Your changes to this routine will be lost.', [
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

  const save = async () => {
    const draft = { id: isNew ? null : id, name, notes: notes || null, folder, exercises: items };
    const problem = validateDraft(draft);
    if (problem) return Dialog.alert("Can't save yet", problem);
    setSaving(true);
    try {
      await saveRoutine(db, draft);
      allowLeave();
      router.back();
    } catch (e) {
      setSaving(false);
      Dialog.alert("Couldn't save the routine", e instanceof Error ? e.message : String(e));
    }
  };

  const patchSet = (ex: number, set: number, patch: Partial<DraftSet>) =>
    change((list) =>
      list.map((it, i) => (i === ex ? { ...it, sets: it.sets.map((s, j) => (j === set ? { ...s, ...patch } : s)) } : it)),
    );

  const exMenuOptions = (): SheetOption[] => {
    if (exMenu == null || !items[exMenu]) return [];
    const i = exMenu;
    const opts: SheetOption[] = [
      { label: 'Rep range…', onPress: () => setRangeFor(i) },
      { label: items[i].notes ? 'Edit note' : 'Add note', onPress: () => setNoteFor(i) },
    ];
    if (i > 0) opts.push({ label: 'Move up', onPress: () => change((l) => swap(l, i, i - 1)) });
    if (i < items.length - 1) opts.push({ label: 'Move down', onPress: () => change((l) => swap(l, i, i + 1)) });
    opts.push({ label: 'Remove exercise', destructive: true, onPress: () => change((l) => l.filter((_, k) => k !== i)) });
    return opts;
  };

  const typeMenuOptions = (): SheetOption[] => {
    if (!typeMenu) return [];
    const { ex, set } = typeMenu;
    const current = items[ex]?.sets[set];
    if (!current) return [];
    const opts: SheetOption[] = SET_TYPES.map((t) => ({
      label: SET_TYPE_LABEL[t],
      selected: current.type === t,
      onPress: () => patchSet(ex, set, { type: t }),
    }));
    if (items[ex].sets.length > 1) {
      opts.push({
        label: 'Delete set',
        destructive: true,
        onPress: () => change((l) => l.map((it, i) => (i === ex ? { ...it, sets: it.sets.filter((_, j) => j !== set) } : it))),
      });
    }
    return opts;
  };

  const rangeItem = rangeFor != null ? items[rangeFor] : null;
  const rangeSet = rangeItem?.sets.find((s) => s.type === 'working' && s.rep_min != null && s.rep_max != null);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row style={[styles.header, { borderBottomColor: c.border }]}>
          <Button title="Cancel" variant="ghost" onPress={() => router.back()} />
          <T variant="title" style={{ flex: 1, textAlign: 'center' }}>
            {isNew ? 'New routine' : 'Edit routine'}
          </T>
          <Button title="Save" onPress={save} loading={saving} testID="routine-save" />
        </Row>

        {loaded ? (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Field
              label="Name"
              value={name}
              onChangeText={(t) => {
                setName(t);
                setDirty(true);
              }}
              placeholder="e.g. Push"
              testID="routine-name"
            />
            <Field
              label="Notes (optional)"
              value={notes}
              onChangeText={(t) => {
                setNotes(t);
                setDirty(true);
              }}
              placeholder="e.g. Mon and Thu"
              multiline
            />
            {folder ? (
              <T variant="small" muted>
                Folder: {folder}
              </T>
            ) : null}

            {items.length === 0 ? <EmptyState title="No exercises yet" message="Add the exercises this routine runs through." /> : null}
            {items.map((it, i) => (
              <ExerciseEditor
                key={it.key}
                item={it}
                exercise={exercises[it.exercise_id]}
                onMenu={() => setExMenu(i)}
                onLabelPress={(set) => setTypeMenu({ ex: i, set })}
                onPatch={(set, patch) => patchSet(i, set, patch)}
                onAddSet={() =>
                  change((l) =>
                    l.map((x, k) => {
                      if (k !== i) return x;
                      const last = x.sets[x.sets.length - 1];
                      return { ...x, sets: [...x.sets, { ...last, type: last.type === 'warmup' ? 'working' : last.type }] };
                    }),
                  )
                }
              />
            ))}
            <Button
              title="+ Add exercise"
              variant="secondary"
              large
              onPress={() => router.push('/exercise/picker?for=routine')}
              testID="routine-add-exercise"
            />
          </ScrollView>
        ) : null}
      </KeyboardAvoidingView>

      <ActionSheet
        visible={exMenu != null}
        title={exMenu != null ? exercises[items[exMenu]?.exercise_id]?.name : undefined}
        options={exMenuOptions()}
        onClose={() => setExMenu(null)}
      />
      <ActionSheet visible={typeMenu != null} title="Set type" options={typeMenuOptions()} onClose={() => setTypeMenu(null)} />
      <RepRangeSheet
        visible={rangeItem != null}
        title={`Rep range · ${rangeItem ? (exercises[rangeItem.exercise_id]?.name ?? '') : ''}`}
        note="Applies to all working sets. You can still change one set's numbers in its row."
        min={rangeSet?.rep_min ?? settings.repMin}
        max={rangeSet?.rep_max ?? settings.repMax}
        onChange={(min, max) =>
          change((l) =>
            l.map((x, k) =>
              k === rangeFor
                ? { ...x, sets: x.sets.map((s) => (s.type === 'working' ? { ...s, rep_min: min, rep_max: max, to_failure: false } : s)) }
                : x,
            ),
          )
        }
        onClose={() => setRangeFor(null)}
      />
      <PromptSheet
        visible={noteFor != null}
        title="Exercise note"
        message="Shown on this exercise each time you start the routine."
        initial={noteFor != null ? (items[noteFor]?.notes ?? '') : ''}
        placeholder="e.g. pause at the bottom"
        multiline
        onSubmit={(t) => noteFor != null && change((l) => l.map((x, k) => (k === noteFor ? { ...x, notes: t.trim() || null } : x)))}
        onClose={() => setNoteFor(null)}
      />
    </SafeAreaView>
  );
}

function swap<T>(list: T[], a: number, b: number): T[] {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

function ExerciseEditor({
  item,
  exercise,
  onMenu,
  onLabelPress,
  onPatch,
  onAddSet,
}: {
  item: Item;
  exercise: ExerciseRow | undefined;
  onMenu: () => void;
  onLabelPress: (set: number) => void;
  onPatch: (set: number, patch: Partial<DraftSet>) => void;
  onAddSet: () => void;
}) {
  const { c } = useTheme();
  const labels = setLabels(item.sets.map((s) => s.type));
  const name = exercise?.name ?? 'Exercise';
  return (
    <Card style={{ gap: space.xs }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T variant="title" numberOfLines={2}>
            {name}
          </T>
          {exercise ? (
            <T variant="small" muted>
              {MUSCLE_LABEL[exercise.primary_muscle] ?? exercise.primary_muscle} · {EQUIPMENT_LABEL[exercise.equipment] ?? exercise.equipment}
              {isCompound(exercise) ? ' · compound' : ''}
            </T>
          ) : null}
        </View>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={`${name} options`} style={styles.iconBtn}>
          <T variant="title">⋯</T>
        </Pressable>
      </Row>
      {item.notes ? (
        <T variant="small" muted>
          📝 {item.notes}
        </T>
      ) : null}
      <View style={styles.setRow}>
        <T variant="caption" muted style={styles.labelCol}>
          Set
        </T>
        <T variant="caption" muted style={{ flex: 2, textAlign: 'center' }}>
          Reps
        </T>
        <T variant="caption" muted style={styles.failCol}>
          Failure
        </T>
        <T variant="caption" muted style={{ flex: 1.2, textAlign: 'center' }}>
          Rest
        </T>
      </View>
      {item.sets.map((s, j) => (
        <View key={j} style={styles.setRow} testID="routine-set-row">
          <Pressable onPress={() => onLabelPress(j)} accessibilityRole="button" accessibilityLabel={`Set ${labels[j]} options`} style={styles.labelCol}>
            <T weight="700" color={s.type === 'working' ? c.text : c.warning}>
              {labels[j]}
            </T>
          </Pressable>
          <Row gap={space.xs} style={{ flex: 2 }}>
            <DraftField value={s.rep_min} format={String} parse={parseReps} onCommit={(v) => onPatch(j, { rep_min: v })} label="Min reps" testID="routine-rep-min" />
            <T muted>–</T>
            <DraftField value={s.rep_max} format={String} parse={parseReps} onCommit={(v) => onPatch(j, { rep_max: v })} label="Max reps" testID="routine-rep-max" />
          </Row>
          <Pressable
            onPress={() => onPatch(j, { to_failure: !s.to_failure })}
            accessibilityRole="switch"
            accessibilityState={{ checked: s.to_failure }}
            accessibilityLabel="To failure"
            style={[styles.failCol, styles.chip, { backgroundColor: s.to_failure ? c.accent : c.surfaceAlt }]}
          >
            <T variant="small" weight="700" color={s.to_failure ? c.accentText : c.textMuted}>
              F
            </T>
          </Pressable>
          <View style={{ flex: 1.2 }}>
            <DraftField
              value={s.rest_after_s}
              format={formatDuration}
              parse={parseDuration}
              onCommit={(v) => onPatch(j, { rest_after_s: v })}
              label="Rest"
              keyboard="numbers-and-punctuation"
              testID="routine-rest"
            />
          </View>
        </View>
      ))}
      <Button title="+ Add set" variant="ghost" onPress={onAddSet} testID="routine-add-set" />
    </Card>
  );
}

const parseReps = (t: string): number | null => {
  if (!/^\d+$/.test(t.trim())) return null;
  const n = Number(t);
  return n >= 1 && n <= 50 ? n : null;
};

/** A small numeric field that keeps half-typed text ("1:") and commits when it parses. */
function DraftField({
  value,
  format,
  parse,
  onCommit,
  label,
  keyboard = 'number-pad',
  testID,
}: {
  value: number | null;
  format: (n: number) => string;
  parse: (t: string) => number | null;
  onCommit: (v: number | null) => void;
  label: string;
  keyboard?: 'number-pad' | 'numbers-and-punctuation';
  testID?: string;
}) {
  const { c } = useTheme();
  const shown = value == null ? '' : format(value);
  const [text, setText] = useState(shown);
  const [prev, setPrev] = useState(shown);
  // Follow outside changes (rep range sheet, copied set) without fighting the user's typing.
  if (shown !== prev) {
    setPrev(shown);
    if (parse(text) !== value) setText(shown);
  }
  return (
    <TextInput
      value={text}
      onChangeText={(t) => {
        setText(t);
        if (t.trim() === '') onCommit(null);
        else {
          const v = parse(t);
          if (v != null) onCommit(v);
        }
      }}
      onBlur={() => setText(shown)}
      keyboardType={keyboard}
      selectTextOnFocus
      accessibilityLabel={label}
      testID={testID}
      placeholder="–"
      placeholderTextColor={c.textMuted}
      style={[styles.input, { flex: 1, color: c.text, backgroundColor: c.surfaceAlt }]}
    />
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, justifyContent: 'space-between' },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 3 },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  labelCol: { width: 36, alignItems: 'center', justifyContent: 'center', minHeight: touch.min, textAlign: 'center' },
  failCol: { width: 56, textAlign: 'center' },
  chip: { minHeight: touch.min, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: touch.min, borderRadius: radius.sm, textAlign: 'center', fontSize: 16, fontWeight: '600', paddingHorizontal: 4 },
});
