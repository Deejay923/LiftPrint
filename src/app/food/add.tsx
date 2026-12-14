/**
 * Add food: search what you've used or made, then tap the row to choose an amount or "+" to add the
 * last amount in one tap. ?date=&meal= adds to the diary; ?for=savedMeal hands the pick to the
 * saved-meal editor instead. Stage 6 adds online search and barcodes under the search box.
 */
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { Button, EmptyState, Field, Row, Segmented, T } from '@/components/ui';
import { addFoodEntry } from '@/db/diary';
import { getFood, listMyFoods, listRecentFoods, searchLocalFoods, type Food } from '@/db/foods';
import { useOnlineSearch } from '@/hooks/useOnlineSearch';
import { SOURCE_LABEL, failureMessage, saveOnlineFood, usdaEnabled, type OnlineFood } from '@/lib/foodSources';
import { addSavedMealToDiary, listSavedMeals, type SavedMealSummary } from '@/db/savedMeals';
import { MEAL_LABEL, parseMeal } from '@/db/types';
import { toLocalDate } from '@/lib/dates';
import { snapshotOf } from '@/lib/foodItems';
import { amountLabel, defaultPortion, formatKcal, nutrientsFor, servingLabel } from '@/lib/nutrition';
import { foodPickResult } from '@/state/foodPickResult';
import { space, touch, useTheme } from '@/theme';

type Tab = 'recent' | 'mine' | 'meals';

