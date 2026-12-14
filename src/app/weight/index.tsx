/** Weight history: every weigh-in, newest first. Add one for a past day, edit or delete any. */
import { Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateSwitcher } from '@/components/DateSwitcher';
import { Dialog } from '@/components/Dialog';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ActionSheet, PromptSheet } from '@/components/Sheet';
import { editValue, parseWeightInput, weightError } from '@/components/WeighInCard';
import { Button, Card, EmptyState, ListItem, T } from '@/components/ui';
import { deleteWaist, displayWaist, listWaist, parseWaistInput, saveOrClearWaist, saveWaist, waistError, waistUnitFor, type Waist } from '@/db/bodymeasurements';
import { deleteWeighIn, listWeighIns, saveWeighIn, type WeighIn } from '@/db/bodyweight';
import { restoreRows, snapshotRows } from '@/db/undo';
import { formatDateLabel, toLocalDate } from '@/lib/dates';
import { toKg } from '@/lib/units';
import { formatWeight } from '@/lib/weight';
import { useSettings } from '@/state/SettingsContext';
import { useUndo } from '@/state/UndoContext';
import { weightEvents } from '@/state/weightEvents';
import { space, useTheme } from '@/theme';

export default function WeightHistory() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const { showUndo } = useUndo();
  const unit = settings.unit;
  const [rows, setRows] = useState<WeighIn[] | null>(null);
  const [date, setDate] = useState(toLocalDate());
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<WeighIn | null>(null);
  const [editing, setEditing] = useState<WeighIn | null>(null);
  const [waists, setWaists] = useState<Waist[]>([]);
  const [waistMenu, setWaistMenu] = useState<Waist | null>(null);
  /** The date a waist is being typed for (null = closed). */
  const [waistFor, setWaistFor] = useState<string | null>(null);
  const waistUnit = waistUnitFor(unit);
  /** The waist typed for `day`, as the sheets prefill it ('' when there is none). */
  const waistText = (day: string | null | undefined) => {
    const w = day ? waists.find((x) => x.date === day) : undefined;
    return w ? String(displayWaist(w, waistUnit)) : '';
  };

  const load = useCallback(async () => {
    setRows((await listWeighIns(db)).reverse());
    setWaists((await listWaist(db)).reverse());
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => weightEvents.subscribe(() => void load()), [load]);

  const fail = (what: string) => (e: unknown) => Dialog.alert(`Couldn't ${what}`, e instanceof Error ? e.message : String(e));

  const save = (forDate: string, text: string, waistText: string) => {
    const input = parseWeightInput(text, unit)!;
    const waist = parseWaistInput(waistText, waistUnit);
    void saveWeighIn(db, forDate, toKg(input, unit), input, unit)
      .then(() => saveOrClearWaist(db, forDate, waist, waistUnit))
      .then(load)
      .catch(fail('save the weight'));
  };

  const saveWaistOnly = (forDate: string, text: string) => {
    const value = parseWaistInput(text, waistUnit);
    if (value == null) return;
    void saveWaist(db, forDate, value, waistUnit).then(load).catch(fail('save the waist'));
  };

  const removeWaist = async (w: Waist) => {
    try {
      const snapshot = [{ table: 'body_measurements' as const, rows: await snapshotRows(db, 'body_measurements', 'date', [w.date]) }];
      await deleteWaist(db, w.date);
      await load();
      showUndo('Waist deleted', async () => {
        await restoreRows(db, snapshot);
        weightEvents.emit();
      });
    } catch (e) {
      fail('delete the waist')(e);
    }
  };

  const remove = async (w: WeighIn) => {
    try {
      const snapshot = [{ table: 'body_weights' as const, rows: await snapshotRows(db, 'body_weights', 'date', [w.date]) }];
      await deleteWeighIn(db, w.date);
      await load();
      // The undo may run after this screen is gone: it only touches the database and tells screens.
      showUndo('Weigh-in deleted', async () => {
        await restoreRows(db, snapshot);
        weightEvents.emit();
      });
    } catch (e) {
      fail('delete the weigh-in')(e);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Weight history" right={<Button title="Add" variant="ghost" onPress={() => setAdding(true)} testID="weight-add" />} />
      <FlatList
        data={rows ?? []}
        keyExtractor={(w) => w.date}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}
        ListHeaderComponent={
          adding ? (
            <Card style={{ marginBottom: space.md }}>
              <T variant="small" muted weight="600">
                ADD A WEIGH-IN
              </T>
              <DateSwitcher date={date} onChange={(d) => setDate(d > toLocalDate() ? toLocalDate() : d)} />
              <Button title={`Enter weight for ${formatDateLabel(date)}`} onPress={() => setEditing(rows?.find((w) => w.date === date) ?? ({ date } as WeighIn))} testID="weight-add-enter" />
              <Button title={`Enter waist for ${formatDateLabel(date)}`} variant="secondary" onPress={() => setWaistFor(date)} testID="waist-add-enter" />
              <Button title="Close" variant="ghost" onPress={() => setAdding(false)} />
            </Card>
          ) : undefined
        }
        ListEmptyComponent={
          rows == null ? undefined : (
            <EmptyState title="No weigh-ins yet" message="Log your weight on Today, or connect Health Connect on Profile to import what your scale already recorded." />
          )
        }
        renderItem={({ item: w }) => (
          <ListItem
            title={`${editValue(w, unit)} ${unit}`}
            subtitle={`${formatDateLabel(w.date)} · ${w.source === 'app' ? 'Entered here' : 'Health Connect'}`}
            onPress={() => setMenu(w)}
          />
        )}
        ListFooterComponent={
          <View style={{ marginTop: space.xl, gap: space.sm }} testID="waist-list">
            <T variant="small" muted weight="600">
              WAIST
            </T>
            {waists.length === 0 ? (
              <T muted>
                No waist entries yet. Add one with the weight above (optional), or use Add. Health Connect has no waist
                reading, so these come only from you.
              </T>
            ) : (
              waists.map((w) => (
                <ListItem key={w.date} title={`${displayWaist(w, waistUnit)} ${waistUnit}`} subtitle={formatDateLabel(w.date)} onPress={() => setWaistMenu(w)} />
              ))
            )}
          </View>
        }
      />
      <ActionSheet
        visible={menu != null}
        title={menu ? `${formatWeight(menu.weight_kg, unit)} · ${formatDateLabel(menu.date)}` : undefined}
        options={[
          { label: 'Edit', onPress: () => setEditing(menu) },
          { label: 'Delete', destructive: true, onPress: () => void remove(menu!) },
        ]}
        onClose={() => setMenu(null)}
      />
      <ActionSheet
        visible={waistMenu != null}
        title={waistMenu ? `${displayWaist(waistMenu, waistUnit)} ${waistUnit} · ${formatDateLabel(waistMenu.date)}` : undefined}
        options={[
          { label: 'Edit', onPress: () => setWaistFor(waistMenu!.date) },
          { label: 'Delete', destructive: true, onPress: () => void removeWaist(waistMenu!) },
        ]}
        onClose={() => setWaistMenu(null)}
      />
      <PromptSheet
        visible={waistFor != null}
        title={waistFor ? `Waist on ${formatDateLabel(waistFor)}` : ''}
        message={`In ${waistUnit}.`}
        initial={waistText(waistFor)}
        keyboardType="decimal-pad"
        placeholder={waistUnit === 'cm' ? '85' : '33.5'}
        validate={(t) => (t.trim() === '' ? `Enter your waist in ${waistUnit}.` : waistError(t, waistUnit))}
        onSubmit={(t) => {
          saveWaistOnly(waistFor!, t);
          setAdding(false);
        }}
        onClose={() => setWaistFor(null)}
      />
      <PromptSheet
        visible={editing != null}
        title={editing ? `Weight on ${formatDateLabel(editing.date)}` : ''}
        message={`In ${unit}.`}
        initial={editing?.weight_kg ? String(editValue(editing, unit)) : ''}
        keyboardType="decimal-pad"
        validate={(t) => weightError(t, unit)}
        extra={{
          label: `Waist (optional), in ${waistUnit}`,
          initial: waistText(editing?.date),
          placeholder: waistUnit === 'cm' ? '85' : '33.5',
          keyboardType: 'decimal-pad',
          validate: (t) => waistError(t, waistUnit),
        }}
        onSubmit={(t, w) => {
          save(editing!.date, t, w);
          setAdding(false);
        }}
        onClose={() => setEditing(null)}
      />
    </SafeAreaView>
  );
}
