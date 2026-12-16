/**
 * Add food: search what you've used or made, then tap the row to choose an amount or "+" to add the
 * last amount in one tap. ?date=&meal= adds to the diary; ?for=savedMeal hands the pick to the
 * saved-meal editor instead. Stage 6 adds online search and barcodes under the search box.
 */
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { Button, EmptyState, Field, Row, Segmented, T } from '@/components/ui';
import { addFoodEntry } from '@/db/diary';
import { getFood, listMyFoods, listRecentChains, listRecentFoods, searchLocalFoods, type Food } from '@/db/foods';
import { useOnlineSearch, type SourceStatus } from '@/hooks/useOnlineSearch';
import type { BundledFood } from '@/lib/foodSources/bundled';
import type { RestaurantFood } from '@/lib/foodSources/restaurants';
import { SOURCE_LABEL, failureMessage, onlineKey, saveOnlineFood, usdaEnabled, type OnlineFood } from '@/lib/foodSources';
import { addSavedMealEntries, listSavedMeals, type SavedMealSummary } from '@/db/savedMeals';
import { forgetInserted } from '@/db/undo';
import { MEAL_LABEL, parseMeal } from '@/db/types';
import { toLocalDate } from '@/lib/dates';
import { snapshotOf } from '@/lib/foodItems';
import { amountLabel, defaultPortion, formatKcal, nutrientsFor, servingLabel } from '@/lib/nutrition';
import { diaryEvents } from '@/state/events';
import { foodPickResult } from '@/state/foodPickResult';
import { useUndo } from '@/state/UndoContext';
import { space, touch, useTheme } from '@/theme';
import { logError } from '@/lib/errorLog';

type Tab = 'recent' | 'mine' | 'meals';

