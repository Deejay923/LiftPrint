import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { ExperiencePicker } from '@/components/ExperiencePicker';
import { GoalsEditor } from '@/components/GoalsEditor';
import { WeeklyGoalsSettings } from '@/components/WeeklyGoalsSettings';
import { SchemePickerSheet, showSchemeInfo } from '@/components/SchemePickerSheet';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ActionSheet } from '@/components/Sheet';
import { useTimeInput } from '@/components/TimeField';
import { Button, Card, Field, ListItem, Row, Screen, SectionTitle, Segmented, T } from '@/components/ui';
import { BackupError } from '@/db/backup';
import { photoBackupSummary, pickAndImportBackup, saveBackupToFolder, shareBackup } from '@/db/backupFile';
import { WARN_PHOTO_BYTES } from '@/db/backupZip';
import { deleteImportedHealthData, importedHealthCount } from '@/db/health';
import { deleteScheme, duplicateScheme, listSchemes } from '@/db/schemes';
import { ACTIVE_KCAL_SHORT, HEALTH_FRESHNESS } from '@/health/copy';
import { openHealthSettings, SUPPORTED_TYPES, type HealthRecordType } from '@/health/source';
import { useHealthOnFocus, type HealthState } from '@/health/HealthContext';
import { appVersionLabel, sendFeedback, shareFeedback } from '@/lib/appInfo';
import { parsePlateList } from '@/lib/plates';
import { describeSets, timeCostMinutes, type Scheme } from '@/lib/schemes';
import { TIP_RULES, TIP_RULE_LABEL } from '@/lib/tips';
import { formatNumber, parseDecimal } from '@/lib/units';
import { REST_CHANNELS } from '@/lib/workoutNotifications';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { exerciseEvents, photoEvents, weightEvents } from '@/state/events';
import { useSettings } from '@/state/SettingsContext';
import { space, useTheme } from '@/theme';

