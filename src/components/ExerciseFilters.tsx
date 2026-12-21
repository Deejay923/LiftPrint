import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { Field, T } from '@/components/ui';
import { MUSCLE_GROUP, seedAliases, type MuscleGroup } from '@/data/exercises';
import type { ExerciseRow } from '@/db/exercises';
import { matchesExercise } from '@/lib/exerciseSearch';
import { movementRows } from '@/lib/movementRows';
import { radius, space, useTheme } from '@/theme';

/** Search and muscle-group filters, shared by the picker and the Exercises library. */
export const GROUPS: MuscleGroup[] = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio'];

export function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, { backgroundColor: active ? c.accent : c.surfaceAlt }]}
    >
      <T variant="small" weight="600" color={active ? c.accentText : c.text}>
        {label}
      </T>
    </Pressable>
  );
}

export function useExerciseFilter(all: readonly ExerciseRow[]) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  const shown = useMemo(
    () => all.filter((e) => (!group || MUSCLE_GROUP[e.primary_muscle] === group) && (!query.trim() || matchesExercise(e.name, e.primary_muscle, query, seedAliases(e.id)))),
    [all, group, query],
  );
  // Movements ("Row · 7 ways") open in place; a search lists every match flat.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const toggleMovement = (name: string) =>
    setOpened((o) => {
      const next = new Set(o);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  const rows = useMemo(() => movementRows(shown, opened, !query.trim()), [shown, opened, query]);
  return { query, setQuery, group, setGroup, shown, rows, toggleMovement };
}

/** A movement's row: its name and how many ways; tap to show or hide them. */
export function MovementHeader({ name, count, open, onPress }: { name: string; count: number; open: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${name}, ${count} ways`}
      testID="movement-row"
      style={({ pressed }) => [styles.movement, { borderBottomColor: c.border, backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
    >
      <T weight="600" style={{ flex: 1 }}>
        {name} · {count} ways
      </T>
      <T muted>{open ? '▴' : '▾'}</T>
    </Pressable>
  );
}

export function ExerciseFilterBar({
  query,
  setQuery,
  group,
  setGroup,
}: Pick<ReturnType<typeof useExerciseFilter>, 'query' | 'setQuery' | 'group' | 'setGroup'>) {
  return (
    <>
      <Field
        value={query}
        onChangeText={setQuery}
        placeholder="Search, e.g. db row"
        accessibilityLabel="Search exercises"
        autoCorrect={false}
        testID="exercise-search"
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} keyboardShouldPersistTaps="handled">
        <FilterChip label="All" active={group == null} onPress={() => setGroup(null)} />
        {GROUPS.map((g) => (
          <FilterChip key={g} label={g} active={group === g} onPress={() => setGroup(group === g ? null : g)} />
        ))}
      </ScrollView>
    </>
  );
}

/** The ▶ button on an exercise row: opens the preview sheet without picking the row. */
export function PreviewButton({ name, onPress }: { name: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Preview ${name}`}
      hitSlop={6}
      style={({ pressed }) => [styles.preview, { backgroundColor: pressed ? c.border : c.surfaceAlt }]}
      testID="exercise-preview"
    >
      <T weight="700" color={c.accentInk}>
        ▶
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 36, justifyContent: 'center' },
  movement: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  preview: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
