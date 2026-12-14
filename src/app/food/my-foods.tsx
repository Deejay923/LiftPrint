/** Foods you created, A–Z, with search. */
import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, EmptyState, Field, ListItem } from '@/components/ui';
import { listMyFoods, type Food } from '@/db/foods';
import { formatKcal } from '@/lib/nutrition';
import { matchesSearch } from '@/lib/search';
import { space, useTheme } from '@/theme';

export default function MyFoods() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [query, setQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      void listMyFoods(db).then(setFoods);
    }, [db]),
  );
  const shown = useMemo(() => (foods ?? []).filter((f) => !query.trim() || matchesSearch(`${f.brand ?? ''} ${f.name}`, query)), [foods, query]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="My foods" right={<Button title="Create" variant="ghost" onPress={() => router.push('/food/custom')} testID="create-food" />} />
      <FlatList
        data={shown}
        keyExtractor={(f) => f.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}
        ListHeaderComponent={foods && foods.length > 0 ? <View style={{ paddingBottom: space.sm }}><Field placeholder="Search my foods" value={query} onChangeText={setQuery} autoCorrect={false} /></View> : undefined}
        ListEmptyComponent={
          foods == null ? undefined : (
            <EmptyState
              title={foods.length === 0 ? 'No foods yet' : 'No match'}
              message={foods.length === 0 ? 'Foods you create from a nutrition label are kept here.' : undefined}
              action={foods.length === 0 ? <Button title="Create food" onPress={() => router.push('/food/custom')} /> : undefined}
            />
          )
        }
        renderItem={({ item: f }) => (
          <ListItem
            title={f.name}
            subtitle={[f.brand, f.base === 'serving' ? `${formatKcal(f.kcal)} kcal per serving` : `${formatKcal(f.kcal)} kcal per 100 ${f.base}`].filter(Boolean).join(' · ')}
            onPress={() => router.push({ pathname: '/food/custom', params: { id: f.id } })}
          />
        )}
      />
    </SafeAreaView>
  );
}
