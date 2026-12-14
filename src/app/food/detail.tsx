/**
 * Choose an amount for a food. Three modes: ?foodId=&date=&meal= (add to the diary),
 * ?entryId= (edit a diary entry) and ?foodId=&for=savedMeal (pick for the saved-meal editor).
 */
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Field, Row, Segmented, T } from '@/components/ui';
import { addFoodEntry, deleteEntry, getEntry, updateEntry, type DiaryEntryRow } from '@/db/diary';
import { getFood, type Food } from '@/db/foods';
import { MEAL_LABEL, MEALS, parseMeal, type MealType } from '@/db/types';
import { restoreRows, snapshotEntries } from '@/db/undo';
import { toLocalDate } from '@/lib/dates';
import { looksWrong } from '@/lib/foodQuality';
import { sourceLabel } from '@/lib/foodSources';
import { snapshotOf } from '@/lib/foodItems';
import { defaultPortion, formatGrams, formatKcal, isServingKey, macroLine, nutrientsFor, scaleEntry, unitOptions, type Nutrients } from '@/lib/nutrition';
import { formatNumber, parseDecimal } from '@/lib/units';
import { diaryEvents } from '@/state/diaryEvents';
import { foodPickResult } from '@/state/foodPickResult';
import { useSettings } from '@/state/SettingsContext';
import { useUndo } from '@/state/UndoContext';
import { radius, space, touch, useTheme } from '@/theme';

