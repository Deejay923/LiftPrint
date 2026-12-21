/**
 * "Part of a movement": lets a custom exercise join a built-in movement as one more way, so it
 * sits in that movement's row, chooser and way chip like any built-in. Used by the custom-exercise
 * form (picker) and the custom exercise's page. Built-in exercises never show it.
 *
 * The editor is controlled: the caller keeps a WayDraft (or null for "not part of a movement")
 * and turns it into an ExerciseWay with wayFromDraft when saving. The data layer
 * (resolveExerciseWay) does the real checks; this only shows the choices.
 */
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field, Row, T } from '@/components/ui';
import { wayLabel, type Axis, type Movement } from '@/data/exercises';
import { DuplicateWayError } from '@/db/exercises';
import { MAX_VALUE_LENGTH, normaliseValues, type ExerciseWay, type MovementView } from '@/lib/movementView';
import { chipLabel, NONE } from '@/lib/wayChooser';
import { useMovementView } from '@/state/MovementsContext';
import { radius, space, touch, useTheme } from '@/theme';

/** The editor's state: a value per axis (NONE = absent) and which axes are on "Other…" (typed). */
export interface WayDraft {
  movementId: string;
  values: Record<string, string>;
  typed: Record<string, boolean>;
}

/** An axis offers the absent chip ("Standard") unless its base is one of its values. */
const hasNoneChip = (axis: Axis) => !(axis.base && axis.values.includes(axis.base));
const startValue = (axis: Axis) => (hasNoneChip(axis) ? NONE : axis.base!);

/** A new draft on a movement: every axis on its plain value. */
export function defaultDraft(movement: Movement): WayDraft {
  return { movementId: movement.id, values: Object.fromEntries(movement.axes.map((a) => [a.id, startValue(a)])), typed: {} };
}

/** The draft for a stored way (null when there is none or its movement is gone). */
export function draftFromWay(view: MovementView, way: ExerciseWay | null): WayDraft | null {
  const movement = way ? view.movement(way.movementId) : undefined;
  if (!way || !movement) return null;
  const values = Object.fromEntries(movement.axes.map((a) => [a.id, way.values[a.id] ?? startValue(a)]));
  const typed = Object.fromEntries(movement.axes.filter((a) => values[a.id] !== NONE && !a.values.includes(values[a.id])).map((a) => [a.id, true]));
  return { movementId: movement.id, values, typed };
}

/** What to save: absent and blank values left out (the data layer trims and checks the rest). */
export function wayFromDraft(draft: WayDraft): ExerciseWay {
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries(draft.values)) if (v.trim()) values[k] = v;
  return { movementId: draft.movementId, values };
}

/** A problem to fix before saving, or null: an "Other…" left blank. */
export function draftProblem(view: MovementView, draft: WayDraft | null): string | null {
  if (!draft) return null;
  const movement = view.movement(draft.movementId);
  if (!movement) return 'That movement no longer exists. Pick another or remove it.';
  const blank = movement.axes.find((a) => draft.typed[a.id] && !draft.values[a.id]?.trim());
  return blank ? `Type the ${blank.label.toLowerCase()}, or pick one of the choices.` : null;
}

/** "Row · Cable · Kneeling": how the way will read. */
export function draftTitle(view: MovementView, draft: WayDraft): string {
  const movement = view.movement(draft.movementId);
  if (!movement) return '';
  const label = wayLabel(movement.axes, normaliseValues(movement, wayFromDraft(draft).values));
  return `${movement.name} · ${label || chipLabel(movement.axes[0], NONE)}`;
}

const idPart = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function Chip({ label, selected, onPress, testID, a11y }: { label: string; selected: boolean; onPress: () => void; testID: string; a11y: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      testID={testID}
      style={[styles.chip, { backgroundColor: selected ? c.accent : c.surfaceAlt }]}
    >
      <T variant="small" weight="600" color={selected ? c.accentText : c.text}>
        {label}
      </T>
    </Pressable>
  );
}