export default function Profile() {
  const db = useSQLiteContext();
  const { settings, update, reload } = useSettings();
  const { c } = useTheme();
  const aw = useActiveWorkout();
  const [editingGoals, setEditingGoals] = useState(false);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [exportMenu, setExportMenu] = useState(false);
  /** One import only: never saved, and switched back off after every import. */
  const [restoreDeleted, setRestoreDeleted] = useState(false);
  /** Off every time the screen opens: body photos only go into a backup when asked for. */
  const [includePhotos, setIncludePhotos] = useState(false);
  const [photoInfo, setPhotoInfo] = useState<{ count: number; bytes: number }>({ count: 0, bytes: 0 });
  const health = useHealthOnFocus();

  useFocusEffect(
    useCallback(() => {
      void photoBackupSummary(db).then(setPhotoInfo, () => setPhotoInfo({ count: 0, bytes: 0 }));
      // Another screen can open on top of this one, so leaving is what switches Include photos back off.
      return () => setIncludePhotos(false);
    }, [db]),
  );

  const exportData = async (where: 'phone' | 'share', withPhotos: boolean) => {
    setBusy('export');
    try {
      if (where === 'share') {
        await shareBackup(db, withPhotos);
      } else {
        const saved = await saveBackupToFolder(db, withPhotos);
        if (saved) Dialog.alert('Backup saved', `${saved.file} is in ${saved.folder}.`);
      }
    } catch (e) {
      Dialog.alert('Export failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const runImport = async (mode: 'replace' | 'merge') => {
    setBusy('import');
    try {
      const res = await pickAndImportBackup(db, mode, { restoreDeleted: mode === 'merge' && restoreDeleted });
      if (res) {
        await reload();
        // The backup may hold a workout in progress: show it (and its resume banner) now.
        await aw.reload();
        photoEvents.emit();
        // Custom exercises in the backup may have joined movements.
        exerciseEvents.emit();
        void photoBackupSummary(db).then(setPhotoInfo, () => undefined);
        const photos =
          res.photosRestored > 0 ? ` ${res.photosRestored} ${res.photosRestored === 1 ? 'photo' : 'photos'} restored.` : '';
        const failed =
          res.photosFailed > 0
            ? ` ${res.photosFailed} ${res.photosFailed === 1 ? 'photo' : 'photos'} couldn't be saved and will show a placeholder.`
            : '';
        Dialog.alert('Import complete', `${res.rows} records imported.${photos}${failed}`);
      }
    } catch (e) {
      const msg = e instanceof BackupError ? e.message : `Nothing was changed. (${e instanceof Error ? e.message : e})`;
      Dialog.alert('Import failed', msg);
    } finally {
      setBusy(null);
      setRestoreDeleted(false);
    }
  };

  /** Export from the menu. A big photo set asks first: it takes a while and makes a big file. */
  const chooseExport = (where: 'phone' | 'share') => {
    if (includePhotos && photoInfo.bytes > WARN_PHOTO_BYTES) {
      Dialog.alert(
        'Big backup',
        `Your photos are ${formatMb(photoInfo.bytes)}. The backup will take a while to make and the file will be large.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Without photos', onPress: () => void exportData(where, false) },
          { text: 'With photos', onPress: () => void exportData(where, true) },
        ],
      );
      return;
    }
    void exportData(where, includePhotos);
  };

  const confirmImport = () =>
    aw.full
      ? Dialog.alert('Workout in progress', 'Finish or discard the workout in progress first, then import the backup.')
      : Dialog.alert(
          'Import backup',
          `Replace deletes everything on this phone first. Merge keeps both, newest edit wins${
            restoreDeleted
              ? ', and brings back anything you deleted on this phone that the backup still has.'
              : '. Things you deleted on this phone stay deleted.'
          }`,
          [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Merge', onPress: () => runImport('merge') },
      { text: 'Replace all', style: 'destructive', onPress: () => runImport('replace') },
          ],
        );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Profile" />
      <Screen edges={['bottom']}>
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
              {settings.nutritionMode === 'full' ? <Goal label="Carbs" value={`${settings.carbsGoal} g`} /> : null}
              {settings.nutritionMode === 'full' ? <Goal label="Fat" value={`${settings.fatGoal} g`} /> : null}
            </Row>
          </Card>
        )}
        <Card>
          <T weight="600">Food diary tracks</T>
          <View testID="nutrition-mode">
            <Segmented
              options={[
                { label: 'Everything', value: 'full' },
                { label: 'Calories + protein', value: 'kcalProtein' },
              ]}
              value={settings.nutritionMode}
              onChange={(nutritionMode) => update({ nutritionMode })}
            />
          </View>
          <T variant="caption" muted>
            Calories + protein hides carbs and fat in the diary. Your carb and fat goals are kept.
          </T>
        </Card>

        <WeeklyGoalsSettings />

        <SectionTitle>Workout defaults</SectionTitle>
        <Card>
          <WorkoutDefaults />
        </Card>

        <SectionTitle right={<Button title="Which should I use?" variant="ghost" onPress={() => router.push('/scheme/guide')} />}>
          Set schemes
        </SectionTitle>
        <SetSchemes />

        <SectionTitle>Barbell</SectionTitle>
        <Card>
          <BarbellSettings />
        </Card>

        <SectionTitle>Notifications</SectionTitle>
        <Card>
          <NotificationSettings />
        </Card>

        <SectionTitle>Tips</SectionTitle>
        <Card>
          <TipSettings />
        </Card>

        <SectionTitle>Appearance</SectionTitle>
        <Card>
          <View testID="appearance">
            <Segmented
              options={[
                { label: 'System', value: 'system' },
                { label: 'Light', value: 'light' },
                { label: 'Dark', value: 'dark' },
              ]}
              value={settings.appearance}
              onChange={(appearance) => update({ appearance })}
            />
          </View>
          <T variant="caption" muted>
            System follows your phone&apos;s dark mode setting.
          </T>
          <T weight="600" style={{ marginTop: space.sm }}>
            Dark style
          </T>
          <View testID="dark-style">
            <Segmented
              options={[
                { label: 'Black', value: 'black' },
                { label: 'Navy', value: 'navy' },
              ]}
              value={settings.darkStyle}
              onChange={(darkStyle) => update({ darkStyle })}
            />
          </View>
          <T variant="caption" muted>
            Used whenever dark mode is on. Black saves battery on OLED screens; Navy is softer.
          </T>
        </Card>

        <SectionTitle>Health Connect</SectionTitle>
        <HealthConnectSection health={health} />

        <SectionTitle>Your data</SectionTitle>
        <Card>
          <T variant="small" muted>
            Your data is kept on this phone, not on a LiftPrint server. If Android backup to your Google account is on, it
            includes the app&apos;s data but never your photos; treat it as a safety net only. Export a backup regularly (save
            it to a folder on this phone, to Drive, or email it to yourself) so you can restore it after reinstalling or on a
            new phone. Your
            progress and exercise photos are in the backup only if you switch on Include photos below; without it, on a new
            phone you’d need to add them again.
          </T>
          <Row style={{ justifyContent: 'space-between', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <T weight="600">Include photos</T>
              <T variant="caption" muted testID="include-photos-detail">
                {photoInfo.count === 0
                  ? 'You have no photos to include.'
                  : `${photoInfo.count} ${photoInfo.count === 1 ? 'photo' : 'photos'}, ${formatMb(photoInfo.bytes)}.`}
              </T>
            </View>
            <Switch
              testID="include-photos"
              accessibilityLabel="Include photos in the backup"
              value={includePhotos}
              disabled={photoInfo.count === 0}
              onValueChange={setIncludePhotos}
              trackColor={{ false: c.surfaceAlt, true: c.accent }}
              thumbColor={c.surface}
            />
          </Row>
          {includePhotos && photoInfo.count > 0 ? (
            <T variant="caption" muted testID="include-photos-warning">
              The backup will hold your body photos, so choose where you save it.
            </T>
          ) : null}
          <View style={{ gap: space.sm }}>
            <Button title="Export backup" loading={busy === 'export'} disabled={busy != null} onPress={() => setExportMenu(true)} testID="export-backup" />
            <Button title="Import backup" variant="secondary" loading={busy === 'import'} disabled={busy != null} onPress={confirmImport} />
            {busy ? (
              <T variant="caption" muted testID="backup-busy">
                {busy === 'export' ? 'Preparing backup…' : 'Reading backup…'}
              </T>
            ) : null}
          </View>
          <Row style={{ justifyContent: 'space-between', gap: space.md }}>
            <T weight="600" style={{ flex: 1 }}>
              Bring back things I deleted
            </T>
            <Switch
              testID="restore-deleted"
              accessibilityLabel="Bring back things I deleted, on the next merge import"
              value={restoreDeleted}
              onValueChange={setRestoreDeleted}
              trackColor={{ false: c.surfaceAlt, true: c.accent }}
              thumbColor={c.surface}
            />
          </Row>
          <T variant="caption" muted>
            Only for undoing a mistake: turn it on if you deleted something by accident and an older backup
            still has it. It applies to the next Merge import only, then switches off. Normally leave it off,
            or a merge would also bring back everything you deleted on purpose since that backup.
          </T>
        </Card>

        <ActionSheet
          visible={exportMenu}
          title="Export backup"
          options={[
            {
              label: 'Save to phone',
              detail: 'Pick a folder, such as Documents. Android doesn’t allow the Download folder itself; make a folder inside it.',
              onPress: () => chooseExport('phone'),
            },
            { label: 'Share', detail: 'Google Drive, email or another app', onPress: () => chooseExport('share') },
          ]}
          onClose={() => setExportMenu(false)}
        />

        <SectionTitle>Feedback</SectionTitle>
        <Card>
          <T variant="small" muted>
            Found a bug or want something changed? This opens an email with your app version and phone model filled in, and,
            if something has failed lately, the app&apos;s recent error messages. Those are kept on this phone until you send
            them. Your workouts, food and health numbers aren&apos;t attached. Read it first and delete anything you&apos;d rather
            not share: nothing is sent until you press send. Add screenshots in the email app.
          </T>
          <Button title="Send feedback" onPress={() => void sendFeedback()} testID="send-feedback" />
          <Button title="Share another way" variant="ghost" onPress={() => void shareFeedback()} />
        </Card>

        <SectionTitle>About</SectionTitle>
        <T variant="caption" muted>
          Food data from Open Food Facts (ODbL) and USDA FoodData Central (public domain).
        </T>
        {/* Long-press opens the hidden Health Connect probe. */}
        <Pressable accessible={false} onLongPress={() => router.push('/health-probe')} testID="app-version-press">
          <T variant="caption" muted testID="app-version">
            LiftPrint {appVersionLabel()}
          </T>
        </Pressable>
      </Screen>
    </SafeAreaView>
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

/** "about 12 MB", or "under 1 MB". */
function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb < 1 ? 'under 1 MB' : `about ${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`;
}

const ON_OFF = [
  { label: 'On', value: 'on' },
  { label: 'Off', value: 'off' },
] as const;

function TipSettings() {
  const { settings, update } = useSettings();
  return (
    <View style={{ gap: space.md }}>
      <T variant="caption" muted>
        Short suggestions on Today, based on your training and food. Turn off the kinds you don&apos;t want.
      </T>
      {TIP_RULES.map((rule) => {
        const on = !settings.tipsOff.includes(rule);
        return (
          <Row key={rule} style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T weight="600">{TIP_RULE_LABEL[rule].title}</T>
              <T variant="caption" muted>
                {TIP_RULE_LABEL[rule].detail}
              </T>
            </View>
            <Switch
              testID={`tip-switch-${rule}`}
              accessibilityLabel={TIP_RULE_LABEL[rule].title}
              value={on}
              onValueChange={(v) => update({ tipsOff: v ? settings.tipsOff.filter((r) => r !== rule) : [...settings.tipsOff, rule] })}
            />
          </Row>
        );
      })}
    </View>
  );
}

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
      <View style={{ gap: space.xs }}>
        <T weight="600">Rest is over</T>
        <T variant="caption" muted>
          Alerts you when your rest ends while the app is in the background or the screen is off. Your phone&apos;s
          ringer still wins: on silent, vibrate or Do Not Disturb, Sound won&apos;t ring. Full silent mode can mute this alert. Vibrate mode
          or a paired watch still buzzes.
        </T>
        <View testID="notify-rest">
          <Segmented
            options={[
              { label: 'Sound', value: 'sound' },
              { label: 'Vibrate', value: 'vibrate' },
              { label: 'Off', value: 'off' },
            ]}
            value={settings.restAlert}
            onChange={(restAlert) => update({ restAlert })}
          />
        </View>
        {Platform.OS === 'android' && settings.restAlert !== 'off' ? (
          <Button
            title="More sound options"
            variant="ghost"
            testID="rest-sound-options"
            onPress={() => openChannelSettings(REST_CHANNELS[settings.restAlert as 'sound' | 'vibrate'])}
          />
        ) : null}
      </View>
      <T variant="caption" muted>
        If nothing shows, check that notifications are allowed for LiftPrint in Android settings.
      </T>
    </View>
  );
}

/** Opens Android's settings page for one notification channel (custom tone, vibration). */
function openChannelSettings(channelId: string) {
  Linking.sendIntent('android.settings.CHANNEL_NOTIFICATION_SETTINGS', [
    { key: 'android.provider.extra.APP_PACKAGE', value: ANDROID_PACKAGE },
    { key: 'android.provider.extra.CHANNEL_ID', value: channelId },
  ]).catch(() => Linking.openSettings());
}

const ANDROID_PACKAGE = 'com.dj923.fitnessapp';

function WorkoutDefaults() {
  const db = useSQLiteContext();
  const { settings, update } = useSettings();
  const [rest, setRest] = useState<number | null>(settings.defaultRestSeconds);
  const restInput = useTimeInput(rest, setRest);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [picking, setPicking] = useState<'compound' | 'isolation' | null>(null);
  useFocusEffect(
    useCallback(() => {
      void listSchemes(db).then(setSchemes);
    }, [db]),
  );
  const nameOf = (id: string) => schemes.find((s) => s.id === id)?.name ?? 'Straight sets';
  const defaultRow = (kind: 'compound' | 'isolation', label: string, help: string) => {
    const id = kind === 'compound' ? settings.compoundSchemeId : settings.isolationSchemeId;
    return (
      <Pressable onPress={() => setPicking(kind)} accessibilityRole="button" accessibilityLabel={`${label}: ${nameOf(id)}`} testID={`default-${kind}`}>
        <T variant="small" muted weight="600">
          {label}
        </T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T weight="600">{nameOf(id)}</T>
          <T color={c.accentInk}>Change ▾</T>
        </Row>
        <T variant="caption" muted>
          {help}
        </T>
      </Pressable>
    );
  };
  const { c } = useTheme();

  const saveRest = () => {
    // A cleared field puts the saved value back rather than complaining about a blank.
    if (rest == null) return setRest(settings.defaultRestSeconds);
    if (rest > 900) return Dialog.alert('Rest must be 15:00 or less.');
    update({ defaultRestSeconds: rest });
  };

  return (
    <View style={{ gap: space.md }}>
      <Field label="Rest timer (m:ss)" {...restInput} onEndEditing={saveRest} />
      {defaultRow('compound', 'Compound default', 'Big multi-joint lifts: squats, presses, rows.')}
      {defaultRow('isolation', 'Isolation default', 'Everything else. An exercise set to “always use” keeps its own.')}
      <View style={{ gap: space.xs }}>
        <T weight="600">Guided mode</T>
        <T variant="caption" muted>
          A coaching line above your next set (“Set 2 of 3: aim for 8–12 reps, stop with 1–2 left”), and feedback after sets
          taken to failure.
        </T>
        <View testID="guided-mode">
          <Segmented options={[...ON_OFF]} value={settings.guidedMode ? 'on' : 'off'} onChange={(v) => update({ guidedMode: v === 'on' })} />
        </View>
      </View>
      <View style={{ gap: space.xs }}>
        <T weight="600">Rate sets (RPE)</T>
        <T variant="caption" muted>
          Long-press F on a set to rate how hard it was, 6 to 10. Tapping F still just marks failure (RPE 10).
        </T>
        <View testID="rpe-enabled">
          <Segmented options={[...ON_OFF]} value={settings.rpeEnabled ? 'on' : 'off'} onChange={(v) => update({ rpeEnabled: v === 'on' })} />
        </View>
      </View>
      <SchemePickerSheet
        visible={picking != null}
        title={picking === 'compound' ? 'Compound default' : 'Isolation default'}
        currentId={picking === 'compound' ? settings.compoundSchemeId : settings.isolationSchemeId}
        onPick={(s) => update(picking === 'compound' ? { compoundSchemeId: s.id } : { isolationSchemeId: s.id })}
        onClose={() => setPicking(null)}
      />
      <T variant="small" muted weight="600">
        How long have you been lifting?
      </T>
      <ExperiencePicker value={settings.experience} onChange={(experience) => update({ experience })} />
    </View>
  );
}

const TYPE_LABEL: Record<HealthRecordType, string> = {
  Steps: 'Steps',
  ActiveCaloriesBurned: 'Active calories',
  Weight: 'Weight',
  SleepSession: 'Sleep',
  RestingHeartRate: 'Resting heart rate',
  BodyFat: 'Body fat',
  Vo2Max: 'VO2 max',
  Distance: 'Distance',
  ExerciseSession: 'Workouts',
  HeartRate: 'Heart rate',
  OxygenSaturation: 'Blood oxygen',
  LeanBodyMass: 'Lean mass',
  BodyWaterMass: 'Body water',
  BoneMass: 'Bone mass',
};

export function HealthConnectSection({ health }: { health: HealthState }) {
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
            calculator. Active calories are shown for interest only. {ACTIVE_KCAL_SHORT}
          </T>
          <T variant="small" muted>
            Used for the Health charts on Progress: daily steps, active calories, sleep (counted on the day you wake
            up), resting heart rate, body fat and VO2 max. Only the daily numbers are kept in the app, never the raw
            readings. A chart only appears once there is data for it.
          </T>
          <T variant="caption" muted>
            {HEALTH_FRESHNESS}
          </T>
          {status.granted.includes('Weight') && !status.history ? (
            <T variant="small" muted>
              Health Connect only shares weigh-ins from the last 30 days until you allow past data.
            </T>
          ) : null}
          {status.granted.length < SUPPORTED_TYPES.length || !status.history ? (
            <Button
              title={status.granted.length < SUPPORTED_TYPES.length ? 'Allow the rest' : 'Allow past data'}
              variant="secondary"
              onPress={health.connect}
            />
          ) : null}
          <Button title="Manage in Health Connect" variant="ghost" onPress={openHealthSettings} />
        </>
      ) : (
        <>
          <T muted>
            Read steps, active calories, weigh-ins, sleep, resting heart rate, body fat and VO2 max from your watch,
            scale or other apps. Read-only; nothing is written back.
          </T>
          <Button title="Connect Health Connect" variant="secondary" onPress={health.connect} />
        </>
      )}
      <ImportedHealthData connected={health.connected} />
    </Card>
  );
}

/**
 * Deletes what the app copied from Health Connect. Only with access off: with access on, the next
 * sync would read it all again, so the button points to Health Connect first.
 */
function ImportedHealthData({ connected }: { connected: boolean }) {
  const db = useSQLiteContext();
  const [count, setCount] = useState<{ days: number; weighIns: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    void importedHealthCount(db).then(setCount, () => setCount(null));
  }, [db]);
  useFocusEffect(load);
  // Access changing (turned off in Health Connect, or a sync after connecting) changes the count.
  useEffect(load, [load, connected]);

  if (!count || count.days + count.weighIns === 0) return null;

  const remove = () => {
    if (connected) {
      Dialog.alert(
        'Turn off access first',
        'While LiftPrint can read Health Connect, it copies this data again on the next sync. Turn off its access in Health Connect, then come back to delete it.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Health Connect', onPress: openHealthSettings },
        ],
      );
      return;
    }
    Dialog.alert(
      'Delete imported health data?',
      'This deletes the steps, sleep, heart rate, active calories, body fat, VO2 max and weigh-ins LiftPrint copied from Health Connect. Weigh-ins and waist entries you added in the app stay. Nothing in Health Connect changes. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await deleteImportedHealthData(db);
              weightEvents.emit();
              load();
            } catch (e) {
              Dialog.alert("Couldn't delete the data", e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  return (
    <>
      <T variant="small" muted testID="health-imported-detail">
        Copied from Health Connect: {count.days} {count.days === 1 ? 'day' : 'days'} of health data
        {count.weighIns > 0 ? `, ${count.weighIns} ${count.weighIns === 1 ? 'weigh-in' : 'weigh-ins'}` : ''}.
      </T>
      <Button title="Delete imported data" variant="danger" loading={busy} onPress={remove} testID="health-delete-imported" />
    </>
  );
}


/** Built-ins (read-only, can be duplicated) and the user's own schemes (edit, duplicate, delete). */
function SetSchemes() {
  const db = useSQLiteContext();
  const { settings, update } = useSettings();
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [menu, setMenu] = useState<Scheme | null>(null);
  const load = useCallback(() => void listSchemes(db).then(setSchemes), [db]);
  useFocusEffect(load);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      load();
    } catch (e) {
      Dialog.alert('Something went wrong', e instanceof Error ? e.message : String(e));
    }
  };

  const confirmDelete = (s: Scheme) =>
    Dialog.alert(`Delete “${s.name}”?`, 'Workouts and routines already planned with it keep their sets.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await deleteScheme(db, s.id);
            // A deleted default falls back to the built-in default.
            if (settings.compoundSchemeId === s.id) await update({ compoundSchemeId: 'builtin:heavy' });
            if (settings.isolationSchemeId === s.id) await update({ isolationSchemeId: 'builtin:straight' });
          }),
      },
    ]);

  return (
    <Card style={{ gap: 0 }}>
      {schemes.map((s) => (
        <ListItem
          key={s.id}
          title={s.builtin ? (s.edited ? `${s.name} · edited` : s.name) : `${s.name} · yours`}
          subtitle={`${describeSets(s.sets)} · ~${timeCostMinutes(s.sets)} min`}
          onPress={() => setMenu(s)}
        />
      ))}
      <Button title="+ New scheme" variant="ghost" onPress={() => router.push('/scheme/new')} testID="new-scheme" />
      <ActionSheet
        visible={menu != null}
        title={menu?.name}
        options={
          menu
            ? [
                { label: 'About this scheme', onPress: () => showSchemeInfo(menu) },
                { label: menu.builtin ? 'Edit sets' : 'Edit', onPress: () => router.push(`/scheme/${menu.id}`) },
                { label: 'Duplicate', onPress: () => run(() => duplicateScheme(db, menu.id)) },
                ...(menu.builtin ? [] : [{ label: 'Delete', destructive: true, onPress: () => confirmDelete(menu) }]),
              ]
            : []
        }
        onClose={() => setMenu(null)}
      />
    </Card>
  );
}

/** Bar weight and available plates for the current unit (plate calculator and warm-ups). */
function BarbellSettings() {
  const { settings, update } = useSettings();
  const unit = settings.unit;
  const [bar, setBar] = useState(formatNumber(settings.barWeight[unit]));
  const [plates, setPlates] = useState(settings.plates[unit].map((p) => formatNumber(p)).join(', '));
  const [shownUnit, setShownUnit] = useState(unit);
  if (shownUnit !== unit) {
    setShownUnit(unit);
    setBar(formatNumber(settings.barWeight[unit]));
    setPlates(settings.plates[unit].map((p) => formatNumber(p)).join(', '));
  }

  const saveBar = () => {
    const v = parseDecimal(bar);
    if (v == null || v < 0 || v > 100) return Dialog.alert(`Bar weight must be 0–100 ${unit}.`);
    update({ barWeight: { ...settings.barWeight, [unit]: v } });
  };
  const savePlates = () => {
    const list = parsePlateList(plates);
    if (!list) return Dialog.alert('List your plates as numbers with a space after each comma, e.g. 45, 35, 25, 10, 5, 2.5');
    update({ plates: { ...settings.plates, [unit]: list } });
  };

  return (
    <View style={{ gap: space.md }}>
      <Field label={`Bar weight (${unit})`} keyboardType="decimal-pad" value={bar} onChangeText={setBar} onEndEditing={saveBar} testID="bar-weight" />
      <Field label={`Plates you have (${unit}, one side)`} value={plates} onChangeText={setPlates} onEndEditing={savePlates} testID="plates" />
      <T variant="caption" muted>
        Used to show the plates per side when you type a barbell or Smith machine weight, and for warm-up sets.
      </T>
    </View>
  );
}
