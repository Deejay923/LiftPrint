/**
 * One exercise: how to do it (written steps, the animated figure, Watch how, your photo and
 * setup notes), your history of it, and your records with a progress chart. Opened from the
 * workout, the past-workout screen, the picker's preview and the Exercises library.
 */
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dialog } from '@/components/Dialog';
import { WayChip } from '@/components/WayChip';
import { ExerciseAnimation } from '@/components/ExerciseAnimation';
import { LineChart } from '@/components/LineChart';
import { MovementJoinModal } from '@/components/MovementJoin';
import { ActionSheet, PromptSheet } from '@/components/Sheet';
import { Button, Card, EmptyState, Row, Segmented, T } from '@/components/ui';
import { EQUIPMENT_LABEL, MUSCLE_LABEL, type Muscle } from '@/data/exercises';
import { figureFor } from '@/data/figures';
import { getExercise, setExerciseWay, updateExercisePrefs, type ExerciseRow } from '@/db/exercises';
import { exerciseHistory, workoutNames, type HistorySet } from '@/db/history';
import { getScheme } from '@/db/schemes';
import type { LoadType } from '@/db/types';
import { inRange, type TimeRange } from '@/lib/chart';
import { formatDateLabel, toLocalDate } from '@/lib/dates';
import { isCompound, isUnilateral, youtubeUrl } from '@/lib/exercise';
import {
  bestSetOf,
  chartMetrics,
  displayMetric,
  formatMetric,
  groupSessions,
  LOWER_IS_BETTER,
  METRIC_LABEL,
  seriesFor,
  type ChartMetric,
  type Session,
} from '@/lib/exerciseStats';
import { logError } from '@/lib/errorLog';
import { SORENESS_NOTE } from '@/lib/guidance';
import { deletePhoto, photoUri, pickPhoto, PhotoPermissionError } from '@/lib/photos';
import { bestsFor, E1RM_MAX_REPS, formatRecordValue, recordLabel, recordUnit, type PrRecord } from '@/lib/prs';
import { customWay, type ExerciseWay } from '@/lib/movementView';
import { formatLoggedSet, setLabels } from '@/lib/setFormat';
import { exerciseUnit } from '@/lib/units';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { useMovementView, useRefreshMovements } from '@/state/MovementsContext';
import { useSettings } from '@/state/SettingsContext';
import { radius, space, useTheme } from '@/theme';

type Tab = 'about' | 'history' | 'records';

const LOAD_LABEL: Record<LoadType, string> = {
  total: 'Total weight',
  per_hand: 'Per hand (a pair)',
  bodyweight_plus: 'Body weight + added',
  assisted: 'Assisted (lower is harder)',
};

