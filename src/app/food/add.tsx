/**
 * Add food: search what you've used or made, then tap the row to choose an amount or "+" to add the
 * last amount in one tap. ?date=&meal= adds to the diary; ?for=savedMeal hands the pick to the
 * saved-meal editor instead. Stage 6 adds online search and barcodes under the search box.
 */
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { Button, EmptyState, Field, Row, Segmented, T } from '@/components/ui';
import { addFoodEntry } from '@/db/diary';
import { listMyFoods, listRecentFoods, searchLocalFoods, type Food } from '@/db/foods';
import { addSavedMealToDiary, listSavedMeals, type SavedMealSummary } from '@/db/savedMeals';
import { MEAL_LABEL, MEALS, type MealType } from '@/db/types';
import { amountLabel, defaultPortion, formatKcal, nutrientsFor, unitOptions } from '@/lib/nutrition';
import { toLocalDate } from '@/lib/dates';
import { foodPickResult } from '@/state/foodPickResult';
import { itemFromFood } from '@/lib/foodItems';
import { space, touch, useTheme } from '@/theme';

type Tab = 'recent' | 'mine' | 'meals';

export default function AddFood() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const params = useLocalSearchParams<{ date?: string; meal?: string; for?: string }>();
  const forMeal = params.for === 'savedMeal';
  const date = params.date ?? toLocalDate();
  const meal: MealType = (MEALS as string[]).includes(params.meal ?? '') ? (params.meal as MealType) : 'snacks';

  const [tab, setTab] = useState<Tab>('recent');
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<Food[]>([]);
  const [mine, setMine] = useState<Food[]>([]);
  const [meals, setMeals] = useState<SavedMealSummary[]>([]);
  const [results, setResults] = useState<Food[] | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  /** The newest query, so a slow search for older text can't replace newer results. */
  const queryRef = useRef('');

  const load = useCallback(async () => {
    const [r, m, s] = await Promise.all([listRecentFoods(db), listMyFoods(db), listSavedMeals(db)]);
    setRecent(r);
    setMine(m);
    setMeals(s);
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onQuery = (text: string) => {
    setQuery(text);
    queryRef.current = text;
    if (!text.trim()) return setResults(null);
    void searchLocalFoods(db, text).then((r) => {
      if (queryRef.current === text) setResults(r);
    });
  };

  const openFood = (f: Food) =>
    router.push({
      pathname: '/food/detail',
      params: forMeal ? { foodId: f.id, for: 'savedMeal' } : { foodId: f.id, date, meal },
    });

  /** One tap: the amount used last time (or 1 serving / 100 g). */
  const quickAdd = async (f: Food) => {
    try {
      const { quantity, unit } = defaultPortion(f);
      if (forMeal) {
        foodPickResult.add(itemFromFood(f, quantity, unit));
        router.back();
        return;
      }
      await addFoodEntry(db, { date, meal, food: f, quantity, unit });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setJustAdded(f.id);
      setTimeout(() => setJustAdded((cur) => (cur === f.id ? null : cur)), 1200);
      void load();
    } catch (e) {
      Dialog.alert("Couldn't add that", e instanceof Error ? e.message : String(e));
    }
  };

  const addMeal = async (m: SavedMealSummary) => {
    try {
      await addSavedMealToDiary(db, m.id, date, meal);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setJustAdded(m.id);
      setTimeout(() => setJustAdded((cur) => (cur === m.id ? null : cur)), 1200);
    } catch (e) {
      Dialog.alert("Couldn't add that meal", e instanceof Error ? e.message : String(e));
    }
  };

  const searching = query.trim().length > 0;
  const foods = searching ? (results ?? []) : tab === 'mine' ? mine : recent;
  const showMeals = !searching && tab === 'meals' && !forMeal;
  const tabs: { label: string; value: Tab }[] = [
    { label: 'Recent', value: 'recent' },
    { label: 'My foods', value: 'mine' },
    ...(forMeal ? [] : [{ label: 'Meals', value: 'meals' as Tab }]),
  ];

  const renderFood = ({ item: f }: { item: Food }) => {
    const p = defaultPortion(f);
    const n = nutrientsFor(f, p.quantity, p.unit);
    const label = amountLabel({
      quantity: p.quantity,
      unit: p.unit,
      unit_label: p.unit.startsWith('s:') ? unitOptions(f).find((o) => o.key === p.unit)?.label ?? null : null,
    });
    return (
      <Row style={[styles.row, { borderBottomColor: c.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${f.name}${f.brand ? `, ${f.brand}` : ''}. Choose amount`}
          onPress={() => openFood(f)}
          style={{ flex: 1, minHeight: touch.large, justifyContent: 'center' }}
        >
          <T weight="500" numberOfLines={1}>
            {f.name}
          </T>
          <T variant="small" muted numberOfLines={1}>
            {[f.brand, label, `${formatKcal(n.kcal)} kcal`].filter(Boolean).join(' · ')}
          </T>
        </Pressable>
        <PlusButton added={justAdded === f.id} label={`Add ${f.name}, ${label}`} onPress={() => void quickAdd(f)} />
      </Row>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ padding: space.lg, gap: space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Button title="Close" variant="ghost" onPress={() => router.back()} />
            <T variant="title">{forMeal ? 'Add to meal' : `Add to ${MEAL_LABEL[meal]}`}</T>
            <View style={{ width: 70 }} />
          </Row>
          <Field
            placeholder="Search your foods"
            value={query}
            onChangeText={onQuery}
            autoCorrect={false}
            returnKeyType="search"
            testID="food-search"
            accessibilityLabel="Search your foods"
          />
          {searching ? null : <Segmented options={tabs} value={tab} onChange={setTab} />}
        </View>

        {showMeals ? (
          <FlatList
            data={meals}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <EmptyState
                title="No saved meals yet"
                message="Log a meal, then open its ⋯ menu on the Food tab and choose Save as meal."
              />
            }
            renderItem={({ item: m }) => (
              <Row style={[styles.row, { borderBottomColor: c.border }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${m.name}. Edit meal`}
                  onPress={() => router.push({ pathname: '/food/meal/[id]', params: { id: m.id } })}
                  style={{ flex: 1, minHeight: touch.large, justifyContent: 'center' }}
                >
                  <T weight="500" numberOfLines={1}>
                    {m.name}
                  </T>
                  <T variant="small" muted>
                    {m.count} {m.count === 1 ? 'item' : 'items'} · {formatKcal(m.kcal)} kcal
                  </T>
                </Pressable>
                <PlusButton added={justAdded === m.id} label={`Add meal ${m.name}`} onPress={() => void addMeal(m)} />
              </Row>
            )}
          />
        ) : (
          <FlatList
            data={foods}
            keyExtractor={(f) => f.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <EmptyState
                title={searching ? `No match for “${query.trim()}”` : tab === 'mine' ? 'No foods of your own yet' : 'No foods yet'}
                message={
                  searching
                    ? 'Create it from its nutrition label.'
                    : 'Create one from a nutrition label, or Quick add calories. Foods you add show up here for next time.'
                }
              />
            }
            renderItem={renderFood}
          />
        )}

        <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.bg }]}>
          {forMeal ? null : (
            <Button
              title="Quick add"
              variant="secondary"
              style={{ flex: 1 }}
              testID="quick-add"
              onPress={() => router.push({ pathname: '/food/quick-add', params: { date, meal } })}
            />
          )}
          <Button
            title="Create food"
            style={{ flex: 1 }}
            testID="create-food"
            onPress={() =>
              router.push({
                pathname: '/food/custom',
                params: { ...(forMeal ? { for: 'savedMeal' } : { date, meal }), ...(searching ? { name: query.trim() } : {}) },
              })
            }
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PlusButton({ added, label, onPress }: { added: boolean; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.plus, { backgroundColor: added ? c.success : c.accent }]}
    >
      <T variant="title" color={added ? c.onSuccess : c.accentText}>
        {added ? '✓' : '+'}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg, paddingBottom: space.xxl * 2 },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, gap: space.md },
  plus: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: space.sm, padding: space.lg, borderTopWidth: StyleSheet.hairlineWidth },
});
