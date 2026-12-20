/**
 * Routine builder (`id` = 'new' or a routine id). Edits an in-memory draft; Save writes it in
 * one transaction, Cancel or back with changes asks first. Exercises come from the picker
 * (?for=routine), which hands its selection back through pickerResult (adding, or replacing one
 * exercise when opened with &replace=<item key>).
 */
import { router, Stack, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { EquipmentChip } from '@/components/EquipmentChip';
import { PlanEditor } from '@/components/PlanEditor';
import { RepRangeSheet } from '@/components/RepRangeSheet';
import { SchemePickerSheet } from '@/components/SchemePickerSheet';
import { ActionSheet, PromptSheet, type SheetOption } from '@/components/Sheet';
import { Icon } from '@/components/Icon';
import { Button, Card, EmptyState, Field, Row, T } from '@/components/ui';
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '@/data/exercises';
import { getExercise, updateExercisePrefs, type ExerciseRow } from '@/db/exercises';
import { TRACK_MODE_LABEL, type TrackMode } from '@/db/types';
import { draftFromRoutine, getRoutine, saveRoutine, validateDraft, type DraftExercise, type DraftSet } from '@/db/routines';
import { listSchemes } from '@/db/schemes';
import { useHoldScroll } from '@/hooks/useHoldScroll';
import { hasReps, isCompound, trackMode } from '@/lib/exercise';
import { planFromSameKind } from '@/lib/planFlow';
import { describeSets, describeTimed, resolveScheme, timeCostMinutes, type Scheme } from '@/lib/schemes';
import { pickerResult } from '@/state/pickerResult';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

type Item = DraftExercise & { key: string };

let keySeq = 0;
const nextKey = () => `x${++keySeq}`;

/** A scheme's sets as editable draft sets (a copy: editing them never touches the scheme). */
const schemeSets = (s: Scheme): DraftSet[] => s.sets.map((x) => ({ ...x, rir: x.rir ?? null }));

export default function RoutineBuilder() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const { id, folder: folderParam } = useLocalSearchParams<{ id: string; folder?: string }>();
  const isNew = id === 'new';

  const scroll = useHoldScroll();
  const [loaded, setLoaded] = useState(isNew);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [folder, setFolder] = useState<string | null>(folderParam || null);
  const [items, setItems] = useState<Item[]>([]);
  const [exercises, setExercises] = useState<Record<string, ExerciseRow>>({});
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exMenu, setExMenu] = useState<number | null>(null);
  const [rangeFor, setRangeFor] = useState<number | null>(null);
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [schemeFor, setSchemeFor] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);
  // "Always use" picks, saved with the routine (Cancel → Discard must not leave them behind).
  const defaultSchemes = useRef(new Map<string, string>());
  // Carry tracking picks (time / distance / both), saved with the routine like the above.
  const [trackModes, setTrackModes] = useState<Record<string, TrackMode>>({});
  const [trackFor, setTrackFor] = useState<number | null>(null);

  useEffect(() => {
    void listSchemes(db).then(setSchemes);
  }, [db]);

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

  // Read by the picker callback below without making it re-run on every change.
  const exercisesRef = useRef(exercises);
  useEffect(() => {
    exercisesRef.current = exercises;
  }, [exercises]);

  const change = (fn: (items: Item[]) => Item[]) => {
    setItems(fn);
    setDirty(true);
  };

  /** Swaps an item's exercise; its sets, note and position stay. */
  const swapExercise = useCallback(
    async (key: string, exerciseId: string) => {
      const row = await getExercise(db, exerciseId);
      if (!row) return;
      setExercises((m) => ({ ...m, [row.id]: row }));
      setItems((list) => list.map((x) => (x.key === key ? { ...x, exercise_id: row.id } : x)));
      setDirty(true);
    },
    [db],
  );

  // Exercises chosen in the picker arrive here when the builder is shown again.
  useFocusEffect(
    useCallback(() => {
      const sel = pickerResult.take('routine');
      if (!sel?.ids.length) return;
      if (sel.replace) return void swapExercise(sel.replace, sel.ids[0]);
      void (async () => {
        const all = await listSchemes(db);
        const rows = (await Promise.all(sel.ids.map((x) => getExercise(db, x)))).filter((r): r is ExerciseRow => r != null);
        setExercises((m) => ({ ...m, ...Object.fromEntries(rows.map((r) => [r.id, r])) }));
        const known = { ...exercisesRef.current, ...Object.fromEntries(rows.map((r) => [r.id, r])) };
        setItems((list) => {
          const next = [...list];
          for (const r of rows) {
            // An "Always use" scheme wins; then the last movement of this kind; then the default.
            const always = all.some((s) => s.id === r.default_scheme_id);
            const same = always ? null : planFromSameKind(r, next, known);
            const scheme = resolveScheme(r, settings, all);
            const plan = same ?? { scheme_id: scheme.id, sets: schemeSets(scheme) };
            next.push({ key: nextKey(), exercise_id: r.id, notes: null, ...plan });
          }
          return next;
        });
        setDirty(true);
      })();
    }, [db, settings, swapExercise]),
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
      for (const [eid, sid] of defaultSchemes.current) await updateExercisePrefs(db, eid, { default_scheme_id: sid });
      for (const [eid, mode] of Object.entries(trackModes)) await updateExercisePrefs(db, eid, { track_mode: mode });
      allowLeave();
      router.back();
    } catch (e) {
      setSaving(false);
      Dialog.alert("Couldn't save the routine", e instanceof Error ? e.message : String(e));
    }
  };

  const setSets = (i: number, sets: DraftSet[]) => {
    if (sets.length < items[i].sets.length) scroll.hold();
    change((list) => list.map((it, k) => (k === i ? { ...it, sets } : it)));
  };

  const exMenuOptions = (): SheetOption[] => {
    if (exMenu == null || !items[exMenu]) return [];
    const i = exMenu;
    const it = items[i];
    const ex = exercises[it.exercise_id];
    // Timed exercises (plank, cardio, carries) have no reps, so no scheme or rep range.
    const counted = ex ? hasReps(ex) : true;
    const opts: SheetOption[] = [
      ...(counted
        ? [
            { label: 'Set scheme…', onPress: () => setSchemeFor(i) },
            { label: 'Rep range…', onPress: () => setRangeFor(i) },
          ]
        : []),
      ...(ex?.log_type === 'weight_duration'
        ? [{ label: `Track: ${TRACK_MODE_LABEL[trackMode(ex)].toLowerCase()}…`, onPress: () => setTrackFor(i) }]
        : []),
      {
        label: 'Replace exercise',
        onPress: () => router.push(`/exercise/picker?for=routine&replace=${it.key}&similar=${encodeURIComponent(it.exercise_id)}`),
      },
      { label: it.notes ? 'Edit note' : 'Add note', onPress: () => setNoteFor(i) },
    ];
    if (i > 0) opts.push({ label: 'Move up', onPress: () => change((l) => swap(l, i, i - 1)) });
    if (i < items.length - 1) opts.push({ label: 'Move down', onPress: () => change((l) => swap(l, i, i + 1)) });
    opts.push({ label: 'Remove exercise', destructive: true, onPress: () => change((l) => l.filter((_, k) => k !== i)) });
    return opts;
  };

  const rangeItem = rangeFor != null ? items[rangeFor] : null;
  const rangeSet = rangeItem?.sets.find((s) => s.type === 'working' && s.rep_min != null && s.rep_max != null);
  const schemeItem = schemeFor != null ? items[schemeFor] : null;
  const schemeName = (sid: string | null | undefined) => schemes.find((s) => s.id === sid)?.name;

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
          <ScrollView {...scroll.scrollProps} contentContainerStyle={[styles.content, { minHeight: scroll.minHeight }]} keyboardShouldPersistTaps="handled">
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
            {reordering ? (
              <Card style={{ gap: space.xs }}>
                {items.map((it, i) => {
                  const name = exercises[it.exercise_id]?.name ?? 'Exercise';
                  return (
                    <Row key={it.key} style={{ justifyContent: 'space-between' }}>
                      <T style={{ flex: 1 }} numberOfLines={1}>
                        {i + 1}. {name}
                      </T>
                      <Pressable
                        onPress={() => change((l) => swap(l, i, i - 1))}
                        disabled={i === 0}
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${name} up`}
                        testID="routine-move-up"
                        style={[styles.iconBtn, i === 0 && { opacity: 0.3 }]}
                      >
                        <Icon name="up" color={c.text} />
                      </Pressable>
                      <Pressable
                        onPress={() => change((l) => swap(l, i, i + 1))}
                        disabled={i === items.length - 1}
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${name} down`}
                        testID="routine-move-down"
                        style={[styles.iconBtn, i === items.length - 1 && { opacity: 0.3 }]}
                      >
                        <Icon name="down" color={c.text} />
                      </Pressable>
                    </Row>
                  );
                })}
              </Card>
            ) : null}
            {reordering ? null : items.map((it, i) => {
              const exercise = exercises[it.exercise_id];
              const title = exercise?.name ?? 'Exercise';
              return (
                <Card key={it.key} style={{ gap: space.xs }}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1 }}>
                      <T variant="title" numberOfLines={2}>
                        {title}
                      </T>
                      {exercise ? (
                        <T variant="small" muted>
                          {MUSCLE_LABEL[exercise.primary_muscle] ?? exercise.primary_muscle} ·{' '}
                          {EQUIPMENT_LABEL[exercise.equipment] ?? exercise.equipment}
                          {isCompound(exercise) ? ' · compound' : ''}
                        </T>
                      ) : null}
                      <Row gap={space.sm} style={{ flexWrap: 'wrap' }}>
                        <EquipmentChip exerciseId={it.exercise_id} onChange={(eid) => void swapExercise(it.key, eid)} />
                        {exercise && !hasReps(exercise) ? (
                          <T variant="small" muted>
                            {describeTimed(it.sets)} · ~{timeCostMinutes(it.sets)} min
                          </T>
                        ) : (
                          <Pressable onPress={() => setSchemeFor(i)} accessibilityRole="button" accessibilityLabel="Change scheme" testID="routine-scheme" hitSlop={6}>
                            <T variant="small" muted>
                              {schemeName(it.scheme_id) ?? describeSets(it.sets.filter((s) => s.type !== 'warmup'))} · ~
                              {timeCostMinutes(it.sets)} min ▾
                            </T>
                          </Pressable>
                        )}
                      </Row>
                    </View>
                    <Pressable onPress={() => setExMenu(i)} accessibilityRole="button" accessibilityLabel={`${title} options`} style={styles.iconBtn}>
                      <T variant="title">⋯</T>
                    </Pressable>
                  </Row>
                  {it.notes ? (
                    <T variant="small" muted>
                      📝 {it.notes}
                    </T>
                  ) : null}
                  <PlanEditor sets={it.sets} onChange={(sets) => setSets(i, sets)} reps={exercise ? hasReps(exercise) : true} />
                </Card>
              );
            })}
            {items.length > 1 ? (
              <Button
                title={reordering ? 'Done reordering' : 'Reorder exercises'}
                variant={reordering ? 'primary' : 'ghost'}
                onPress={() => setReordering((r) => !r)}
                testID="routine-reorder"
              />
            ) : null}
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
      <ActionSheet
        visible={trackFor != null}
        title={trackFor != null ? `Track · ${exercises[items[trackFor]?.exercise_id]?.name ?? ''}` : undefined}
        options={(Object.keys(TRACK_MODE_LABEL) as TrackMode[]).map((m) => ({
          label: TRACK_MODE_LABEL[m],
          detail: m === 'duration' ? 'Weight and time (the default)' : m === 'distance' ? 'Weight and distance, e.g. 40 yd' : 'Distance and time, both logged',
          selected: trackFor != null && exercises[items[trackFor]?.exercise_id] != null && trackMode(exercises[items[trackFor].exercise_id]) === m,
          onPress: () => {
            const eid = trackFor != null ? items[trackFor]?.exercise_id : null;
            if (!eid) return;
            setTrackModes((t) => ({ ...t, [eid]: m }));
            setExercises((o) => ({ ...o, [eid]: { ...o[eid], track_mode: m } }));
            setDirty(true);
          },
        }))}
        onClose={() => setTrackFor(null)}
      />
      <SchemePickerSheet
        visible={schemeItem != null}
        title={`Scheme · ${schemeItem ? (exercises[schemeItem.exercise_id]?.name ?? '') : ''}`}
        currentId={schemeItem?.scheme_id}
        alwaysLabel={schemeItem ? `Always use for ${exercises[schemeItem.exercise_id]?.name ?? 'this exercise'}` : undefined}
        onPick={(scheme, always) => {
          const i = schemeFor;
          if (i == null || !items[i]) return;
          const eid = items[i].exercise_id;
          // A scheme with its own warm-ups replaces the planned ones; otherwise the user's
          // warm-ups stay in front. (Same rule as applyScheme in a workout.)
          const next = schemeSets(scheme);
          const keepWarm = !next.some((s) => s.type === 'warmup');
          change((l) =>
            l.map((x, k) =>
              k === i
                ? { ...x, scheme_id: scheme.id, sets: [...(keepWarm ? x.sets.filter((s) => s.type === 'warmup') : []), ...next] }
                : x,
            ),
          );
          if (always) defaultSchemes.current.set(eid, scheme.id);
        }}
        onClose={() => setSchemeFor(null)}
      />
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

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, justifyContent: 'space-between' },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 3 },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