function parseList(json: string): string[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export default function ExercisePage() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const aw = useActiveWorkout();
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(initialTab === 'history' || initialTab === 'records' ? initialTab : 'about');
  const [ex, setEx] = useState<ExerciseRow | null | undefined>(undefined);
  const [history, setHistory] = useState<HistorySet[]>([]);
  const [names, setNames] = useState<Map<string, { name: string; local_date: string }>>(new Map());
  const [schemeName, setSchemeName] = useState<string | null>(null);

  const load = useCallback(async () => {
    const e = await getExercise(db, id);
    setEx(e);
    if (!e) return;
    const h = await exerciseHistory(db, e.id);
    setHistory(h);
    setNames(await workoutNames(db, [...new Set(h.map((s) => s.workout_id))]));
    setSchemeName(e.default_scheme_id ? ((await getScheme(db, e.default_scheme_id))?.name ?? null) : null);
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const sessions = useMemo(() => groupSessions(history), [history]);
  const unit = exerciseUnit([...history].reverse(), [], settings.unit);

  /** Saves a user-owned column, and refreshes the workout in progress so it shows the change. */
  const savePrefs = async (prefs: Parameters<typeof updateExercisePrefs>[2]): Promise<boolean> => {
    if (!ex) return false;
    try {
      await updateExercisePrefs(db, ex.id, prefs);
    } catch (e) {
      Dialog.alert("Couldn't save", e instanceof Error ? e.message : String(e));
      return false;
    }
    try {
      await load();
      if (aw.full) await aw.reload();
    } catch {
      // Saved; the screens catch up on their next load.
    }
    return true;
  };

  if (ex === undefined) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} />;
  if (ex === null) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: space.lg }}>
        <Stack.Screen options={{ headerShown: false }} />
        <EmptyState title="Exercise not found" action={<Button title="Back" onPress={() => router.back()} />} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <Row style={[styles.header, { borderBottomColor: c.border }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={styles.iconBtn} testID="exercise-back">
          <T variant="title">‹</T>
        </Pressable>
        <T variant="title" numberOfLines={1} style={{ flex: 1 }} testID="exercise-title">
          {ex.name}
        </T>
      </Row>
      <View style={{ paddingHorizontal: space.md, paddingTop: space.sm }}>
        <Segmented
          options={[
            { label: 'About', value: 'about' as Tab },
            { label: 'History', value: 'history' as Tab },
            { label: 'Records', value: 'records' as Tab },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {tab === 'about' ? <About ex={ex} schemeName={schemeName} onPrefs={savePrefs} onReload={load} /> : null}
        {tab === 'history' ? <HistoryTab ex={ex} sessions={sessions} names={names} fallbackUnit={settings.unit} /> : null}
        {tab === 'records' ? <RecordsTab ex={ex} history={history} sessions={sessions} unit={unit} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ───────── Part of a movement (custom exercises) ───────── */

/**
 * Join, change or leave a movement. The only way a custom made before movements existed can
 * join one. History never moves: the exercise keeps its own sets whichever way it sits.
 */
function MovementCard({ ex, onReload }: { ex: ExerciseRow; onReload: () => Promise<void> }) {
  const db = useSQLiteContext();
  const aw = useActiveWorkout();
  const view = useMovementView();
  const refreshMovements = useRefreshMovements();
  const [editing, setEditing] = useState(false);
  const stored = customWay(ex);
  const found = view.wayOf(ex.id);
  const text = found
    ? `${found.movement.name} · ${found.way.label}`
    : stored
      ? 'Its choices are the same as another exercise in that movement, so it isn\'t shown there. Change them or leave.'
      : 'Not part of a movement. Join one to switch between it and the built-in ways in one tap.';

  /** Saves, then every screen's movements, this page and the workout in progress catch up. */
  const save = async (way: ExerciseWay | null) => {
    await setExerciseWay(db, ex.id, way);
    await refreshMovements();
    try {
      await onReload();
      if (aw.full) await aw.reload();
    } catch (e) {
      // Saved; the screens catch up on their next load.
      logError('movement card reload', e);
    }
  };
  const leave = () => {
    const name = (stored && view.movement(stored.movementId)?.name) ?? 'the movement';
    Dialog.alert(`Take it out of ${name}?`, `${ex.name} keeps its history. It just won't be one of ${name}'s ways any more.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () =>
          void save(null).catch((e: unknown) => Dialog.alert("Couldn't save", e instanceof Error ? e.message : String(e))),
      },
    ]);
  };

  return (
    <Card style={{ gap: space.xs }} testID="movement-card">
      <T variant="small" weight="700">
        Part of a movement
      </T>
      <T variant="small" muted={!found} testID="movement-card-text">
        {text}
      </T>
      <Row gap={space.sm} style={{ marginTop: space.xs }}>
        <Button
          title={stored ? 'Change' : 'Join a movement'}
          variant="secondary"
          onPress={() => setEditing(true)}
          testID="movement-card-change"
        />
        {stored ? <Button title="Leave" variant="ghost" onPress={leave} testID="movement-card-leave" /> : null}
      </Row>
      <MovementJoinModal visible={editing} exerciseName={ex.name} initial={stored} onSave={save} onClose={() => setEditing(false)} />
    </Card>
  );
}

/* ───────── About ───────── */

function About({
  ex,
  schemeName,
  onPrefs,
  onReload,
}: {
  ex: ExerciseRow;
  schemeName: string | null;
  /** Resolves true once saved (false: it failed and the user was told). */
  onPrefs: (prefs: Parameters<typeof updateExercisePrefs>[2]) => Promise<boolean>;
  onReload: () => Promise<void>;
}) {
  const aw = useActiveWorkout();
  const [editingNote, setEditingNote] = useState(false);
  const [photoMenu, setPhotoMenu] = useState(false);
  const figure = figureFor(ex.id);
  const steps = parseList(ex.steps);
  const cues = parseList(ex.cues);
  const mistakes = parseList(ex.mistakes);
  const secondary = parseList(ex.secondary_muscles) as Muscle[];
  const photo = photoUri(ex.photo_uri);
  const weighted = ex.log_type === 'weight_reps' || ex.log_type === 'bodyweight_reps' || ex.log_type === 'weight_duration';

  const addPhoto = async (source: 'camera' | 'library') => {
    try {
      const name = await pickPhoto(source, ex.id);
      if (!name) return;
      const old = ex.photo_uri;
      // Only drop the old file once the new name is saved; on failure the new copy goes instead.
      if (await onPrefs({ photo_uri: name })) deletePhoto(old);
      else deletePhoto(name);
    } catch (e) {
      Dialog.alert(e instanceof PhotoPermissionError ? 'Permission needed' : "Couldn't add the photo", e instanceof Error ? e.message : String(e));
    }
  };
  const removePhoto = () =>
    Dialog.alert('Remove your photo?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const old = ex.photo_uri;
          if (await onPrefs({ photo_uri: null })) deletePhoto(old);
        },
      },
    ]);

  /** One side at a time: in a workout in progress, the sets already typed are converted too. */
  const setOneSide = async (on: boolean) => {
    if (aw.full?.exercises.some((e) => e.exercise.id === ex.id)) {
      try {
        await aw.setPerSide(ex.id, on);
      } catch (e) {
        Dialog.alert("Couldn't save", e instanceof Error ? e.message : String(e));
      }
      // setPerSide refreshes the workout, not this page: reload so the chip shows the change.
      await onReload();
      return;
    }
    await onPrefs({ unilateral_override: on ? 1 : 0 });
  };

  return (
    <>
      {photo ? (
        <Pressable onPress={() => setPhotoMenu(true)} accessibilityRole="button" accessibilityLabel="Your photo. Change or remove it">
          <ExercisePhoto uri={photo} />
        </Pressable>
      ) : null}

      {figure ? (
        <Card style={{ padding: space.sm }}>
          <ExerciseAnimation figure={figure} label={`Animation of ${ex.name}`} />
        </Card>
      ) : null}

      <Row>
        <Button
          title="▶ Watch how"
          variant="secondary"
          style={{ flex: 1 }}
          onPress={() =>
            Linking.openURL(youtubeUrl(ex.name)).catch(() => Dialog.alert("Couldn't open YouTube", 'No app on this phone can open the link.'))
          }
          accessibilityLabel={`Watch how to do ${ex.name} on YouTube`}
          testID="watch-how"
        />
        {!photo ? (
          <Button title="📷 Your photo" variant="secondary" style={{ flex: 1 }} onPress={() => setPhotoMenu(true)} testID="add-photo" />
        ) : null}
      </Row>

      <Card style={{ gap: space.xs }}>
        <T variant="small" muted>
          {MUSCLE_LABEL[ex.primary_muscle] ?? ex.primary_muscle}
          {secondary.length ? ` · also ${secondary.map((m) => MUSCLE_LABEL[m] ?? m).join(', ').toLowerCase()}` : ''}
        </T>
        <WayChip exerciseId={ex.id} onChange={(eid) => router.replace({ pathname: '/exercise/[id]', params: { id: eid } })} />
        <T variant="small" muted>
          {EQUIPMENT_LABEL[ex.equipment] ?? ex.equipment}
          {weighted ? ` · ${LOAD_LABEL[ex.load_type]}` : ''}
          {ex.is_custom ? ' · custom' : ''}
        </T>
        {weighted ? (
          <Row gap={space.sm} style={{ flexWrap: 'wrap', marginTop: space.xs }}>
            <FlagChip label="Compound" on={isCompound(ex)} onPress={() => void onPrefs({ compound_override: isCompound(ex) ? 0 : 1 })} />
            <FlagChip label="One side at a time" on={isUnilateral(ex)} onPress={() => void setOneSide(!isUnilateral(ex))} />
          </Row>
        ) : null}
        {weighted && isUnilateral(ex) ? (
          <Row gap={space.sm} style={{ marginTop: space.xs }}>
            <T variant="small" muted>
              Weaker side
            </T>
            {(['L', 'R'] as const).map((s) => (
              <FlagChip
                key={s}
                label={s === 'L' ? 'Left' : 'Right'}
                on={ex.weaker_side === s}
                onPress={() => void onPrefs({ weaker_side: ex.weaker_side === s ? null : s })}
              />
            ))}
          </Row>
        ) : null}
        {schemeName ? (
          <T variant="small" muted>
            Default scheme: {schemeName}
          </T>
        ) : null}
      </Card>

      {ex.is_custom ? <MovementCard ex={ex} onReload={onReload} /> : null}

      <Pressable
        onPress={() => setEditingNote(true)}
        accessibilityRole="button"
        accessibilityLabel={ex.setup_note ? 'Edit setup and notes' : 'Add setup and notes'}
        testID="setup-note"
      >
        <Card style={{ gap: space.xs }}>
          <T variant="small" weight="700">
            ⚙ Setup &amp; notes
          </T>
          <T variant="small" muted={!ex.setup_note}>
            {ex.setup_note || 'Seat height, pin, grip, cues that work for you… Shown in every workout.'}
          </T>
        </Card>
      </Pressable>

      {steps.length ? (
        <Section title="How to do it">
          {steps.map((s, i) => (
            <Row key={i} gap={space.sm} style={{ alignItems: 'flex-start' }}>
              <T weight="700" style={{ width: 20 }}>
                {i + 1}.
              </T>
              <T style={{ flex: 1 }}>{s}</T>
            </Row>
          ))}
        </Section>
      ) : null}
      {cues.length ? (
        <Section title="Cues">
          {cues.map((s, i) => (
            <T key={i}>• {s}</T>
          ))}
        </Section>
      ) : null}
      {mistakes.length ? (
        <Section title="Common mistakes">
          {mistakes.map((s, i) => (
            <T key={i}>✗ {s}</T>
          ))}
        </Section>
      ) : null}
      {!steps.length && ex.is_custom ? (
        <T variant="small" muted>
          Custom exercise: add your own cues in Setup &amp; notes, or use Watch how.
        </T>
      ) : null}

      <T variant="caption" muted testID="soreness-note">
        {SORENESS_NOTE}
      </T>

      <PromptSheet
        visible={editingNote}
        title="Setup & notes"
        message={`Shown every time you do ${ex.name}.`}
        initial={ex.setup_note ?? ''}
        placeholder="e.g. seat 4, pin 3, rope attachment"
        multiline
        onSubmit={(t) => void onPrefs({ setup_note: t.trim() || null })}
        onClose={() => setEditingNote(false)}
      />
      <ActionSheet
        visible={photoMenu}
        title="Your photo"
        options={[
          { label: 'Take a photo', onPress: () => void addPhoto('camera') },
          { label: 'Choose from gallery', onPress: () => void addPhoto('library') },
          ...(photo ? [{ label: 'Remove photo', destructive: true, onPress: removePhoto }] : []),
        ]}
        onClose={() => setPhotoMenu(false)}
      />
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card style={{ gap: space.xs }}>
      <T variant="small" muted weight="600" style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {title}
      </T>
      {children}
    </Card>
  );
}

function FlagChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={[styles.chip, { backgroundColor: on ? c.accent : c.surfaceAlt }]}
    >
      <T variant="small" weight="600" color={on ? c.accentText : c.text}>
        {on ? '✓ ' : ''}
        {label}
      </T>
    </Pressable>
  );
}

/* ───────── History ───────── */

function HistoryTab({
  ex,
  sessions,
  names,
  fallbackUnit,
}: {
  ex: ExerciseRow;
  sessions: Session<HistorySet>[];
  names: Map<string, { name: string; local_date: string }>;
  fallbackUnit: 'kg' | 'lb';
}) {
  const { c } = useTheme();
  if (sessions.length === 0) {
    return <EmptyState title="No history yet" message={`Log ${ex.name} in a workout and every session shows up here.`} />;
  }
  return (
    <>
      {[...sessions].reverse().map((s) => {
        const unit = exerciseUnit(s.sets, [], fallbackUnit);
        const best = bestSetOf(ex, s.sets);
        const info = names.get(s.workoutId);
        const labels = setLabels(s.sets.map((x) => ({ type: x.type, to_failure: x.target_to_failure, rep_max: x.target_rep_max })));
        return (
          <Pressable
            key={s.workoutId}
            onPress={() => router.push(`/workout/${s.workoutId}`)}
            accessibilityRole="button"
            accessibilityLabel={`${info?.name ?? 'Workout'}, ${formatDateLabel(info?.local_date ?? toLocalDate(new Date(s.startedAt)))}`}
            testID="exercise-session"
          >
            <Card style={{ gap: 2 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T weight="700">{formatDateLabel(info?.local_date ?? toLocalDate(new Date(s.startedAt)))}</T>
                <T variant="small" muted numberOfLines={1} style={{ flexShrink: 1, marginLeft: space.sm }}>
                  {info?.name ?? ''} ›
                </T>
              </Row>
              {s.sets.map((set, i) => (
                <Row key={set.id} gap={space.sm}>
                  <T variant="small" muted style={{ width: 24 }}>
                    {labels[i]}
                  </T>
                  <T variant="small" weight={best?.id === set.id ? '700' : '400'} color={best?.id === set.id ? c.accentInk : undefined}>
                    {formatLoggedSet(set, ex, unit)}
                    {best?.id === set.id ? '  ★ best' : ''}
                  </T>
                </Row>
              ))}
            </Card>
          </Pressable>
        );
      })}
    </>
  );
}

/* ───────── Records ───────── */

const RANGES: { label: string; value: TimeRange }[] = [
  { label: '3M', value: '3m' },
  { label: '1Y', value: '1y' },
  { label: 'All', value: 'all' },
];

/** Main records, in this order; rep PRs go in their own table. */
const MAIN_KINDS = ['e1rm', 'heaviest', 'volume', 'added', 'reps', 'duration', 'carry', 'distance', 'pace'] as const;

function RecordsTab({
  ex,
  history,
  sessions,
  unit,
}: {
  ex: ExerciseRow;
  history: HistorySet[];
  sessions: Session<HistorySet>[];
  unit: 'kg' | 'lb';
}) {
  const { c } = useTheme();
  const metrics = chartMetrics(ex);
  const [metric, setMetric] = useState<ChartMetric>(metrics[0]);
  const [range, setRange] = useState<TimeRange>('all');
  const bests = useMemo(() => bestsFor(ex, history), [ex, history]);
  const series = useMemo(() => seriesFor(ex, sessions, metric), [ex, sessions, metric]);
  const shown = inRange(series, range).map((p) => ({ x: p.x, y: displayMetric(metric, p.y, unit) }));
  const thisYear = new Date().getFullYear();
  const withYear = shown.some((p) => new Date(p.x).getFullYear() !== thisYear);

  if (history.length === 0) {
    return <EmptyState title="No records yet" message="Your first session sets the baseline. Records start counting from the next one." />;
  }

  const all = [...bests.values()];
  const main = MAIN_KINDS.flatMap((k) => all.filter((r) => r.kind === k).sort(bySide));
  const repTable = all
    .filter((r) => (r.kind === 'rep' || r.kind === 'assist') && r.n != null)
    .sort((a, b) => (a.n ?? 0) - (b.n ?? 0) || bySide(a, b));
  const when = (r: PrRecord) => formatDateLabel(toLocalDate(new Date(r.set.started_at)));

  return (
    <>
      <Card style={{ gap: space.sm }}>
        {metrics.length > 1 ? (
          <Segmented options={metrics.map((m) => ({ label: METRIC_LABEL[m], value: m }))} value={metric} onChange={setMetric} />
        ) : (
          <T weight="700">{METRIC_LABEL[metric]}</T>
        )}
        <LineChart
          points={shown}
          formatY={(v) => formatMetric(metric, v, unit, false)}
          formatX={(x) =>
            new Date(x).toLocaleDateString(
              undefined,
              // Year too once the ends could fall in different years, or "Dec 10" reads as this year.
              withYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' },
            )
          }
          accessibilityLabel={`${METRIC_LABEL[metric]} per session`}
        />
        <Segmented options={RANGES} value={range} onChange={setRange} />
        {LOWER_IS_BETTER.has(metric) ? (
          <T variant="caption" muted>
            Lower is better.
          </T>
        ) : null}
        {metric === 'e1rm' ? (
          <T variant="caption" muted>
            Estimated 1RM uses the Epley formula on sets of {E1RM_MAX_REPS} reps or fewer; above that the estimate isn’t reliable.
            {isUnilateral(ex) ? ' One side at a time: the chart follows your weaker side.' : ''}
          </T>
        ) : null}
      </Card>

      {main.length ? (
        <Card style={{ gap: space.xs }} >
          <T variant="small" muted weight="600" style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Personal records
          </T>
          {main.map((r) => (
            <RecordRow key={`${r.kind}${r.side ?? ''}`} label={cap(recordLabel(r))} value={formatRecordValue(r, recordUnit(r, unit))} when={when(r)} />
          ))}
        </Card>
      ) : null}

      {repTable.length ? (
        <Card style={{ gap: space.xs }}>
          <T variant="small" muted weight="600" style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
            {repTable[0].kind === 'assist' ? 'Least assistance by reps' : 'Best by reps'}
          </T>
          {repTable.map((r) => (
            <RecordRow
              key={`${r.kind}${r.n}${r.side ?? ''}`}
              label={`${r.n}+ ${r.n === 1 ? 'rep' : 'reps'}${r.side ? (r.side === 'L' ? ', left' : ', right') : ''}`}
              value={formatRecordValue(r, recordUnit(r, unit))}
              when={when(r)}
            />
          ))}
        </Card>
      ) : null}
      <T variant="caption" muted style={{ color: c.textMuted }}>
        Warm-up sets don’t count. A record has to beat every earlier set; ties keep the first.
      </T>
    </>
  );
}

function RecordRow({ label, value, when }: { label: string; value: string; when: string }) {
  return (
    <View style={styles.recordRow} testID="record-row">
      <T variant="small" style={{ flex: 1 }}>
        {label}
      </T>
      <T variant="small" weight="700">
        {value}
      </T>
      <T variant="caption" muted style={{ width: 84, textAlign: 'right' }}>
        {when}
      </T>
    </View>
  );
}

function bySide(a: PrRecord, b: PrRecord): number {
  return (a.side ?? '').localeCompare(b.side ?? '');
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Frame shapes a photo may take: from a little taller than wide (4:5) to landscape (4:3). */
const PHOTO_MIN_RATIO = 4 / 5;
const PHOTO_MAX_RATIO = 4 / 3;

/**
 * The photo at its own shape, so a portrait shot isn't squeezed into a landscape box. Very tall
 * or very wide photos are clamped and trimmed a little at the edges rather than taking the screen.
 */
function ExercisePhoto({ uri }: { uri: string }) {
  const { c } = useTheme();
  const [ratio, setRatio] = useState(PHOTO_MAX_RATIO);
  return (
    <Image
      source={{ uri }}
      style={[styles.photo, { aspectRatio: ratio, backgroundColor: c.surfaceAlt }]}
      resizeMode="cover"
      testID="exercise-photo"
      onLoad={(e) => {
        const { width, height } = e.nativeEvent.source;
        if (width > 0 && height > 0) setRatio(Math.min(PHOTO_MAX_RATIO, Math.max(PHOTO_MIN_RATIO, width / height)));
      }}
    />
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: space.sm },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xxl * 2 },
  photo: { width: '100%', borderRadius: radius.lg },
  recordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 36, justifyContent: 'center' },
});
