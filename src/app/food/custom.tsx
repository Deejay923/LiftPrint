/**
 * Create or edit a custom food, typed from a nutrition label. ?id= edits; otherwise it creates, and
 * with ?date=&meal= (or ?for=savedMeal) it continues to the amount screen afterwards.
 * "Per serving" labels convert to per 100 g/ml when the serving's weight is given; without it the
 * food is stored per serving and can only be logged in servings.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Field, Row, Segmented, T } from '@/components/ui';
import { createFood, deleteFood, entriesUsingFood, getFood, reapplyFoodToEntries, updateFood, type FoodInput } from '@/db/foods';
import { formatDateLabel } from '@/lib/dates';
import { per100FromLabel, type FoodBase, type FoodServing, type Nutrients } from '@/lib/nutrition';
import { formatNumber, parseDecimal } from '@/lib/units';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

type LabelMode = 'serving' | 'per100';

interface Form {
  name: string;
  brand: string;
  labelMode: LabelMode;
  servingName: string;
  servingSize: string;
  servingBase: 'g' | 'ml';
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
}

const EMPTY: Form = {
  name: '', brand: '', labelMode: 'serving', servingName: '1 serving', servingSize: '', servingBase: 'g',
  kcal: '', protein: '', carbs: '', fat: '', fiber: '',
};

const num = (t: string) => (t.trim() === '' ? 0 : parseDecimal(t));
const bad = (n: number | null) => n == null || n < 0;

export default function CustomFood() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const p = useLocalSearchParams<{ id?: string; date?: string; meal?: string; for?: string; name?: string }>();
  const editingId = p.id;
  const [form, setForm] = useState<Form>({ ...EMPTY, name: p.name ?? '' });
  const [showMore, setShowMore] = useState(settings.nutritionMode === 'full');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  /**
   * Servings beyond the first (foods from stage 6 may have several), and the first one's id. Their
   * amounts are in the food's base unit, so they're kept only while the base stays the same.
   */
  const extra = useRef<{ base: FoodBase; servings: FoodServing[]; firstId?: string }>({ base: 'g', servings: [] });

  useEffect(() => {
    if (!editingId) return;
    let alive = true;
    void getFood(db, editingId).then((f) => {
      if (!alive) return;
      if (!f) return setMissing(true);
      extra.current = { base: f.base, servings: f.servings.slice(1), firstId: f.servings[0]?.id };
      const first = f.servings[0];
      const base = { name: f.name, brand: f.brand ?? '', fiber: f.fiber == null ? '' : formatNumber(f.fiber) };
      if (f.base === 'serving') {
        setForm({
          ...EMPTY, ...base, labelMode: 'serving', servingName: first?.label ?? '1 serving', servingSize: '',
          kcal: formatNumber(f.kcal), protein: formatNumber(f.protein), carbs: formatNumber(f.carbs), fat: formatNumber(f.fat),
        });
      } else if (first) {
        const k = first.amount / 100;
        setForm({
          ...EMPTY, ...base, labelMode: 'serving', servingName: first.label, servingSize: formatNumber(first.amount), servingBase: f.base,
          kcal: formatNumber(f.kcal * k), protein: formatNumber(f.protein * k), carbs: formatNumber(f.carbs * k), fat: formatNumber(f.fat * k),
          fiber: f.fiber == null ? '' : formatNumber(f.fiber * k),
        });
      } else {
        setForm({
          ...EMPTY, ...base, labelMode: 'per100', servingBase: f.base,
          kcal: formatNumber(f.kcal), protein: formatNumber(f.protein), carbs: formatNumber(f.carbs), fat: formatNumber(f.fat),
        });
      }
      setShowMore(true);
    });
    return () => {
      alive = false;
    };
  }, [db, editingId]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const kcal = parseDecimal(form.kcal);
  const size = form.servingSize.trim() === '' ? null : parseDecimal(form.servingSize);
  const errors = {
    name: form.name.trim() ? null : 'Give it a name.',
    kcal: kcal == null || kcal < 0 ? 'Enter the calories (0 or more).' : null,
    macros: [form.protein, form.carbs, form.fat, form.fiber].some((t) => t.trim() !== '' && bad(parseDecimal(t))) ? 'Amounts must be 0 or more.' : null,
    size: form.labelMode === 'serving' && form.servingSize.trim() !== '' && (size == null || size <= 0) ? 'Enter a size above 0, or leave it blank.' : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const build = (): FoodInput => {
    const label: Nutrients = {
      kcal: kcal!,
      protein: num(form.protein)!,
      carbs: num(form.carbs)!,
      fat: num(form.fat)!,
      fiber: form.fiber.trim() === '' ? null : parseDecimal(form.fiber),
    };
    const common = { name: form.name, brand: form.brand.trim() || null };
    const extras = (base: FoodBase) => (extra.current.base === base ? extra.current.servings : []);
    // Serving ids are stable, so the extras stay valid when the first serving is dropped.
    if (form.labelMode === 'per100') return { ...common, ...label, base: form.servingBase, servings: extras(form.servingBase) };
    const firstId = extra.current.firstId;
    const serving = form.servingName.trim() || '1 serving';
    if (size == null) return { ...common, ...label, base: 'serving', servings: [{ id: firstId, label: serving, amount: 1 }, ...extras('serving')] };
    return {
      ...common,
      ...per100FromLabel(label, size),
      base: form.servingBase,
      servings: [{ id: firstId, label: serving, amount: size }, ...extras(form.servingBase)],
    };
  };

  const finishCreate = (id: string) => {
    if (p.for === 'savedMeal') router.replace({ pathname: '/food/detail', params: { foodId: id, for: 'savedMeal' } });
    else if (p.date) router.replace({ pathname: '/food/detail', params: { foodId: id, date: p.date, meal: p.meal } });
    else router.back();
  };

  const save = async () => {
    setTried(true);
    if (hasErrors || busy) return;
    setBusy(true);
    try {
      const input = build();
      if (!editingId) {
        finishCreate(await createFood(db, input));
        return;
      }
      await updateFood(db, editingId, input);
      const used = await entriesUsingFood(db, editingId);
      if (used.count === 0) return router.back();
      setBusy(false);
      const range = used.from && used.to ? (used.from === used.to ? formatDateLabel(used.from) : `${formatDateLabel(used.from)} – ${formatDateLabel(used.to)}`) : '';
      Dialog.alert(
        `Update ${used.count} past ${used.count === 1 ? 'entry' : 'entries'} too?`,
        `${range ? `${range}. ` : ''}Past entries keep the numbers they were logged with, unless you update them.`,
        [
          { text: 'Only future entries', onPress: () => router.back() },
          {
            text: 'Update them too',
            onPress: async () => {
              try {
                const r = await reapplyFoodToEntries(db, editingId);
                if (r.skipped > 0) {
                  Dialog.alert('Some entries kept their old values', `${r.skipped} ${r.skipped === 1 ? 'entry' : 'entries'} used a serving that no longer exists.`, [
                    { text: 'OK', onPress: () => router.back() },
                  ]);
                } else router.back();
              } catch (e) {
                Dialog.alert("Couldn't update entries", e instanceof Error ? e.message : String(e));
              }
            },
          },
        ],
      );
    } catch (e) {
      setBusy(false);
      Dialog.alert("Couldn't save the food", e instanceof Error ? e.message : String(e));
    }
  };

  const remove = () =>
    Dialog.alert(`Delete ${form.name || 'this food'}?`, 'Past entries and saved meals keep their numbers.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteFood(db, editingId!);
            router.back();
          } catch (e) {
            Dialog.alert("Couldn't delete", e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);

  const compact = settings.nutritionMode === 'kcalProtein';
  const per = form.labelMode === 'serving' ? 'per serving' : `per 100 ${form.servingBase}`;
  const err = (e: string | null) => (tried ? e : null);

  if (missing) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScreenHeader title="Food" />
        <View style={{ padding: space.lg }}>
          <T muted>That food no longer exists.</T>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScreenHeader title={editingId ? 'Edit food' : 'Create food'} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Field label="Name" value={form.name} onChangeText={(t) => set('name', t)} placeholder="e.g. Protein bar" testID="custom-name" error={err(errors.name)} />
          <Field label="Brand (optional)" value={form.brand} onChangeText={(t) => set('brand', t)} testID="custom-brand" />

          <View style={{ gap: space.xs }}>
            <T variant="small" muted weight="600">
              The label shows
            </T>
            <Segmented
              options={[
                { label: 'Per serving', value: 'serving' },
                { label: 'Per 100 g / ml', value: 'per100' },
              ]}
              value={form.labelMode}
              onChange={(v) => set('labelMode', v)}
            />
          </View>

          {form.labelMode === 'serving' ? (
            <>
              <Field label="Serving name" value={form.servingName} onChangeText={(t) => set('servingName', t)} placeholder="1 bar" testID="custom-serving-name" />
              <Row style={{ alignItems: 'flex-start' }}>
                <Field
                  label="Serving size (optional)"
                  hint="Needed to log it in grams or ounces."
                  value={form.servingSize}
                  onChangeText={(t) => set('servingSize', t)}
                  keyboardType="decimal-pad"
                  style={{ flex: 1 }}
                  testID="custom-serving-size"
                  error={err(errors.size)}
                />
                <View style={{ width: 120, paddingTop: 22 }}>
                  <Segmented
                    options={[
                      { label: 'g', value: 'g' },
                      { label: 'ml', value: 'ml' },
                    ]}
                    value={form.servingBase}
                    onChange={(v) => set('servingBase', v)}
                  />
                </View>
              </Row>
            </>
          ) : (
            <Segmented
              options={[
                { label: 'Solid (g)', value: 'g' },
                { label: 'Liquid (ml)', value: 'ml' },
              ]}
              value={form.servingBase}
              onChange={(v) => set('servingBase', v)}
            />
          )}

          <Field label={`Calories ${per}`} value={form.kcal} onChangeText={(t) => set('kcal', t)} keyboardType="decimal-pad" testID="custom-kcal" error={err(errors.kcal)} />
          <Field label="Protein (g)" value={form.protein} onChangeText={(t) => set('protein', t)} keyboardType="decimal-pad" testID="custom-protein" />
          {compact && !showMore ? (
            <Button title="More: carbs, fat, fibre" variant="ghost" onPress={() => setShowMore(true)} />
          ) : (
            <>
              <Field label="Carbs (g)" value={form.carbs} onChangeText={(t) => set('carbs', t)} keyboardType="decimal-pad" testID="custom-carbs" />
              <Field label="Fat (g)" value={form.fat} onChangeText={(t) => set('fat', t)} keyboardType="decimal-pad" testID="custom-fat" />
              <Field label="Fibre (g, optional)" value={form.fiber} onChangeText={(t) => set('fiber', t)} keyboardType="decimal-pad" testID="custom-fiber" error={err(errors.macros)} />
            </>
          )}
          {compact && !showMore ? <T variant="caption" color={c.danger}>{err(errors.macros)}</T> : null}

          <Button title={editingId ? 'Save changes' : 'Create food'} large loading={busy} onPress={() => void save()} testID="custom-save" />
          {editingId ? <Button title="Delete food" variant="secondary" onPress={remove} testID="custom-delete" /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 },
});