export default function AddFood() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const params = useLocalSearchParams<{ date?: string; meal?: string; for?: string }>();
  const forMeal = params.for === 'savedMeal';
  const date = params.date ?? toLocalDate();
  const meal = parseMeal(params.meal);

  const [tab, setTab] = useState<Tab>('recent');
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<Food[]>([]);
  const [mine, setMine] = useState<Food[]>([]);
  const [meals, setMeals] = useState<SavedMealSummary[]>([]);
  const [results, setResults] = useState<Food[] | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  /** Foods already saved locally, so the online section doesn't list them twice. */
  const have = useMemo(() => new Set((results ?? []).filter((f) => f.source_id).map((f) => `${f.source}:${f.source_id}`)), [results]);
  const online = useOnlineSearch(query, have);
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
    searchLocalFoods(db, text)
      .then((r) => {
        if (queryRef.current === text) setResults(r);
      })
      .catch(() => {
        if (queryRef.current === text) setResults([]);
      });
  };

  const openFood = (f: Food) =>
    router.push({
      pathname: '/food/detail',
      params: forMeal ? { foodId: f.id, for: 'savedMeal' } : { foodId: f.id, date, meal },
    });

  const flashAdded = (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setJustAdded(id);
    setTimeout(() => setJustAdded((cur) => (cur === id ? null : cur)), 1200);
  };

  /** One tap: the amount used last time (or 1 serving / 100 g). */
  const quickAdd = async (f: Food) => {
    try {
      const { quantity, unit } = defaultPortion(f);
      if (forMeal) {
        foodPickResult.add(snapshotOf(f, quantity, unit));
        router.back();
        return;
      }
      await addFoodEntry(db, { date, meal, food: f, quantity, unit });
      flashAdded(f.id);
      void load();
    } catch (e) {
      Dialog.alert("Couldn't add that", e instanceof Error ? e.message : String(e));
    }
  };

  /** Saves the online food (once) and opens it; "+" adds the default amount straight away. */
  const openOnline = async (o: OnlineFood) => {
    if (opening) return;
    setOpening(true);
    try {
      openFood({ id: await saveOnlineFood(db, o) } as Food);
    } catch (e) {
      Dialog.alert("Couldn't open that", e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(false);
    }
  };

  const quickAddOnline = async (o: OnlineFood) => {
    if (opening) return;
    setOpening(true);
    try {
      const id = await saveOnlineFood(db, o);
      const f = (await getFood(db, id))!;
      await quickAdd(f);
      flashAdded(`${o.source}:${o.source_id}`);
    } catch (e) {
      Dialog.alert("Couldn't add that", e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(false);
    }
  };

  const addMeal = async (m: SavedMealSummary) => {
    try {
      if ((await addSavedMealToDiary(db, m.id, date, meal)) === 0) {
        Dialog.alert('Nothing to add', `${m.name} has no items. Tap it to add some.`);
        return;
      }
      flashAdded(m.id);
      void load();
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
    const label = amountLabel({ ...p, unit_label: servingLabel(f, p.unit) });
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

  const renderOnline = (o: OnlineFood) => {
    const p = defaultPortion(o);
    const n = nutrientsFor(o, p.quantity, p.unit);
    const label = amountLabel({ ...p, unit_label: servingLabel(o, p.unit) });
    const id = `${o.source}:${o.source_id}`;
    const source = [SOURCE_LABEL[o.source], ...(o.alsoOn ?? []).map((s) => `also ${SOURCE_LABEL[s]}`)].join(' · ');
    return (
      <Row key={id} style={[styles.row, { borderBottomColor: c.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${o.name}${o.brand ? `, ${o.brand}` : ''}. ${source}. Choose amount`}
          onPress={() => void openOnline(o)}
          style={{ flex: 1, minHeight: touch.large, justifyContent: 'center' }}
        >
          <T weight="500" numberOfLines={1}>
            {o.name}
          </T>
          <T variant="small" muted numberOfLines={1}>
            {[o.brand, label, `${formatKcal(n.kcal)} kcal`].filter(Boolean).join(' · ')}
          </T>
          <T variant="caption" color={o.suspect ? c.danger : c.textMuted} numberOfLines={1}>
            {source}
            {o.suspect ? ' · Check the label' : ''}
          </T>
        </Pressable>
        <PlusButton added={justAdded === id} label={`Add ${o.name}, ${label}`} onPress={() => void quickAddOnline(o)} />
      </Row>
    );
  };

  const onlineSection = searching ? (
    <View testID="online-results">
      {online.foods.length > 0 ? (
        <T variant="small" muted weight="600" style={{ paddingTop: space.md }}>
          Online
        </T>
      ) : null}
      {online.foods.map(renderOnline)}
      {online.usda.state === 'loading' ? <T variant="small" muted style={styles.note}>Searching USDA…</T> : null}
      {online.off.state === 'loading' ? <T variant="small" muted style={styles.note}>Searching Open Food Facts…</T> : null}
      {online.usda.state === 'error' ? (
        <Row style={styles.note}>
          <T variant="small" muted style={{ flex: 1 }}>{failureMessage('USDA', online.usda.failure!)}</T>
          <Button title="Try again" variant="ghost" onPress={online.retryUsda} />
        </Row>
      ) : null}
      {online.off.state === 'error' ? (
        <Row style={styles.note}>
          <T variant="small" muted style={{ flex: 1 }}>{failureMessage('Open Food Facts', online.off.failure!)}</T>
          <Button title="Try again" variant="ghost" onPress={online.searchOff} />
        </Row>
      ) : null}
      {online.off.state === 'idle' ? (
        <Button title={`Search Open Food Facts for “${query.trim()}”`} variant="secondary" onPress={online.searchOff} testID="search-off" style={{ marginTop: space.md }} />
      ) : null}
      {online.off.state === 'done' && online.usda.state !== 'loading' && online.foods.length === 0 ? (
        <T variant="small" muted style={styles.note}>
          {usdaEnabled() ? 'Nothing found online.' : 'Nothing found on Open Food Facts.'}
        </T>
      ) : null}
    </View>
  ) : undefined;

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
          <Row style={{ alignItems: 'flex-start' }}>
            <Field
              placeholder="Search foods"
              value={query}
              onChangeText={onQuery}
              onSubmitEditing={online.searchOff}
              autoCorrect={false}
              returnKeyType="search"
              testID="food-search"
              accessibilityLabel="Search foods"
              style={{ flex: 1 }}
            />
            <Button
              title="Scan"
              variant="secondary"
              testID="scan-barcode"
              accessibilityLabel="Scan a barcode"
              onPress={() => router.push({ pathname: '/food/scan', params: forMeal ? { for: 'savedMeal' } : { date, meal } })}
            />
          </Row>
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
            ListFooterComponent={onlineSection}
            ListEmptyComponent={
              <EmptyState
                title={searching ? `No match for “${query.trim()}” in your foods` : tab === 'mine' ? 'No foods of your own yet' : 'No foods yet'}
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
  note: { paddingVertical: space.sm, alignItems: 'center' },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, gap: space.md },
  plus: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: space.sm, padding: space.lg, borderTopWidth: StyleSheet.hairlineWidth },
});
