/** Every finished workout, newest first, grouped by month and loaded a page at a time. */
import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, Row, T } from '@/components/ui';
import { WorkoutListRow } from '@/components/WorkoutListRow';
import { listWorkouts, workoutCountsByMonth, type WorkoutCursor, type WorkoutListItem } from '@/db/history';
import { parseLocalDate } from '@/lib/dates';
import { historyEvents } from '@/state/historyEvents';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

const PAGE = 20;

/** "December 2026" for a 'YYYY-MM' key. */
function monthLabel(key: string): string {
  return parseLocalDate(`${key}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export default function History() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const [items, setItems] = useState<WorkoutListItem[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [next, setNext] = useState<WorkoutCursor | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  /** Bumped on every reload, so a page that arrives late from an older load is dropped. */
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const gen = ++generation.current;
    const [page, byMonth] = await Promise.all([listWorkouts(db, { limit: PAGE }), workoutCountsByMonth(db)]);
    if (gen !== generation.current) return;
    setItems(page.items);
    setNext(page.next);
    setCounts(byMonth);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  useEffect(() => historyEvents.subscribe(() => void reload()), [reload]);

  const loadMore = async () => {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    const gen = generation.current;
    try {
      const page = await listWorkouts(db, { cursor: next, limit: PAGE });
      if (gen !== generation.current) return;
      setItems((list) => [...(list ?? []), ...page.items]);
      setNext(page.next);
    } finally {
      setLoadingMore(false);
    }
  };

  const sections = useMemo(() => {
    const out: { key: string; title: string; data: WorkoutListItem[] }[] = [];
    for (const item of items ?? []) {
      const key = item.workout.local_date.slice(0, 7);
      const last = out[out.length - 1];
      if (last?.key === key) last.data.push(item);
      else out.push({ key, title: monthLabel(key), data: [item] });
    }
    return out;
  }, [items]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <Row style={[styles.header, { borderBottomColor: c.border }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={styles.iconBtn}>
          <T variant="title">‹</T>
        </Pressable>
        <T variant="title" style={{ flex: 1 }}>
          History
        </T>
      </Row>
      {items && items.length === 0 ? (
        <EmptyState title="No workouts yet" message="Finished workouts show up here." />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.workout.id}
          contentContainerStyle={styles.content}
          stickySectionHeadersEnabled={false}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          renderSectionHeader={({ section }) => (
            <T variant="small" muted weight="700" style={styles.month} testID="history-month">
              {section.title.toUpperCase()} · {counts[section.key] ?? section.data.length}{' '}
              {(counts[section.key] ?? section.data.length) === 1 ? 'WORKOUT' : 'WORKOUTS'}
            </T>
          )}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
              <WorkoutListRow item={item} unit={settings.unit} />
            </View>
          )}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={c.textMuted} style={{ margin: space.lg }} /> : undefined}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: space.md, gap: space.sm, paddingBottom: space.xxl * 2 },
  month: { marginTop: space.md, marginBottom: space.xs },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
