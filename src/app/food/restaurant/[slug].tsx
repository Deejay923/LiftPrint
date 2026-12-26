/**
 * One chain's whole menu from the offline bundle, grouped by category, with a filter box. "+" adds the
 * item the same way as everywhere else (?date=&meal= to the diary, ?for=savedMeal to the meal editor).
 */
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState, Field, Row, T } from '@/components/ui';
import { addFoodEntry } from '@/db/diary';
import { getFood } from '@/db/foods';
import { MEAL_LABEL, parseMeal } from '@/db/types';
import { toLocalDate } from '@/lib/dates';
import { onlineKey, saveOnlineFood } from '@/lib/foodSources';
import { openBundle } from '@/lib/foodSources/bundled';
import { CATEGORY_LABEL, chainMenu, type ChainInfo, type RestaurantFood } from '@/lib/foodSources/restaurants';
import { snapshotOf } from '@/lib/foodItems';
import { normaliseForSearch, searchWords } from '@/lib/foodSources/text';
import { amountLabel, defaultPortion, formatKcal, nutrientsFor, servingLabel } from '@/lib/nutrition';
import { foodPickResult } from '@/state/foodPickResult';
import { space, touch, useTheme } from '@/theme';
import { logError } from '@/lib/errorLog';

type Section = { title: string; data: RestaurantFood[] };

export default function ChainMenu() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const params = useLocalSearchParams<{ slug: string; date?: string; meal?: string; for?: string }>();
  const forMeal = params.for === 'savedMeal';
  const date = params.date ?? toLocalDate();
  const meal = parseMeal(params.meal);

  const [menu, setMenu] = useState<{ chain: ChainInfo; foods: RestaurantFood[] } | 'missing' | null>(null);
  const [query, setQuery] = useState('');
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let stale = false;
    void (async () => {
      const bundle = await openBundle();
      const m = bundle ? await chainMenu(bundle, params.slug).catch((e: unknown) => {
        logError('restaurant menu', e);
        return null;
      }) : null;
      if (!stale) setMenu(m ?? 'missing');
    })();
    return () => {
      stale = true;
    };
  }, [params.slug]);

  const sections = useMemo<Section[]>(() => {
    if (!menu || menu === 'missing') return [];
    const words = searchWords(query);
    const foods = words.length === 0 ? menu.foods : menu.foods.filter((f) => words.every((w) => normaliseForSearch(f.name).includes(w)));
    const out: Section[] = [];
    for (const f of foods) {
      const title = CATEGORY_LABEL[f.category];
      const last = out[out.length - 1];
      if (last?.title === title) last.data.push(f);
      else out.push({ title, data: [f] });
    }
    return out;
  }, [menu, query]);

  /** Saves the food (once) and runs `then` with the saved row, one action at a time. */
  const withSaved = async (o: RestaurantFood, failTitle: string, then: (id: string) => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await then(await saveOnlineFood(db, o));
    } catch (e) {
      Dialog.alert(failTitle, e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
    }
  };

  const open = (o: RestaurantFood) =>
    withSaved(o, "Couldn't open that", async (foodId) => {
      router.push({ pathname: '/food/detail', params: forMeal ? { foodId, for: 'savedMeal' } : { foodId, date, meal } });
    });

  const quickAdd = (o: RestaurantFood) =>
    withSaved(o, "Couldn't add that", async (id) => {
      const f = await getFood(db, id);
      if (!f) throw new Error('The food could not be saved.');
      const { quantity, unit } = defaultPortion(f);
      if (forMeal) {
        foodPickResult.add(snapshotOf(f, quantity, unit));
        router.back();
        router.back(); // the menu, then the add screen
        return;
      }
      await addFoodEntry(db, { date, meal, food: f, quantity, unit });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const key = onlineKey(o);
      setJustAdded(key);
      setTimeout(() => setJustAdded((cur) => (cur === key ? null : cur)), 1200);
    });

  const title = menu && menu !== 'missing' ? menu.chain.name : 'Menu';
  const caption = menu && menu !== 'missing' ? menu.foods[0]?.caption : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScreenHeader title={title} />
        {menu && menu !== 'missing' ? (
          <View style={{ padding: space.lg, gap: space.xs }}>
            <Field
              placeholder={`Filter ${title}`}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              testID="menu-filter"
              accessibilityLabel={`Filter ${title} menu`}
            />
            {caption ? (
              <T variant="caption" muted testID="menu-caption">
                {caption}
              </T>
            ) : null}
          </View>
        ) : null}
        {menu == null ? null : menu === 'missing' || sections.length === 0 ? (
          <EmptyState
            title={menu === 'missing' ? "This menu isn't available" : `No match for “${query.trim()}”`}
            message={menu === 'missing' ? 'The offline restaurant data could not be opened.' : 'Try fewer words.'}
          />
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(f) => f.source_id}
            keyboardShouldPersistTaps="handled"
            stickySectionHeadersEnabled={false}
            contentContainerStyle={styles.list}
            initialNumToRender={20}
            renderSectionHeader={({ section }) => (
              <T variant="small" muted weight="600" style={{ paddingTop: space.md, paddingBottom: space.xs }}>
                {section.title}
              </T>
            )}
            renderItem={({ item: o }) => {
              const p = defaultPortion(o);
              const n = nutrientsFor(o, p.quantity, p.unit);
              const label = amountLabel({ ...p, unit_label: servingLabel(o, p.unit) });
              const added = justAdded === onlineKey(o);
              return (
                <Row style={[styles.row, { borderBottomColor: c.border }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${o.name}, ${o.brand}. Choose amount`}
                    onPress={() => void open(o)}
                    style={{ flex: 1, minHeight: touch.large, justifyContent: 'center' }}
                  >
                    <T weight="500" numberOfLines={2}>
                      {o.name}
                    </T>
                    <T variant="small" muted numberOfLines={1}>
                      {[label, `${formatKcal(n.kcal)} kcal`].join(' · ')}
                    </T>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${o.name}, ${label}`}
                    testID={`menu-add-${o.name}`}
                    onPress={() => void quickAdd(o)}
                    style={[styles.plus, { backgroundColor: added ? c.success : c.accent }]}
                  >
                    <T variant="title" color={added ? c.onSuccess : c.accentText}>
                      {added ? '✓' : '+'}
                    </T>
                  </Pressable>
                </Row>
              );
            }}
          />
        )}
        <T variant="caption" muted style={styles.target}>
          {forMeal ? 'Adding to a meal' : `Adding to ${MEAL_LABEL[meal]}`}
        </T>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, gap: space.md },
  plus: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  target: { textAlign: 'center', paddingVertical: space.sm },
});
