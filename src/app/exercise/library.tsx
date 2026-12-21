/**
 * Every exercise, searchable and filtered by muscle group (opened from the Workout tab).
 * Tapping a row opens its page; ▶ gives a quick preview.
 */
import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExerciseFilterBar, MovementListRow, PreviewButton, useExerciseFilter, type MovementRow } from '@/components/ExerciseFilters';
import { ExercisePreviewSheet } from '@/components/ExercisePreviewSheet';
import { Row, T } from '@/components/ui';
import { WayChooser } from '@/components/WayChooser';
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '@/data/exercises';
import { figureFor } from '@/data/figures';
import { listExercises, loadLastDone, type ExerciseRow } from '@/db/exercises';
import { radius, space, touch, useTheme } from '@/theme';

export default function ExerciseLibrary() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const [all, setAll] = useState<ExerciseRow[]>([]);
  const [preview, setPreview] = useState<ExerciseRow | null>(null);
  const [lastDone, setLastDone] = useState<ReadonlyMap<string, number>>(new Map());
  const [chooser, setChooser] = useState<MovementRow | null>(null);
  const filter = useExerciseFilter(all, lastDone);

  useEffect(() => {
    void listExercises(db).then(setAll);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void loadLastDone(db).then(setLastDone);
    }, [db]),
  );

  const open = (id: string) => router.push({ pathname: '/exercise/[id]', params: { id } });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={styles.top}>
          <Row>
            <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={styles.iconBtn}>
              <T variant="title">‹</T>
            </Pressable>
            <T variant="title" style={{ flex: 1 }}>
              Exercises
            </T>
            <T variant="small" muted>
              {filter.count}
            </T>
          </Row>
          <ExerciseFilterBar {...filter} />
        </View>
        <FlatList
          data={filter.rows}
          keyExtractor={(r) => (r.kind === 'movement' ? `m:${r.name}` : r.exercise.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl * 2 }}
          ListEmptyComponent={
            <T muted center style={{ paddingVertical: space.xl }}>
              No match for “{filter.query}”.
            </T>
          }
          renderItem={({ item: row }) => {
            if (row.kind === 'movement') return <MovementListRow row={row} onOpen={() => setChooser(row)} />;
            const item = row.exercise;
            return (
            <Pressable
              onPress={() => open(item.id)}
              accessibilityRole="button"
              accessibilityLabel={item.name}
              style={({ pressed }) => [styles.item, { borderBottomColor: c.border, backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
            >
              <View style={{ flex: 1 }}>
                <T weight="500">{item.name}</T>
                <T variant="small" muted>
                  {MUSCLE_LABEL[item.primary_muscle] ?? item.primary_muscle} · {EQUIPMENT_LABEL[item.equipment] ?? item.equipment}
                  {figureFor(item.id) ? ' · animated' : ''}
                  {item.is_custom ? ' · custom' : ''}
                </T>
              </View>
              <PreviewButton name={item.name} onPress={() => setPreview(item)} />
            </Pressable>
            );
          }}
        />
      </KeyboardAvoidingView>
      <WayChooser
        visible={chooser != null}
        wayIds={chooser?.ways.map((w) => w.id) ?? []}
        preset={chooser?.preset}
        lastDone={lastDone}
        actionLabel="Open"
        onChoose={open}
        onClose={() => setChooser(null)}
      />
      <ExercisePreviewSheet
        exercise={preview}
        onOpenPage={() => {
          const id = preview!.id;
          setPreview(null);
          open(id);
        }}
        onClose={() => setPreview(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: space.lg, gap: space.sm, paddingBottom: space.sm },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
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
});
