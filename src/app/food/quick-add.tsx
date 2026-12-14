/** Log calories without a food: ?date=&meal= adds, ?entryId= edits one. Blank kcal is worked out from the macros. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Field, Segmented, T } from '@/components/ui';
import { addQuickEntry, deleteEntry, getEntry, updateQuickEntry } from '@/db/diary';
import { MEAL_LABEL, MEALS, parseMeal, type MealType } from '@/db/types';
import { restoreRows, snapshotEntries } from '@/db/undo';
import { toLocalDate } from '@/lib/dates';
import { formatKcal, kcalFromMacros } from '@/lib/nutrition';
import { formatNumber, parseDecimal } from '@/lib/units';
import { diaryEvents } from '@/state/diaryEvents';
import { useSettings } from '@/state/SettingsContext';
import { useUndo } from '@/state/UndoContext';
import { space, useTheme } from '@/theme';

const blank = (t: string) => t.trim() === '';
const val = (t: string) => (blank(t) ? 0 : parseDecimal(t));

export default function QuickAdd() {
  const db = useSQLiteContext();
  const { showUndo } = useUndo();
  const { c } = useTheme();
  const { settings } = useSettings();
  const p = useLocalSearchParams<{ date?: string; meal?: string; entryId?: string }>();
  const editing = !!p.entryId;
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [meal, setMeal] = useState<MealType>(parseMeal(p.meal));
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const full = settings.nutritionMode === 'full';

  useEffect(() => {
    if (!p.entryId) return;
    let alive = true;
    void getEntry(db, p.entryId).then((e) => {
      if (!alive) return;
      if (!e) return setMissing(true);
      setName(e.name === 'Quick add' ? '' : e.name);
      setKcal(formatNumber(e.kcal));
      setProtein(e.protein ? formatNumber(e.protein) : '');
      setCarbs(e.carbs ? formatNumber(e.carbs) : '');
      setFat(e.fat ? formatNumber(e.fat) : '');
      setMeal(e.meal);
    });
    return () => {
      alive = false;
    };
  }, [db, p.entryId]);

  const pn = val(protein);
  const cn = val(carbs);
  const fn = val(fat);
  const macrosOk = [pn, cn, fn].every((n) => n != null && n >= 0);
  const kcalGiven = !blank(kcal);
  const kcalNum = kcalGiven ? parseDecimal(kcal) : null;
  const computed = macrosOk && !kcalGiven ? kcalFromMacros(pn!, cn!, fn!) : null;
  const anyNumber = kcalGiven || [protein, carbs, fat].some((t) => !blank(t));
  const kcalOk = !kcalGiven || (kcalNum != null && kcalNum >= 0);
  const valid = anyNumber && macrosOk && kcalOk && (kcalGiven || (computed ?? 0) >= 0);

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const values = { name, kcal: kcalGiven ? kcalNum! : computed!, protein: pn!, carbs: cn!, fat: fn! };
    try {
      if (editing) {
        await updateQuickEntry(db, p.entryId!, { ...values, meal });
        router.back();
      } else {
        await addQuickEntry(db, { date: p.date ?? toLocalDate(), meal, ...values });
        router.dismissTo('/(tabs)/food');
      }
    } catch (e) {
      setBusy(false);
      Dialog.alert("Couldn't save", e instanceof Error ? e.message : String(e));
    }
  };

  /** No confirmation: the Undo bar replaces it. */
  const removing = useRef(false);
  const remove = async () => {
    // A second tap would snapshot nothing, replace the Undo with an empty one and go back twice.
    if (removing.current) return;
    removing.current = true;
    try {
      const snapshot = await snapshotEntries(db, [p.entryId!]);
      await deleteEntry(db, p.entryId!);
      router.back();
      showUndo(`Deleted ${name.trim() || 'Quick add'}`, async () => {
        await restoreRows(db, snapshot);
        diaryEvents.emit();
      });
    } catch (e) {
      removing.current = false;
      Dialog.alert("Couldn't delete", e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScreenHeader title={editing ? 'Edit quick add' : 'Quick add'} />
        {missing ? (
          <View style={{ padding: space.lg }}>
            <T muted>That entry no longer exists.</T>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Field label="Name (optional)" value={name} onChangeText={setName} placeholder="Quick add" testID="quick-name" />
            <Field
              label="Calories"
              value={kcal}
              onChangeText={setKcal}
              keyboardType="decimal-pad"
              testID="quick-kcal"
              autoFocus={!editing}
              error={!kcalOk ? 'Enter 0 or more.' : null}
              hint={computed != null && computed > 0 ? `Leave blank to use ${formatKcal(computed)} kcal from the macros below.` : undefined}
            />
            <Field label="Protein (g)" value={protein} onChangeText={setProtein} keyboardType="decimal-pad" testID="quick-protein" />
            {full ? (
              <>
                <Field label="Carbs (g)" value={carbs} onChangeText={setCarbs} keyboardType="decimal-pad" testID="quick-carbs" />
                <Field label="Fat (g)" value={fat} onChangeText={setFat} keyboardType="decimal-pad" testID="quick-fat" />
              </>
            ) : null}
            {!macrosOk ? <T variant="caption" color={c.danger}>Amounts must be 0 or more.</T> : null}
            {editing ? (
              <View style={{ gap: space.xs }}>
                <T variant="small" muted weight="600">
                  Meal
                </T>
                <Segmented options={MEALS.map((m) => ({ label: MEAL_LABEL[m], value: m }))} value={meal} onChange={setMeal} />
              </View>
            ) : null}
            <Button title={editing ? 'Save' : `Add to ${MEAL_LABEL[meal]}`} large disabled={!valid} loading={busy} onPress={() => void save()} testID="quick-save" />
            {editing ? <Button title="Delete entry" variant="secondary" onPress={remove} testID="entry-delete" /> : null}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 },
});
