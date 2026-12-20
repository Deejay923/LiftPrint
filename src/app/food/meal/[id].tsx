/**
 * Saved-meal editor: an in-memory draft (like the routine builder) with Save and Cancel. Foods
 * added through Add food arrive back here via foodPickResult when the screen regains focus.
 */
import { router, Stack, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ActionSheet, PromptSheet } from '@/components/Sheet';
import { Button, Card, Field, ListItem, T } from '@/components/ui';
import { deleteSavedMeal, loadSavedMeal, updateSavedMeal, type SavedMealItem } from '@/db/savedMeals';
import { amountLabel, formatKcal, macroLine, scaleEntry, sumNutrients } from '@/lib/nutrition';
import { formatNumber, parseDecimal } from '@/lib/units';
import { foodPickResult } from '@/state/foodPickResult';
import { useSettings } from '@/state/SettingsContext';
import { cardSurface, space, useTheme } from '@/theme';

export default function SavedMealEditor() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const { c } = theme;
  const { settings } = useSettings();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  const [items, setItems] = useState<SavedMealItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [itemMenu, setItemMenu] = useState<number | null>(null);
  const [amountFor, setAmountFor] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    void loadSavedMeal(db, id).then((m) => {
      if (!alive) return;
      if (!m) return setMissing(true);
      setName(m.name);
      setItems(m.items);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [db, id]);

  // Foods picked in Add food come back here.
  useFocusEffect(
    useCallback(() => {
      const picked = foodPickResult.take();
      if (picked.length) {
        setItems((list) => [...list, ...picked]);
        setDirty(true);
      }
    }, []),
  );

  const allowLeaveRef = useRef<() => void>(() => {});
  const allowLeave = usePreventRemove(dirty && !saving, ({ repeat }) => {
    Dialog.alert('Discard changes?', 'Your changes to this meal will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          allowLeaveRef.current();
          repeat();
        },
      },
    ]);
  });
  useEffect(() => {
    allowLeaveRef.current = allowLeave;
  }, [allowLeave]);

  const change = (fn: (l: SavedMealItem[]) => SavedMealItem[]) => {
    setItems(fn);
    setDirty(true);
  };

  const save = async () => {
    if (!name.trim()) return Dialog.alert("Can't save yet", 'Give the meal a name.');
    setSaving(true);
    try {
      await updateSavedMeal(db, { id, name, items });
      allowLeave();
      router.back();
    } catch (e) {
      setSaving(false);
      Dialog.alert("Couldn't save the meal", e instanceof Error ? e.message : String(e));
    }
  };

  const remove = () =>
    Dialog.alert(`Delete ${name}?`, 'Meals you already logged stay in your diary.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSavedMeal(db, id);
            allowLeave();
            router.back();
          } catch (e) {
            Dialog.alert("Couldn't delete", e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);

  const totals = sumNutrients(items);
  const menuItem = itemMenu != null ? items[itemMenu] : null;
  const amountItem = amountFor != null ? items[amountFor] : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title={missing ? 'Saved meal' : name || 'Saved meal'} right={loaded ? <Button title="Save" variant="ghost" onPress={() => void save()} loading={saving} testID="meal-save" /> : undefined} />
      {missing ? (
        <View style={{ padding: space.lg }}>
          <T muted>That meal no longer exists.</T>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Field label="Name" value={name} onChangeText={(t) => { setName(t); setDirty(true); }} testID="meal-name" />
          <Card>
            <T variant="title">{formatKcal(totals.kcal)} kcal</T>
            <T muted>{macroLine(totals, settings.nutritionMode)}</T>
          </Card>
          <View style={[{ borderRadius: 16, overflow: 'hidden' }, cardSurface(theme)]}>
            {items.length === 0 ? (
              <T muted style={{ padding: space.lg }}>
                No items. Add a food below.
              </T>
            ) : null}
            {items.map((it, i) => (
              <ListItem
                key={`${i}-${it.name}`}
                title={it.name}
                subtitle={[amountLabel(it), macroLine(it, settings.nutritionMode)].filter(Boolean).join(' · ')}
                right={<T weight="600">{formatKcal(it.kcal)}</T>}
                onPress={() => setItemMenu(i)}
              />
            ))}
          </View>
          <Button
            title="Add food"
            variant="secondary"
            onPress={() => router.push({ pathname: '/food/add', params: { for: 'savedMeal' } })}
            testID="meal-add-food"
          />
          <Button title="Delete meal" variant="ghost" onPress={remove} />
        </ScrollView>
      )}

      <ActionSheet
        visible={menuItem != null}
        title={menuItem?.name}
        options={
          itemMenu == null || !menuItem
            ? []
            : [
                ...(menuItem.unit != null ? [{ label: 'Change amount', onPress: () => setAmountFor(itemMenu) }] : []),
                { label: 'Remove', destructive: true, onPress: () => change((l) => l.filter((_, k) => k !== itemMenu)) },
              ]
        }
        onClose={() => setItemMenu(null)}
      />
      <PromptSheet
        visible={amountItem != null}
        title={amountItem ? `Amount of ${amountItem.name}` : 'Amount'}
        message={amountItem ? `Currently ${amountLabel(amountItem)}.` : undefined}
        initial={amountItem ? formatNumber(amountItem.quantity) : ''}
        keyboardType="decimal-pad"
        validate={(t) => {
          const n = parseDecimal(t);
          return n != null && n > 0 ? null : 'Enter an amount above 0.';
        }}
        onSubmit={(t) => {
          const i = amountFor!;
          const q = parseDecimal(t)!;
          change((l) => l.map((x, k) => (k === i ? scaleEntry(x, q) : x)));
        }}
        onClose={() => setAmountFor(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 },
});
