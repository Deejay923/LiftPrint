import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { GoalsEditor } from '@/components/GoalsEditor';
import { Button, Card, Field, Row, Screen, SectionTitle, Segmented, T } from '@/components/ui';
import { BackupError } from '@/db/backup';
import { pickAndImportBackup, shareBackup } from '@/db/backupFile';
import { useSettings } from '@/state/SettingsContext';
import { space } from '@/theme';

export default function Profile() {
  const db = useSQLiteContext();
  const { settings, update, reload } = useSettings();
  const [editingGoals, setEditingGoals] = useState(false);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  const exportData = async () => {
    setBusy('export');
    try {
      await shareBackup(db);
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const runImport = async (mode: 'replace' | 'merge') => {
    setBusy('import');
    try {
      const res = await pickAndImportBackup(db, mode);
      if (res) {
        await reload();
        Alert.alert('Import complete', `${res.rows} records imported.`);
      }
    } catch (e) {
      const msg = e instanceof BackupError ? e.message : `Nothing was changed. (${e instanceof Error ? e.message : e})`;
      Alert.alert('Import failed', msg);
    } finally {
      setBusy(null);
    }
  };

  const confirmImport = () =>
    Alert.alert('Import backup', 'Replace deletes everything on this phone first. Merge keeps both, newest edit wins.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Merge', onPress: () => runImport('merge') },
      { text: 'Replace all', style: 'destructive', onPress: () => runImport('replace') },
    ]);

  return (
    <Screen>
      <T variant="heading">Profile</T>

      <SectionTitle>Units</SectionTitle>
      <Card>
        <T variant="small" muted weight="600">
          Weight
        </T>
        <Segmented
          options={[
            { label: 'lb', value: 'lb' },
            { label: 'kg', value: 'kg' },
          ]}
          value={settings.unit}
          onChange={(unit) => update({ unit })}
        />
        <T variant="small" muted weight="600">
          Height
        </T>
        <Segmented
          options={[
            { label: 'ft / in', value: 'in' },
            { label: 'cm', value: 'cm' },
          ]}
          value={settings.heightUnit}
          onChange={(heightUnit) => update({ heightUnit })}
        />
      </Card>

      <SectionTitle
        right={
          <Button
            title={editingGoals ? 'Close' : 'Edit'}
            variant="ghost"
            onPress={() => setEditingGoals((v) => !v)}
          />
        }
      >
        Daily goals
      </SectionTitle>
      {editingGoals ? (
        <GoalsEditor
          settings={settings}
          submitLabel="Save goals"
          onSubmit={async (patch) => {
            await update(patch);
            setEditingGoals(false);
          }}
        />
      ) : (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Goal label="Calories" value={`${settings.kcalGoal}`} />
            <Goal label="Protein" value={`${settings.proteinGoal} g`} />
            <Goal label="Carbs" value={`${settings.carbsGoal} g`} />
            <Goal label="Fat" value={`${settings.fatGoal} g`} />
          </Row>
        </Card>
      )}

      <SectionTitle>Workout defaults</SectionTitle>
      <Card>
        <WorkoutDefaults />
      </Card>

      <SectionTitle>Your data</SectionTitle>
      <Card>
        <T variant="small" muted>
          Everything is stored only on this phone. Export a backup regularly (save it to Drive or email
          it to yourself) so you can restore it after reinstalling or on a new phone.
        </T>
        <View style={{ gap: space.sm }}>
          <Button title="Export backup" loading={busy === 'export'} disabled={busy != null} onPress={exportData} />
          <Button title="Import backup" variant="secondary" loading={busy === 'import'} disabled={busy != null} onPress={confirmImport} />
        </View>
      </Card>
    </Screen>
  );
}

function Goal({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <T variant="title">{value}</T>
      <T variant="caption" muted>
        {label}
      </T>
    </View>
  );
}

function WorkoutDefaults() {
  const { settings, update } = useSettings();
  const [rest, setRest] = useState(String(settings.defaultRestSeconds));
  const [min, setMin] = useState(String(settings.repMin));
  const [max, setMax] = useState(String(settings.repMax));

  const save = () => {
    const r = Number(rest);
    const lo = Number(min);
    const hi = Number(max);
    if (!Number.isInteger(r) || r < 0 || r > 900) return Alert.alert('Rest must be 0–900 seconds.');
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 1 || hi < lo || hi > 100) {
      return Alert.alert('Rep range must be whole numbers with min ≤ max.');
    }
    update({ defaultRestSeconds: r, repMin: lo, repMax: hi });
  };

  return (
    <View style={{ gap: space.md }}>
      <Field label="Rest timer (seconds)" keyboardType="number-pad" value={rest} onChangeText={setRest} onEndEditing={save} />
      <Row gap={space.md}>
        <Field label="Rep range min" keyboardType="number-pad" value={min} onChangeText={setMin} onEndEditing={save} style={{ flex: 1 }} />
        <Field label="Rep range max" keyboardType="number-pad" value={max} onChangeText={setMax} onEndEditing={save} style={{ flex: 1 }} />
      </Row>
      <T variant="caption" muted>
        Used for progression tips: hit the top of the range on every set and the app suggests adding weight.
      </T>
    </View>
  );
}