export default function AddFood() {
  const db = useSQLiteContext();
  const { showUndo } = useUndo();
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
  const [chains, setChains] = useState<{ slug: string; name: string }[]>([]);
  const [results, setResults] = useState<Food[] | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  /** One online action at a time: a ref, so two quick taps in the same render can't both start. */
  const opening = useRef(false);
  /** Foods already saved locally, so the online section doesn't list them twice. */
  const have = useMemo(() => new Set((results ?? []).filter((f) => f.source_id).map(onlineKey)), [results]);
  const online = useOnlineSearch(query, have);
  /** The newest query, so a slow search for older text can't replace newer results. */
  const queryRef = useRef('');

  const load = useCallback(async () => {
    const [r, m, s, ch] = await Promise.all([listRecentFoods(db), listMyFoods(db), listSavedMeals(db), listRecentChains(db)]);
    setRecent(r);
    setMine(m);
    setMeals(s);
    setChains(ch);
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
      .catch((e: unknown) => {
        logError('food search', e);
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

  /** One tap: the amount used last time (or 1 serving / 100 g). `flashId` is the row that shows the tick. */
  const quickAdd = async (f: Food, flashId = f.id) => {
    try {
      const { quantity, unit } = defaultPortion(f);
      if (forMeal) {
        foodPickResult.add(snapshotOf(f, quantity, unit));
        router.back();
        return;
      }
      await addFoodEntry(db, { date, meal, food: f, quantity, unit });
      flashAdded(flashId);
      void load();
    } catch (e) {
      Dialog.alert("Couldn't add that", e instanceof Error ? e.message : String(e));
    }
  };

  /** Runs one online action at a time: saving a food can take a moment (it may fetch servings first). */
  const whileOpening = async (failTitle: string, job: () => Promise<void>) => {
    if (opening.current) return;
    opening.current = true;
    try {
      await job();
    } catch (e) {
      Dialog.alert(failTitle, e instanceof Error ? e.message : String(e));
    } finally {
      opening.current = false;
    }
  };

  /** Saves the online food (once) and opens it. */
  const openOnline = (o: OnlineFood) =>
    whileOpening("Couldn't open that", async () => openFood({ id: await saveOnlineFood(db, o) } as Food));

  /** "+" on an online row: saves it, then adds the default amount. quickAdd reports its own failures. */
  const quickAddOnline = (o: OnlineFood) =>
    whileOpening("Couldn't add that", async () => {
      const f = await getFood(db, await saveOnlineFood(db, o));
      if (!f) throw new Error('The food could not be saved.');
      await quickAdd(f, onlineKey(o));
    });

  const addMeal = async (m: SavedMealSummary) => {
    try {
      const ids = await addSavedMealEntries(db, m.id, date, meal);
      if (ids.length === 0) {
        Dialog.alert('Nothing to add', `${m.name} has no items. Tap it to add some.`);
        return;
      }
      showUndo(`Added ${m.name}`, async () => {
        await forgetInserted(db, 'diary_entries', ids);
        diaryEvents.emit();
      });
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

  const openChain = (slug: string) =>
    router.push({ pathname: '/food/restaurant/[slug]', params: { slug, ...(forMeal ? { for: 'savedMeal' } : { date, meal }) } });

  const renderOnline = (o: OnlineFood | BundledFood | RestaurantFood) => {
    const short = 'shortName' in o ? o.shortName : null;
    const restaurant = o.source === 'restaurant' ? (o as RestaurantFood) : null;
    const p = defaultPortion(o);
    const n = nutrientsFor(o, p.quantity, p.unit);
    const label = amountLabel({ ...p, unit_label: servingLabel(o, p.unit) });
    const id = onlineKey(o);
    const source = restaurant
      ? restaurant.caption
      : [short ? 'USDA generic' : SOURCE_LABEL[o.source], ...(o.alsoOn ?? []).map((s) => `also ${SOURCE_LABEL[s]}`)].join(' · ');
    return (
      <Row key={id} style={[styles.row, { borderBottomColor: c.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${o.name}${o.brand ? `, ${o.brand}` : ''}. ${source}. Choose amount`}
          onPress={() => void openOnline(o)}
          style={{ flex: 1, minHeight: touch.large, justifyContent: 'center' }}
        >
          <T weight="500" numberOfLines={1}>
            {short ?? o.name}
          </T>
          <T variant="small" muted numberOfLines={1}>
            {[restaurant ? null : o.brand, label, `${formatKcal(n.kcal)} kcal`].filter(Boolean).join(' · ')}
          </T>
          <T variant="caption" color={o.suspect ? c.danger : c.textMuted} numberOfLines={1}>
            {source}
            {short && short !== o.name ? ` · ${o.name}` : ''}
            {o.suspect ? ' · Check the label' : ''}
          </T>
        </Pressable>
        <PlusButton added={justAdded === id} label={`Add ${o.name}, ${label}`} onPress={() => void quickAddOnline(o)} />
      </Row>
    );
  };

  /** The "Searching…" note or the failure message with a retry, for one online source. */
  const sourceStatus = (label: string, s: SourceStatus, retry: () => void) =>
    s.state === 'loading' ? (
      <T variant="small" muted style={styles.note}>Searching {label}…</T>
    ) : s.state === 'error' ? (
      <Row style={styles.note}>
        <T variant="small" muted style={{ flex: 1 }}>{failureMessage(label, s.failure!)}</T>
        <Button title="Try again" variant="ghost" onPress={retry} />
      </Row>
    ) : null;

  const restaurantSection =
    online.restaurants.length > 0 ? (
      <View testID="restaurant-results">
        <T variant="small" muted weight="600" style={{ paddingTop: space.md }}>
          Restaurants
        </T>
        {online.restaurants.map(renderOnline)}
        {online.restaurantChain ? (
          <Button
            title={`See the whole ${online.restaurantChain.name} menu`}
            variant="ghost"
            testID="restaurant-menu-link"
            onPress={() => openChain(online.restaurantChain!.slug)}
          />
        ) : null}
      </View>
    ) : null;
  const genericSection =
    online.generic.length > 0 ? (
      <View testID="generic-results">
        <T variant="small" muted weight="600" style={{ paddingTop: space.md }}>
          USDA generic foods
        </T>
        {online.generic.map(renderOnline)}
      </View>
    ) : null;

  const onlineSection = searching ? (
    <View testID="online-results">
      {/* Naming a chain puts its menu first; otherwise generic foods lead and restaurants follow. */}
      {online.restaurantChain ? restaurantSection : null}
      {genericSection}
      {online.restaurantChain ? null : restaurantSection}
      {online.foods.length > 0 ? (
        <T variant="small" muted weight="600" style={{ paddingTop: space.md }}>
          Online
        </T>
      ) : null}
      {online.foods.map(renderOnline)}
      {sourceStatus(SOURCE_LABEL.usda, online.usda, online.retryUsda)}
      {sourceStatus(SOURCE_LABEL.off, online.off, online.searchOff)}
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

  /** Chains you've logged from lately: one tap to their menu. */
  const chipRow =
    chains.length > 0 ? (
      <View style={{ paddingTop: space.sm }}>
        <T variant="small" muted weight="600">
          Restaurants
        </T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm, paddingVertical: space.sm }} testID="chain-chips">
          {chains.map((ch) => (
            <Pressable
              key={ch.slug}
              accessibilityRole="button"
              accessibilityLabel={`${ch.name} menu`}
              testID={`chain-chip-${ch.slug}`}
              onPress={() => openChain(ch.slug)}
              style={[styles.chip, { backgroundColor: c.surfaceAlt, borderColor: c.border }]}
            >
              <T variant="small" weight="500">
                {ch.name}
              </T>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    ) : null;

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
            ListHeaderComponent={searching || tab !== 'recent' ? undefined : (chipRow ?? undefined)}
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
  chip: { minHeight: touch.min, paddingHorizontal: space.lg, borderRadius: touch.min / 2, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  plus: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: space.sm, padding: space.lg, borderTopWidth: StyleSheet.hairlineWidth },
});
