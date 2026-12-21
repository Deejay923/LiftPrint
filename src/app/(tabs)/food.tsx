import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { DateSwitcher } from '@/components/DateSwitcher';
import { DaySwipe } from '@/components/DaySwipe';
import { Dialog } from '@/components/Dialog';
import { FoodTotalsCard } from '@/components/FoodTotalsCard';
import { ActionSheet, PromptSheet, type SheetOption } from '@/components/Sheet';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { clearMeal, copyMealEntries, dayEntries, recentDaysWithMeal, type DayEntries, type DiaryEntryRow } from '@/db/diary';
import { saveMealFromDiary } from '@/db/savedMeals';
import { forgetInserted } from '@/db/undo';
import { MEAL_LABEL, MEALS, type MealType } from '@/db/types';
import { ACTIVE_KCAL_WHY } from '@/health/copy';
import { addDays, formatDateLabel, toLocalDate } from '@/lib/dates';
import { amountLabel, formatKcal, macroLine, sumNutrients } from '@/lib/nutrition';
import { diaryEvents } from '@/state/events';
import { useSettings } from '@/state/SettingsContext';
import { useUndo } from '@/state/UndoContext';
import { radius, space, touch, useTheme } from '@/theme';

export default function Food() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings, update } = useSettings();
  const { showUndo } = useUndo();
  const [date, setDate] = useState(toLocalDate());
  const [loaded, setLoaded] = useState<{ date: string; entries: DayEntries } | null>(null);
  const [tabMenu, setTabMenu] = useState(false);
  const [mealMenu, setMealMenu] = useState<MealType | null>(null);
  const [daysSheet, setDaysSheet] = useState<{ meal: MealType; options: SheetOption[] } | null>(null);
  const [namingMeal, setNamingMeal] = useState<MealType | null>(null);
  /** Entries carry their date, so a slow load for a day you've already left is never shown. */
  const day = loaded?.date === date ? loaded.entries : null;

  const reload = useCallback(async () => {
    setLoaded({ date, entries: await dayEntries(db, date) });
  }, [db, date]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  // Also on mount: the tabs mount at launch (lazy: false), so the day is ready before the first tap.
  // From a promise callback, like the subscriptions: the hooks lint reads a direct call as a sync setState.
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  useEffect(() => diaryEvents.subscribe(() => void reload()), [reload]);

  const mode = settings.nutritionMode;
  const all = day ? MEALS.flatMap((m) => day[m]) : [];
  const totals = sumNutrients(all);

  /** Runs a change and reloads the day; `fn` returns false when it changed nothing. */
  const run = async (fn: () => Promise<boolean | void>) => {
    try {
      if ((await fn()) !== false) await reload();
    } catch (e) {
      Dialog.alert('Something went wrong', e instanceof Error ? e.message : String(e));
    }
  };

  const copyFrom = (meal: MealType, from: string) =>
    run(async () => {
      const ids = await copyMealEntries(db, from, meal, date, meal);
      if (ids.length > 0) {
        showUndo(`Copied ${itemCount(ids.length)} to ${MEAL_LABEL[meal].toLowerCase()}`, async () => {
          await forgetInserted(db, 'diary_entries', ids);
          diaryEvents.emit();
        });
        return true;
      }
      Dialog.alert('Nothing to copy', `${MEAL_LABEL[meal]} is empty on ${dayPhrase(from)}.`);
      return false;
    });

  const pickDay = (meal: MealType) =>
    run(async () => {
      const days = await recentDaysWithMeal(db, meal, date, 7);
      if (days.length === 0) {
        Dialog.alert('Nothing to copy', `No earlier days have ${MEAL_LABEL[meal].toLowerCase()} logged.`);
      } else {
        setDaysSheet({
          meal,
          options: days.map((d) => ({
            label: formatDateLabel(d.date),
            detail: `${itemCount(d.count)} · ${formatKcal(d.kcal)} kcal`,
            onPress: () => void copyFrom(meal, d.date),
          })),
        });
      }
      return false;
    });

  const mealOptions = (meal: MealType): SheetOption[] => {
    const empty = !day || day[meal].length === 0;
    const opts: SheetOption[] = [
      { label: 'Copy from yesterday', onPress: () => void copyFrom(meal, addDays(date, -1)) },
      { label: 'Copy from another day…', onPress: () => void pickDay(meal) },
    ];
    if (!empty) {
      opts.push({ label: 'Save as meal…', onPress: () => setNamingMeal(meal) });
      opts.push({
        label: 'Clear meal',
        destructive: true,
        onPress: () =>
          Dialog.alert(`Clear ${MEAL_LABEL[meal].toLowerCase()}?`, `This removes ${itemCount(day![meal].length)} from ${dayPhrase(date)}.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Clear', style: 'destructive', onPress: () => run(() => clearMeal(db, date, meal)) },
          ]),
      });
    }
    return opts;
  };

  const tabOptions: SheetOption[] = [
    { label: 'My foods', onPress: () => router.push('/food/my-foods') },
    { label: 'Saved meals', onPress: () => router.push('/food/meals') },
    { label: 'Profile & settings', onPress: () => router.push('/profile') },
    {
      label: 'Calories + protein only',
      detail: 'Hides carbs and fat everywhere in the diary.',
      selected: mode === 'kcalProtein',
      onPress: () => void update({ nutritionMode: mode === 'kcalProtein' ? 'full' : 'kcalProtein' }),
    },
  ];

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading">Food</T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Food menu"
          testID="food-menu"
          onPress={() => setTabMenu(true)}
          style={{ minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center' }}
        >
          <T variant="heading">⋯</T>
        </Pressable>
      </Row>
      <DateSwitcher date={date} onChange={setDate} />

      <DaySwipe date={date} onChange={setDate} style={{ gap: space.md }}>
        <FoodTotalsCard
          totals={totals}
          goals={{ kcal: settings.kcalGoal, protein: settings.proteinGoal, carbs: settings.carbsGoal, fat: settings.fatGoal }}
          mode={mode}
          footer={
            <Button
              title="Exercise calories aren't added. Why?"
              variant="ghost"
              onPress={() => Dialog.alert("Why exercise calories aren't added", ACTIVE_KCAL_WHY.join('\n\n'))}
            />
          }
        />

        {MEALS.map((meal) => {
          const entries = day?.[meal] ?? [];
          const t = sumNutrients(entries);
          return (
            <Card key={meal} style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
              <Row style={{ justifyContent: 'space-between', paddingLeft: space.lg, paddingRight: space.xs, paddingVertical: space.xs }}>
                <View style={{ flex: 1 }}>
                  <T variant="title">{MEAL_LABEL[meal]}</T>
                </View>
                {entries.length > 0 ? (
                  <T muted testID={`meal-kcal-${meal}`}>
                    {formatKcal(t.kcal)} kcal
                  </T>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${MEAL_LABEL[meal]} menu`}
                  testID={`meal-menu-${meal}`}
                  onPress={() => setMealMenu(meal)}
                  style={{ minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center' }}
                >
                  <T variant="title">⋯</T>
                </Pressable>
              </Row>
              {entries.map((e) => (
                <EntryRow key={e.id} entry={e} mode={mode} onPress={() => openEntry(e)} />
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add food to ${MEAL_LABEL[meal]}`}
                testID={`add-food-${meal}`}
                onPress={() => router.push({ pathname: '/food/add', params: { date, meal } })}
                style={({ pressed }) => ({
                  minHeight: touch.min,
                  paddingHorizontal: space.lg,
                  justifyContent: 'center',
                  backgroundColor: pressed ? c.surfaceAlt : 'transparent',
                })}
              >
                <T weight="600" color={c.accentInk}>
                  + Add food
                </T>
              </Pressable>
            </Card>
          );
        })}
      </DaySwipe>

      <ActionSheet visible={tabMenu} options={tabOptions} onClose={() => setTabMenu(false)} />
      <ActionSheet
        visible={mealMenu != null}
        title={mealMenu ? MEAL_LABEL[mealMenu] : undefined}
        options={mealMenu ? mealOptions(mealMenu) : []}
        onClose={() => setMealMenu(null)}
      />
      <ActionSheet
        visible={daysSheet != null}
        title={daysSheet ? `Copy ${MEAL_LABEL[daysSheet.meal].toLowerCase()} from…` : undefined}
        options={daysSheet?.options ?? []}
        onClose={() => setDaysSheet(null)}
      />
      <PromptSheet
        visible={namingMeal != null}
        title="Save as meal"
        message="Name it, then add it to any meal in one tap."
        placeholder="e.g. Usual breakfast"
        submitLabel="Save"
        validate={(t) => (t.trim() ? null : 'Give it a name.')}
        onSubmit={(name) => {
          const meal = namingMeal!;
          void run(async () => {
            await saveMealFromDiary(db, name, date, meal);
            Dialog.alert('Meal saved', `"${name.trim()}" is in Saved meals (Food ⋯ menu).`);
            return false;
          });
        }}
        onClose={() => setNamingMeal(null)}
      />
    </Screen>
  );
}

const itemCount = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

/** "today", "yesterday", or "Mon, Dec 7" (month names keep their capitals mid-sentence). */
function dayPhrase(date: string): string {
  const label = formatDateLabel(date);
  return ['Today', 'Yesterday', 'Tomorrow'].includes(label) ? label.toLowerCase() : label;
}

function openEntry(e: DiaryEntryRow) {
  if (e.unit == null) router.push({ pathname: '/food/quick-add', params: { entryId: e.id } });
  else router.push({ pathname: '/food/detail', params: { entryId: e.id } });
}

function EntryRow({ entry, mode, onPress }: { entry: DiaryEntryRow; mode: 'full' | 'kcalProtein'; onPress: () => void }) {
  const { c } = useTheme();
  const amount = amountLabel(entry);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.name}, ${formatKcal(entry.kcal)} kcal. Edit`}
      testID={`entry-${entry.name}`}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: space.sm,
          minHeight: touch.min,
          borderTopWidth: 1,
          borderTopColor: c.border,
          backgroundColor: pressed ? c.surfaceAlt : 'transparent',
          borderRadius: radius.sm,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <T weight="500" numberOfLines={1}>
          {entry.name}
        </T>
        <T variant="small" muted numberOfLines={1}>
          {[entry.chain, amount, macroLine(entry, mode)].filter(Boolean).join(' · ')}
        </T>
      </View>
      <T weight="600">{formatKcal(entry.kcal)}</T>
    </Pressable>
  );
}
