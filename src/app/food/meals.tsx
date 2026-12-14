/** Saved meals: tap one to rename it, change its items or delete it. */
import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState, ListItem } from '@/components/ui';
import { listSavedMeals, type SavedMealSummary } from '@/db/savedMeals';
import { formatKcal } from '@/lib/nutrition';
import { space, useTheme } from '@/theme';

export default function SavedMeals() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const [meals, setMeals] = useState<SavedMealSummary[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      void listSavedMeals(db).then(setMeals);
    }, [db]),
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Saved meals" />
      <FlatList
        data={meals ?? []}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}
        ListEmptyComponent={
          meals == null ? undefined : (
            <EmptyState
              title="No saved meals yet"
              message="Log a meal, then open its ⋯ menu on the Food tab and choose Save as meal. You can add it to any meal in one tap."
            />
          )
        }
        renderItem={({ item: m }) => (
          <ListItem
            title={m.name}
            subtitle={`${m.count} ${m.count === 1 ? 'item' : 'items'} · ${formatKcal(m.kcal)} kcal`}
            onPress={() => router.push({ pathname: '/food/meal/[id]', params: { id: m.id } })}
          />
        )}
      />
    </SafeAreaView>
  );
}
