import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Dialog } from '@/components/Dialog';
import { GoalsEditor } from '@/components/GoalsEditor';
import { RepRangePicker } from '@/components/RepRangePicker';
import { Button, Card, Field, Row, Screen, SectionTitle, Segmented, T } from '@/components/ui';
import { BackupError } from '@/db/backup';
import { pickAndImportBackup, shareBackup } from '@/db/backupFile';
import { ACTIVE_KCAL_SHORT, HEALTH_FRESHNESS } from '@/health/copy';
import { openHealthSettings, type HealthRecordType } from '@/health/healthConnect';
import { useHealth } from '@/health/useHealth';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { useSettings } from '@/state/SettingsContext';
import { space } from '@/theme';

export default function Profile() {
  const db = useSQLiteContext();
  const { settings, update, reload } = useSettings();
  const aw = useActiveWorkout();
  const [editingGoals, setEditingGoals] = useState(false);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const health = useHealth();

  const exportData = async () => {
    setBusy('export');
    try {
      await shareBackup(db);
    } catch (e) {
      Dialog.alert('Export failed', e instanceof Error ? e.message : String(e));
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
        // The backup may hold a workout in progress: show it (and its resume banner) now.
        await aw.reload();
        Dialog.alert('Import complete', `${res.rows} records imported.`);
      }
    } catch (e) {
      const msg = e instanceof BackupError ? e.message : `Nothing was changed. (${e instanceof Error ? e.message : e})`;
      Dialog.alert('Import failed', msg);
    } finally {
      setBusy(null);
    }
  };

  const confirmImport = () =>
    aw.full
      ? Dialog.alert('Workout in progress', 'Finish or discard the workout in progress first, then import the backup.')
      : Dialog.alert('Import backup', 'Replace deletes everything on this phone first. Merge keeps both, newest edit wins.', [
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
          healthWeight={health.day?.weight}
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

      <SectionTitle>Notifications</SectionTitle>
      <Card>
        <NotificationSettings />
      </Card>

      <SectionTitle>Health Connect</SectionTitle>
      <HealthConnectSection health={health} />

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

const ON_OFF = [
  { label: 'On', value: 'on' },
  { label: 'Off', value: 'off' },
] as const;

function NotificationSettings() {
  const { settings, update } = useSettings();
  const row = (title: string, detail: string, on: boolean, set: (on: boolean) => void, testID: string) => (
    <View style={{ gap: space.xs }}>
      <T weight="600">{title}</T>
      <T variant="caption" muted>
        {detail}
      </T>
      <View testID={testID}>
        <Segmented options={[...ON_OFF]} value={on ? 'on' : 'off'} onChange={(v) => set(v === 'on')} />
      </View>
    </View>
  );
  return (
    <View style={{ gap: space.lg }}>
      {row(
        'Workout in progress',
        'Stays in your notification shade during a workout, with a live workout clock and rest countdown. Tap it to jump back in.',
        settings.workoutNotification,
        (on) => update({ workoutNotification: on }),
        'notify-workout',
      )}
      {row(
        'Rest is over',
        'Alerts you when your rest ends while the app is in the background or the screen is off.',
        settings.restNotification,
        (on) => update({ restNotification: on }),
        'notify-rest',
      )}
      <T variant="caption" muted>
        If nothing shows, check that notifications are allowed for LiftPrint in Android settings.
      </T>
    </View>
  );
}

function WorkoutDefaults() {
  const { settings, update } = useSettings();
  const [rest, setRest] = useState(String(settings.defaultRestSeconds));

  const saveRest = () => {
    const r = Number(rest);
    if (!Number.isInteger(r) || r < 0 || r > 900) return Dialog.alert('Rest must be 0–900 seconds.');
    update({ defaultRestSeconds: r });
  };

  return (
    <View style={{ gap: space.md }}>
      <Field label="Rest timer (seconds)" keyboardType="number-pad" value={rest} onChangeText={setRest} onEndEditing={saveRest} />
      <T variant="small" muted weight="600">
        Rep range for new exercises
      </T>
      <T variant="caption" muted>
        Shown as the target in each reps field during a workout.
      </T>
      <RepRangePicker min={settings.repMin} max={settings.repMax} onChange={(repMin, repMax) => update({ repMin, repMax })} />
    </View>
  );
}

const TYPE_LABEL: Record<HealthRecordType, string> = {
  Steps: 'Steps',
  ActiveCaloriesBurned: 'Active calories',
  Weight: 'Weight',
};

function HealthConnectSection({ health }: { health: ReturnType<typeof useHealth> }) {
  const { status } = health;
  if (!status) return null;
  if (status.kind === 'unavailable') {
    return (
      <Card>
        <T muted>Health Connect isn&apos;t available on this phone.</T>
      </Card>
    );
  }
  if (status.kind === 'needs_update') {
    return (
      <Card>
        <T muted>Health Connect needs an update before this app can read from it.</T>
        <Button
          title="Update in Play Store"
          variant="secondary"
          onPress={() => Linking.openURL('market://details?id=com.google.android.apps.healthdata')}
        />
      </Card>
    );
  }
  return (
    <Card>
      {health.connected ? (
        <>
          <T>Reading: {status.granted.map((t) => TYPE_LABEL[t]).join(', ')}</T>
          <T variant="small" muted>
            Read-only: this app doesn&apos;t write anything to Health Connect yet. Your weight can fill in the goals
            calculator. Active calories are shown on Today for interest only. {ACTIVE_KCAL_SHORT}
          </T>
          <T variant="caption" muted>
            {HEALTH_FRESHNESS}
          </T>
          {status.granted.length < 3 ? (
            <Button title="Allow the rest" variant="secondary" onPress={health.connect} />
          ) : null}
          <Button title="Manage in Health Connect" variant="ghost" onPress={openHealthSettings} />
        </>
      ) : (
        <>
          <T muted>
            Read steps, active calories and weigh-ins from your watch, scale or other apps. Read-only; nothing is
            written back.
          </T>
          <Button title="Connect Health Connect" variant="secondary" onPress={health.connect} />
        </>
      )}
    </Card>
  );
}