export default function FoodDetail() {
  const db = useSQLiteContext();
  const { showUndo } = useUndo();
  const { c } = useTheme();
  const { settings } = useSettings();
  const p = useLocalSearchParams<{ foodId?: string; entryId?: string; date?: string; meal?: string; for?: string }>();
  const forMeal = p.for === 'savedMeal';
  const editing = !!p.entryId;

  const [food, setFood] = useState<Food | null>(null);
  const [entry, setEntry] = useState<DiaryEntryRow | null>(null);
  const [missing, setMissing] = useState(false);
  const [qtyText, setQtyText] = useState('');
  const [unit, setUnit] = useState('g');
  const [meal, setMeal] = useState<MealType>(parseMeal(p.meal));
  const [busy, setBusy] = useState(false);

  /** Set once the form has its starting amount; later loads (back from Edit food) only refresh the data. */
  const primed = useRef(false);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void (async () => {
        if (p.entryId) {
          const e = await getEntry(db, p.entryId);
          const f = e?.food_id ? await getFood(db, e.food_id) : null;
          if (!alive) return;
          if (!e) return setMissing(true);
          setEntry(e);
          setFood(f);
          if (!primed.current) {
            setQtyText(formatNumber(e.quantity));
            setMeal(e.meal);
            setUnit(e.unit ?? 'g');
          } else if (e.unit) {
            // The food's servings may have changed: fall back to the unit it was logged in.
            const keys = f ? unitOptions(f).map((o) => o.key) : [];
            setUnit((u) => (keys.includes(u) ? u : e.unit!));
          }
        } else if (p.foodId) {
          const f = await getFood(db, p.foodId);
          if (!alive) return;
          if (!f) return setMissing(true);
          setFood(f);
          const d = defaultPortion(f);
          if (!primed.current) {
            setQtyText(formatNumber(d.quantity));
            setUnit(d.unit);
          } else {
            // Back from Edit food: if the chosen serving was removed, the unit chips would vanish
            // with no way to pick another, so fall back to the default unit.
            const keys = unitOptions(f).map((o) => o.key);
            setUnit((u) => (keys.includes(u) ? u : d.unit));
          }
        } else return setMissing(true);
        primed.current = true;
      })().catch((err: unknown) => {
        if (alive) Dialog.alert("Couldn't load that food", err instanceof Error ? err.message : String(err));
      });
      return () => {
        alive = false;
      };
    }, [db, p.entryId, p.foodId]),
  );

  const quantity = parseDecimal(qtyText);
  const valid = quantity != null && quantity > 0;
  const options = food ? unitOptions(food) : [];
  const unitOk = !food || options.some((o) => o.key === unit);
  /** "Number of servings" for a serving unit (scanned foods open on one), "Amount (g)" for weights and volumes. */
  const servingUnit = isServingKey(unit);
  const amountFieldLabel = servingUnit ? 'Number of servings' : `Amount (${options.find((o) => o.key === unit)?.label ?? unit})`;

  let preview: (Nutrients & { amount: number | null }) | null = null;
  if (valid) {
    // Same unit as logged: rescale the entry's own numbers, which is what saving does (the food
    // may have been edited "for future entries only" since). A new unit uses the food as it is now.
    if (entry && unit === entry.unit) preview = scaleEntry(entry, quantity);
    else if (food && unitOk) preview = nutrientsFor(food, quantity, unit);
  }

  const name = food?.name ?? entry?.name ?? 'Food';
  const mode = settings.nutritionMode;

  const run = async (fn: () => Promise<void>, failTitle: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setBusy(false);
      Dialog.alert(failTitle, e instanceof Error ? e.message : String(e));
    }
  };

  const submit = () =>
    run(async () => {
      if (!valid) return;
      if (forMeal && food) {
        foodPickResult.add(snapshotOf(food, quantity, unit));
        router.dismiss(2);
      } else if (editing && entry) {
        const changedUnit = food && unit !== entry.unit;
        await updateEntry(db, entry.id, { quantity, meal, ...(changedUnit ? { unit } : {}) });
        router.back();
      } else if (food) {
        await addFoodEntry(db, { date: p.date ?? toLocalDate(), meal, food, quantity, unit });
        router.dismissTo('/(tabs)/food');
      }
    }, "Couldn't save");

  /** No confirmation: the Undo bar replaces it. */
  const remove = () =>
    run(async () => {
      const snapshot = await snapshotEntries(db, [entry!.id]);
      await deleteEntry(db, entry!.id);
      router.back();
      showUndo(`Deleted ${name}`, async () => {
        await restoreRows(db, snapshot);
        diaryEvents.emit();
      });
    }, "Couldn't delete");

  if (missing) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScreenHeader title="Food" />
        <View style={{ padding: space.lg }}>
          <T muted>That food or entry no longer exists.</T>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScreenHeader title={name} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {food?.brand ? (
            <T muted testID="food-brand">
              {food.brand}
            </T>
          ) : null}
          {food && food.source !== 'custom' ? (
            <T variant="small" muted testID="food-source">
              {sourceLabel(food.source)}
              {food.edited ? ' · edited' : ''}
            </T>
          ) : null}
          {food && food.base !== 'serving' && food.source !== 'custom' && !food.edited && looksWrong(food) ? (
            <T variant="small" color={c.danger} testID="food-check-label">
              Check the label: the calories and the macros don’t add up. Edit the food if the numbers are wrong.
            </T>
          ) : null}

          <Field
            label={amountFieldLabel}
            value={qtyText}
            onChangeText={setQtyText}
            keyboardType="decimal-pad"
            selectTextOnFocus
            testID="food-quantity"
            error={qtyText !== '' && !valid ? (servingUnit ? 'Enter a number of servings above 0.' : 'Enter an amount above 0.') : null}
          />

          {food && unitOk ? (
            <View style={styles.chips} testID="unit-chips">
              {options.map((o) => {
                const on = o.key === unit;
                return (
                  <Pressable
                    key={o.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setUnit(o.key)}
                    style={[styles.chip, { backgroundColor: on ? c.accent : c.surfaceAlt }]}
                  >
                    <T variant="small" weight="600" color={on ? c.accentText : c.text}>
                      {o.label}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          ) : entry ? (
            <T variant="small" muted>
              {food
                ? "This food's servings changed, so only the amount can be edited."
                : 'This food was deleted, so only the amount can change. Everything else stays as logged.'}
            </T>
          ) : null}

          <Card>
            <T variant="display" testID="preview-kcal">
              {preview ? formatKcal(preview.kcal) : '–'} <T variant="body" muted>kcal</T>
            </T>
            {preview ? (
              <T muted testID="preview-macros">
                {macroLine(preview, mode)}
                {preview.amount != null && food && unitOk ? ` · ${formatGrams(preview.amount)} ${food.base === 'ml' ? 'ml' : 'g'}` : ''}
              </T>
            ) : null}
          </Card>

          {!forMeal ? (
            <View style={{ gap: space.xs }}>
              <T variant="small" muted weight="600">
                Meal
              </T>
              <Segmented options={MEALS.map((m) => ({ label: MEAL_LABEL[m], value: m }))} value={meal} onChange={setMeal} />
            </View>
          ) : null}

          <Button
            title={editing ? 'Save' : forMeal ? 'Add to meal' : `Add to ${MEAL_LABEL[meal]}`}
            large
            testID="food-submit"
            disabled={!valid || !(food || entry)}
            loading={busy}
            onPress={() => void submit()}
          />

          <Row style={{ gap: space.sm }}>
            {food ? (
              <Button
                title="Edit food"
                variant="secondary"
                style={{ flex: 1 }}
                testID="edit-food"
                onPress={() => router.push({ pathname: '/food/custom', params: { id: food.id } })}
              />
            ) : null}
            {editing ? <Button title="Delete entry" variant="secondary" style={{ flex: 1 }} onPress={remove} testID="entry-delete" /> : null}
          </Row>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { minHeight: touch.min, paddingHorizontal: space.lg, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
