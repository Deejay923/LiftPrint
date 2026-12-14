/** Weight history: every weigh-in, newest first. Add one for a past day, edit or delete any. */
import { Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateSwitcher } from '@/components/DateSwitcher';
import { Dialog } from '@/components/Dialog';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ActionSheet, PromptSheet } from '@/components/Sheet';
import { editValue, parseWeightInput, weightError } from '@/components/WeighInCard';
import { Button, Card, EmptyState, ListItem, T } from '@/components/ui';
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

  const load = useCallback(async () => {
    setRows((await listWeighIns(db)).reverse());
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => weightEvents.subscribe(() => void load()), [load]);

  const fail = (what: string) => (e: unknown) => Dialog.alert(`Couldn't ${what}`, e instanceof Error ? e.message : String(e));

  const save = (forDate: string, text: string) => {
    const input = parseWeightInput(text, unit)!;
    void saveWeighIn(db, forDate, toKg(input, unit), input, unit).then(load).catch(fail('save the weight'));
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
      <PromptSheet
        visible={editing != null}
        title={editing ? `Weight on ${formatDateLabel(editing.date)}` : ''}
        message={`In ${unit}.`}
        initial={editing?.weight_kg ? String(editValue(editing, unit)) : ''}
        keyboardType="decimal-pad"
        validate={(t) => weightError(t, unit)}
        onSubmit={(t) => {
          save(editing!.date, t);
          setAdding(false);
        }}
        onClose={() => setEditing(null)}
      />
    </SafeAreaView>
  );
}
