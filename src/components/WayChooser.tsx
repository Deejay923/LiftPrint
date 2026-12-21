import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/Sheet';
import { Button, T } from '@/components/ui';
import type { Movement, MovementWay } from '@/data/exercises';
import { getExercise, type ExerciseRow } from '@/db/exercises';
import { lastSession } from '@/db/history';
import { formatDateLabel } from '@/lib/dates';
import { logError } from '@/lib/errorLog';
import { formatLastWorkingSet } from '@/lib/setFormat';
import { useMovementView } from '@/state/MovementsContext';
import { useSettings } from '@/state/SettingsContext';
import { chipState, findWay, initialValues, pick, type Values } from '@/lib/wayChooser';
import { radius, space, touch, useTheme } from '@/theme';

export interface WayChooserProps {
  visible: boolean;
  /** Exercise ids of the movement's ways to choose from (a scoped row passes only its matches). */
  wayIds: readonly string[];
  /** Axis id → value the chips start on (what the search named, or the current way's values). */
  preset?: Readonly<Record<string, string>>;
  /** Exercise id → last done time, for the default way. */
  lastDone?: ReadonlyMap<string, number>;
  /** The button: "Add", "Replace", "Switch" or "Open". */
  actionLabel: string;
  /** Called with the chosen way's exercise id; the sheet closes itself. The caller acts on it. */
  onChoose: (exerciseId: string) => void;
  onClose: () => void;
}

/** "Pick a movement, then how you do it": one chip row per axis, the matching exercise and one button. */
export function WayChooser(props: WayChooserProps) {
  // The shared view, so a custom exercise that joined the movement is a way like any built-in.
  const view = useMovementView();
  // Keyed on the ids' content (callers pass a new array each render), so the ways stay one object
  // and the chip state below isn't recomputed every render.
  const idsKey = props.wayIds.join('|');
  const { movement, ways } = useMemo(() => {
    const found = props.wayIds.map((id) => view.wayOf(id)).filter((x) => x != null);
    const m = found[0]?.movement;
    return { movement: m, ways: found.filter((f) => f.movement === m).map((f) => f.way) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, idsKey]);
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} closeLabel="Close" testID="way-chooser" animation="slide" style={styles.sheet}>
      {props.visible && movement ? <Body {...props} movement={movement} ways={ways} /> : null}
    </BottomSheet>
  );
}

function Body({
  movement,
  ways,
  preset = {},
  lastDone,
  actionLabel,
  onChoose,
  onClose,
}: WayChooserProps & { movement: Movement; ways: MovementWay[] }) {
  const { c } = useTheme();
  const db = useSQLiteContext();
  const { settings } = useSettings();
  // The sheet only mounts while open, so the chips start fresh each time.
  const [values, setValues] = useState<Values>(() => initialValues(movement, ways, preset, lastDone));
  const axes = useMemo(() => chipState(movement, ways, values), [movement, ways, values]);
  const way = findWay(movement, ways, values) ?? ways[0];
  const exerciseId = way.id;
  const doneNow = lastDone?.has(exerciseId) ?? false;

  const [ex, setEx] = useState<ExerciseRow | null>(null);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const [row, session] = await Promise.all([getExercise(db, exerciseId), lastSession(db, exerciseId)]);
      if (!live) return;
      setEx(row);
      const text = row && session ? formatLastWorkingSet(session.sets, row, settings.unit) : null;
      // lastDone counts the workout in progress, finished sessions don't: done only today, say so.
      setLast(text && session ? `${text}, ${formatDateLabel(session.localDate)}` : doneNow ? 'in this workout' : null);
    })().catch((e: unknown) => logError('way chooser', e));
    return () => {
      live = false;
    };
  }, [db, exerciseId, settings.unit, doneNow]);

  return (
    <>
      <View style={[styles.grabber, { backgroundColor: c.border }]} />
      <ScrollView contentContainerStyle={{ gap: space.md, paddingHorizontal: space.lg }} keyboardShouldPersistTaps="handled">
        <T variant="title">{movement.name}</T>
        {axes.map(({ axis, chips }) => (
          <View key={axis.id} style={{ gap: space.xs }}>
            <T variant="small" muted weight="600">
              {axis.label}
            </T>
            <View style={styles.wrap}>
              {chips.map((chip) => (
                <Pressable
                  key={chip.value}
                  onPress={() => setValues((v) => pick(movement, ways, v, axis.id, chip.value))}
                  accessibilityRole="button"
                  accessibilityLabel={`${axis.label}: ${chip.label}`}
                  accessibilityHint={chip.state === 'greyed' ? 'Not offered with your other choices. Tapping changes them to the nearest combination.' : undefined}
                  accessibilityState={{ selected: chip.state === 'selected' }}
                  testID={`way-chip-${axis.id}-${chip.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  style={[styles.chip, { backgroundColor: chip.state === 'selected' ? c.accent : c.surfaceAlt, opacity: chip.state === 'greyed' ? 0.45 : 1 }]}
                >
                  <T variant="small" weight="600" color={chip.state === 'selected' ? c.accentText : c.text}>
                    {chip.label}
                  </T>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        <View style={{ gap: 2 }}>
          <T weight="600" testID="way-chooser-name">
            {ex?.name ?? way.label}
          </T>
          <T variant="small" muted testID="way-chooser-last">
            {last ? `Last: ${last}` : 'Not done yet'}
          </T>
        </View>
        <Button
          title={actionLabel}
          large
          testID="way-chooser-action"
          onPress={() => {
            onClose();
            onChoose(exerciseId);
          }}
        />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: space.sm, maxHeight: '85%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: touch.min, justifyContent: 'center' },
});