/** Pick a movement (filterable), then one chip row per axis with "Other…" for a typed value. */
export function MovementJoinEditor({ draft, onChange }: { draft: WayDraft | null; onChange: (d: WayDraft | null) => void }) {
  const { c } = useTheme();
  const view = useMovementView();
  const [choosing, setChoosing] = useState(false);
  const [filter, setFilter] = useState('');
  const movement = draft ? view.movement(draft.movementId) : undefined;
  const sorted = useMemo(() => [...view.movements].sort((a, b) => a.name.localeCompare(b.name)), [view]);
  const shown = filter.trim() ? sorted.filter((m) => m.name.toLowerCase().includes(filter.trim().toLowerCase())) : sorted;

  if (choosing || (draft && !movement)) {
    return (
      <View style={{ gap: space.sm }} testID="join-movement-list">
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="small" muted weight="600">
            Pick a movement
          </T>
          <Button title="Cancel" variant="ghost" onPress={() => setChoosing(false)} testID="join-movement-cancel" />
        </Row>
        <Field value={filter} onChangeText={setFilter} placeholder="Filter, e.g. row" accessibilityLabel="Filter movements" autoCorrect={false} testID="join-movement-filter" />
        <View style={styles.wrap}>
          {shown.map((m) => (
            <Chip
              key={m.id}
              label={m.name}
              selected={m.id === draft?.movementId}
              a11y={`Join ${m.name}`}
              testID={`join-movement-${m.id}`}
              onPress={() => {
                setChoosing(false);
                setFilter('');
                onChange(m.id === draft?.movementId ? draft : defaultDraft(m));
              }}
            />
          ))}
        </View>
      </View>
    );
  }

  if (!draft || !movement) {
    return (
      <Pressable
        onPress={() => setChoosing(true)}
        accessibilityRole="button"
        accessibilityLabel="Part of a movement, optional. Choose a movement"
        testID="join-movement"
        style={[styles.optional, { borderColor: c.border }]}
      >
        <View style={{ flex: 1 }}>
          <T weight="500">Part of a movement (optional)</T>
          <T variant="caption" muted>
            Puts it with the built-in ways, e.g. in Row next to Cable and Dumbbell, so you can switch between them.
          </T>
        </View>
        <T muted>▸</T>
      </Pressable>
    );
  }

  const set = (axisId: string, value: string, typed: boolean) =>
    onChange({ ...draft, values: { ...draft.values, [axisId]: value }, typed: { ...draft.typed, [axisId]: typed } });

  return (
    <View style={{ gap: space.md }} testID="join-editor">
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T variant="small" muted weight="600">
            Part of a movement
          </T>
          <T weight="600" testID="join-title">
            {draftTitle(view, draft)}
          </T>
        </View>
        <Button title="Change" variant="ghost" onPress={() => setChoosing(true)} testID="join-change" accessibilityLabel="Pick another movement" />
        <Button title="Remove" variant="ghost" onPress={() => onChange(null)} testID="join-remove" accessibilityLabel="Not part of a movement" />
      </Row>
      {movement.axes.map((axis) => {
        const chips = [...(hasNoneChip(axis) ? [NONE] : []), ...axis.values];
        const typed = draft.typed[axis.id] === true;
        return (
          <View key={axis.id} style={{ gap: space.xs }}>
            <T variant="small" muted weight="600">
              {axis.label}
            </T>
            <View style={styles.wrap}>
              {chips.map((v) => {
                const label = chipLabel(axis, v);
                return (
                  <Chip
                    key={v || '(none)'}
                    label={label}
                    selected={!typed && draft.values[axis.id] === v}
                    a11y={`${axis.label}: ${label}`}
                    testID={`join-chip-${axis.id}-${idPart(label)}`}
                    onPress={() => set(axis.id, v, false)}
                  />
                );
              })}
              <Chip
                label="Other…"
                selected={typed}
                a11y={`${axis.label}: type your own`}
                testID={`join-other-${axis.id}`}
                onPress={() => set(axis.id, typed ? draft.values[axis.id] : '', true)}
              />
            </View>
            {typed ? (
              <Field
                value={draft.values[axis.id]}
                onChangeText={(t) => set(axis.id, t, true)}
                placeholder={`Your own ${axis.label.toLowerCase()}`}
                accessibilityLabel={`${axis.label}: your own`}
                maxLength={MAX_VALUE_LENGTH}
                autoFocus
                testID={`join-other-input-${axis.id}`}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** The duplicate-way message, with a button to use the exercise that already is that way. */
export function DuplicateWayNotice({ error, actionLabel, onUse }: { error: string | DuplicateWayError; actionLabel?: string; onUse?: (id: string) => void }) {
  const { c } = useTheme();
  const dup = error instanceof DuplicateWayError ? error : null;
  return (
    <View style={[styles.notice, { borderColor: c.danger }]} testID="join-error">
      <T variant="small" color={c.danger}>
        {typeof error === 'string' ? error : error.message}
      </T>
      {dup && onUse && actionLabel ? (
        <Button title={`${actionLabel} ${dup.existing.name}`} variant="secondary" onPress={() => onUse(dup.existing.id)} testID="join-use-existing" />
      ) : null}
    </View>
  );
}

/**
 * Full-screen editor for an existing custom exercise's join (its page: Join / Change). `onSave`
 * stores it (setExerciseWay); its DuplicateWayError or other error shows inline and keeps the
 * editor open.
 */
export function MovementJoinModal({
  visible,
  exerciseName,
  initial,
  onSave,
  onClose,
}: {
  visible: boolean;
  exerciseName: string;
  initial: ExerciseWay | null;
  onSave: (way: ExerciseWay) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {visible ? <JoinModalBody exerciseName={exerciseName} initial={initial} onSave={onSave} onClose={onClose} /> : null}
    </Modal>
  );
}

function JoinModalBody({ exerciseName, initial, onSave, onClose }: { exerciseName: string; initial: ExerciseWay | null; onSave: (way: ExerciseWay) => Promise<void>; onClose: () => void }) {
  const { c } = useTheme();
  const view = useMovementView();
  const [draft, setDraft] = useState<WayDraft | null>(() => draftFromWay(view, initial));
  const [error, setError] = useState<string | DuplicateWayError | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!draft) return;
    const problem = draftProblem(view, draft);
    if (problem) return setError(problem);
    setSaving(true);
    try {
      await onSave(wayFromDraft(draft));
      onClose();
    } catch (e) {
      setError(e instanceof DuplicateWayError ? e : e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Row style={{ justifyContent: 'space-between', paddingHorizontal: space.lg }}>
        <Button title="Cancel" variant="ghost" onPress={onClose} />
        <T variant="title" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
          {exerciseName}
        </T>
        <Button title="Save" variant="ghost" onPress={save} loading={saving} disabled={!draft} testID="join-save" />
      </Row>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 }} keyboardShouldPersistTaps="handled">
        <MovementJoinEditor
          draft={draft}
          onChange={(d) => {
            setDraft(d);
            setError(null);
          }}
        />
        {error ? <DuplicateWayNotice error={error} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: touch.min, justifyContent: 'center' },
  optional: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  notice: { borderWidth: 1, borderRadius: radius.md, padding: space.md, gap: space.sm },
});
