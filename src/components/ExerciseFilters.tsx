import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Field, T } from '@/components/ui';
import { MUSCLE_GROUP, type MuscleGroup } from '@/data/exercises';
import type { ExerciseRow } from '@/db/exercises';
import { exerciseListRows, type ExerciseListRow } from '@/lib/exerciseSearch';
import { useMovementView } from '@/state/MovementsContext';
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

export function useExerciseFilter(all: readonly ExerciseRow[], lastDone: ReadonlyMap<string, number>) {
  const view = useMovementView();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  // The group chip narrows first; the engine caches per row object, so `all` keeps its objects.
  const groupFiltered = useMemo(() => (group ? all.filter((e) => MUSCLE_GROUP[e.primary_muscle] === group) : all), [all, group]);
  const rows = useMemo(() => exerciseListRows(groupFiltered, query, lastDone, view), [groupFiltered, query, lastDone, view]);
  /** Exercises behind the rows (a movement row counts all its ways). */
  const count = useMemo(() => rows.reduce((n, r) => n + (r.kind === 'movement' ? r.ways.length : 1), 0), [rows]);
  return { query, setQuery, group, setGroup, rows, count };
}

/**
 * The label of a movement row:
 * - unscoped: "Row · 23 ways"
 * - scoped with a preset: "Row · Cable · 3 ways"
 * - scoped without a preset: "Row · 10 of 23 ways"
 */
export function movementRowTitle(row: Pick<MovementRow, 'name' | 'scoped' | 'preset' | 'ways' | 'total'>): string {
  const preset = Object.values(row.preset);
  if (row.scoped && preset.length === 0) return `${row.name} · ${row.ways.length} of ${row.total} ways`;
  return [row.name, ...(row.scoped ? preset : []), `${row.ways.length} ways`].join(' · ');
}

export type ListRow = ExerciseListRow<ExerciseRow>;
export type MovementRow = Extract<ListRow, { kind: 'movement' }>;

/**
 * A movement's row: its name and how many ways. Tapping opens the way chooser; the + (only when
 * one of its ways was done before) acts on the last-done way at once.
 */
export function MovementListRow({ row, onOpen, onQuickAdd, quickAddSelected }: { row: MovementRow; onOpen: () => void; onQuickAdd?: () => void; quickAddSelected?: boolean }) {
  const { c } = useTheme();
  const view = useMovementView();
  const title = movementRowTitle(row);
  const lastLabel = row.last ? (view.wayOf(row.last.id)?.way.label ?? row.last.name) : null;
  return (
    <View style={[styles.movement, { borderBottomColor: c.border }]}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${title}. Choose a way`}
        testID="movement-row"
        style={({ pressed }) => [styles.movementMain, { backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
      >
        <View style={{ flex: 1 }}>
          <T weight="600">{title}</T>
          {lastLabel ? (
            <T variant="small" muted>
              last: {lastLabel}
            </T>
          ) : null}
        </View>
        <T muted>▾</T>
      </Pressable>
      {row.last && onQuickAdd ? (
        <Pressable
          onPress={onQuickAdd}
          accessibilityRole="button"
          accessibilityLabel={`${quickAddSelected ? 'Remove' : 'Add'} ${row.last.name}`}
          hitSlop={6}
          testID="movement-quick-add"
          style={[styles.quick, { backgroundColor: quickAddSelected ? c.accent : c.surfaceAlt }]}
        >
          <T weight="700" color={quickAddSelected ? c.accentText : c.accentInk}>
            {quickAddSelected ? '✓' : '+'}
          </T>
        </Pressable>
      ) : null}
    </View>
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
  movement: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth },
  movementMain: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: space.sm },
  quick: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: space.xs },
  preview: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
