import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Dialog } from '@/components/Dialog';
import { ResumeBanner } from '@/components/ResumeBanner';
import { ActionSheet, type SheetOption } from '@/components/Sheet';
import { Button, Card, EmptyState, Row, Screen, SectionTitle, T } from '@/components/ui';
import { WorkoutListRow } from '@/components/WorkoutListRow';
import { listWorkouts, type WorkoutListItem } from '@/db/history';
import {
  deleteFolder,
  deleteRoutine,
  duplicateRoutine,
  groupByFolder,
  listFolders,
  listRoutines,
  moveRoutine,
  MY_ROUTINES,
  renameFolder,
  upNext,
  type RoutineRow,
  type RoutineSummary,
} from '@/db/routines';
import { ActiveWorkoutExistsError } from '@/db/workouts';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { historyEvents } from '@/state/historyEvents';
import { routineEvents } from '@/state/routineEvents';
import { useSettings } from '@/state/SettingsContext';
import { radius, space, touch, useTheme } from '@/theme';

type Next = Awaited<ReturnType<typeof upNext>>;

export default function Workout() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const { settings } = useSettings();
  const aw = useActiveWorkout();
  const [recent, setRecent] = useState<{ items: WorkoutListItem[]; more: boolean } | null>(null);
  const [routines, setRoutines] = useState<RoutineSummary[] | null>(null);
  const [next, setNext] = useState<Next>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<RoutineRow | null>(null);
  const [moving, setMoving] = useState<RoutineRow | null>(null);
  const [folderMenu, setFolderMenu] = useState<string | null>(null);
  const [folders, setFolders] = useState<string[]>([]);
  const activeId = aw.full?.workout.id;

  const refresh = useCallback(() => {
    // One extra row tells whether there's more than fits (a full page of exactly 5 isn't "more").
    void listWorkouts(db, { limit: 6 }).then((p) => setRecent({ items: p.items.slice(0, 5), more: p.items.length > 5 }));
    listRoutines(db).then(setRoutines);
    listFolders(db).then(setFolders);
    upNext(db).then(setNext);
  }, [db]);
  useFocusEffect(refresh);
  // Also refresh when a workout finishes or is discarded while this tab is showing.
  useEffect(() => {
    refresh();
  }, [refresh, activeId]);
  useEffect(() => routineEvents.subscribe(refresh), [refresh]);
  useEffect(() => historyEvents.subscribe(refresh), [refresh]);

  const [starting, setStarting] = useState<string | null>(null);
  const begin = async (key: string, run: () => Promise<void>) => {
    if (starting) return;
    setStarting(key);
    try {
      await run();
      router.push('/workout/active');
    } catch (e) {
      if (e instanceof ActiveWorkoutExistsError) {
        if (key === 'empty') {
          // Started already (another tap or screen got there first): just open it.
          await aw.reload();
          router.push('/workout/active');
        } else {
          Dialog.alert('Workout in progress', 'Finish or discard the workout in progress before starting another.', [
            { text: 'OK', style: 'cancel' },
            { text: 'Resume', onPress: () => router.push('/workout/active') },
          ]);
        }
      } else {
        Dialog.alert("Couldn't start a workout", e instanceof Error ? e.message : String(e));
      }
    } finally {
      setStarting(null);
    }
  };
  const startEmpty = () => begin('empty', aw.start);
  const startRoutine = (id: string) => begin(id, () => aw.startRoutine(id));

  /** Runs a routine change and refreshes; failures get a dialog instead of vanishing. */
  const change = (what: string, task: () => Promise<unknown>) =>
    task()
      .then(refresh)
      .catch((e: unknown) => Dialog.alert(`Couldn't ${what}`, e instanceof Error ? e.message : String(e)));

  const menuOptions = (): SheetOption[] => {
    if (!menu) return [];
    const r = menu;
    return [
      { label: 'Edit', onPress: () => router.push({ pathname: '/routine/[id]', params: { id: r.id } }) },
      { label: 'Duplicate', onPress: () => void change('duplicate the routine', () => duplicateRoutine(db, r.id)) },
      { label: 'Move to folder…', onPress: () => setMoving(r) },
      {
        label: 'Delete',
        destructive: true,
        onPress: () =>
          Dialog.alert(`Delete “${r.name}”?`, 'Workouts you already did from it stay in your history.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => void change('delete the routine', () => deleteRoutine(db, r.id)) },
          ]),
      },
    ];
  };

  const moveOptions = (): SheetOption[] => {
    if (!moving) return [];
    const r = moving;
    const to = (folder: string | null) => () => void change('move the routine', () => moveRoutine(db, r.id, folder));
    return [
      { label: MY_ROUTINES, selected: r.folder == null, onPress: to(null) },
      ...folders.map((f) => ({ label: f, selected: r.folder === f, onPress: to(f) })),
      {
        label: 'New folder…',
        onPress: () =>
          Dialog.prompt('New folder', {
            placeholder: 'e.g. Summer cut',
            submitLabel: 'Move',
            validate: (t) => (t.trim() ? null : 'Give the folder a name.'),
            onSubmit: (t) => change('move the routine', () => moveRoutine(db, r.id, t)),
          }),
      },
    ];
  };

  const groups = routines ? groupByFolder(routines) : [];

  return (
    <Screen>
      <T variant="heading">Workout</T>
      {aw.full ? (
        <ResumeBanner />
      ) : (
        <>
          {next ? (
            <Card style={{ borderColor: c.accent }}>
              <T variant="small" muted weight="600">
                UP NEXT{next.routine.folder ? ` · ${next.routine.folder.toUpperCase()}` : ''}
              </T>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="title" style={{ flex: 1 }} testID="up-next">
                  {next.routine.name} · {next.exerciseCount} {next.exerciseCount === 1 ? 'exercise' : 'exercises'}
                </T>
                <Button title="Start" onPress={() => void startRoutine(next.routine.id)} loading={starting === next.routine.id} testID="up-next-start" />
              </Row>
            </Card>
          ) : null}
          <Button title="Start empty workout" large variant={next ? 'secondary' : 'primary'} onPress={startEmpty} loading={starting === 'empty'} testID="start-workout" />
        </>
      )}

      <SectionTitle>Routines</SectionTitle>
      <Row>
        <Button title="+ New routine" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/routine/[id]', params: { id: 'new' } })} testID="new-routine" />
        <Button title="Starter programs" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/routine/programs')} testID="starter-programs" />
      </Row>
      <Button title="📖 Exercises: how-tos and your records" variant="ghost" onPress={() => router.push('/exercise/library')} testID="exercise-library" />
      {routines && routines.length === 0 ? (
        <Card>
          <EmptyState title="No routines yet" message="Build your own, or add a starter program and edit it to fit your gym." />
        </Card>
      ) : null}
      {groups.map(({ folder, routines: list }) => {
        const key = folder ?? '';
        const open = !collapsed[key];
        return (
          <View key={key} style={{ gap: space.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Pressable
                onPress={() => setCollapsed((m) => ({ ...m, [key]: open }))}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={`${folder ?? MY_ROUTINES} folder`}
                style={styles.folder}
              >
                <T weight="700">
                  {open ? '▾' : '▸'} {folder ?? MY_ROUTINES}
                </T>
                <T variant="small" muted>
                  {' '}
                  ({list.length})
                </T>
              </Pressable>
              {folder ? (
                <Pressable onPress={() => setFolderMenu(folder)} accessibilityRole="button" accessibilityLabel={`${folder} folder options`} style={styles.iconBtn}>
                  <T variant="title">⋯</T>
                </Pressable>
              ) : null}
            </Row>
            {open
              ? list.map((r) => (
                  <RoutineCard
                    key={r.routine.id}
                    summary={r}
                    onStart={() => void startRoutine(r.routine.id)}
                    starting={starting === r.routine.id}
                    onMenu={() => setMenu(r.routine)}
                  />
                ))
              : null}
          </View>
        );
      })}

      <SectionTitle
        right={
          recent?.more ? (
            <Button title="See all" variant="ghost" onPress={() => router.push('/workout/history')} testID="history-see-all" />
          ) : undefined
        }
      >
        History
      </SectionTitle>
      {recent && recent.items.length === 0 ? (
        <Card>
          <EmptyState title="No workouts yet" message="Finished workouts show up here." />
        </Card>
      ) : null}
      {recent && recent.items.length > 0 ? (
        <Card style={{ paddingVertical: 0 }}>
          {recent.items.map((item) => (
            <WorkoutListRow key={item.workout.id} item={item} unit={settings.unit} />
          ))}
        </Card>
      ) : null}

      <ActionSheet visible={menu != null} title={menu?.name} options={menuOptions()} onClose={() => setMenu(null)} />
      <ActionSheet visible={moving != null} title={`Move “${moving?.name ?? ''}” to`} options={moveOptions()} onClose={() => setMoving(null)} />
      <ActionSheet
        visible={folderMenu != null}
        title={folderMenu ?? undefined}
        options={[
          {
            label: 'Rename folder',
            onPress: () => {
              const from = folderMenu!;
              Dialog.prompt('Rename folder', {
                initial: from,
                validate: (t) => (t.trim() ? null : 'Give the folder a name.'),
                onSubmit: (t) => change('rename the folder', () => renameFolder(db, from, t)),
              });
            },
          },
          {
            label: 'New routine in this folder',
            onPress: () => router.push({ pathname: '/routine/[id]', params: { id: 'new', folder: folderMenu! } }),
          },
          {
            label: 'Delete folder',
            destructive: true,
            onPress: () => {
              const name = folderMenu!;
              const n = groups.find((g) => g.folder === name)?.routines.length ?? 0;
              Dialog.alert(
                `Delete “${name}”?`,
                `This deletes the folder and its ${n} ${n === 1 ? 'routine' : 'routines'}. Workouts you already did from them stay in your history.`,
                [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete folder', style: 'destructive', onPress: () => void change('delete the folder', () => deleteFolder(db, name)) },
                ],
              );
            },
          },
        ]}
        onClose={() => setFolderMenu(null)}
      />
    </Screen>
  );
}

function RoutineCard({
  summary,
  onStart,
  starting,
  onMenu,
}: {
  summary: RoutineSummary;
  onStart: () => void;
  starting: boolean;
  onMenu: () => void;
}) {
  const { routine, exerciseNames, setCount } = summary;
  const preview = exerciseNames.slice(0, 4).join(', ') + (exerciseNames.length > 4 ? `, +${exerciseNames.length - 4} more` : '');
  return (
    <Card style={{ gap: space.xs }}>
      <Pressable onPress={() => router.push({ pathname: '/routine/[id]', params: { id: routine.id } })} accessibilityRole="button" accessibilityLabel={`Edit ${routine.name}`}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="title" numberOfLines={1} style={{ flex: 1 }}>
            {routine.name}
          </T>
          <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={`${routine.name} options`} style={styles.iconBtn} hitSlop={8}>
            <T variant="title">⋯</T>
          </Pressable>
        </Row>
        <T variant="small" muted numberOfLines={2}>
          {preview}
        </T>
        <T variant="caption" muted>
          {exerciseNames.length} {exerciseNames.length === 1 ? 'exercise' : 'exercises'} · {setCount} {setCount === 1 ? 'set' : 'sets'}
        </T>
      </Pressable>
      <Button title="Start" onPress={onStart} loading={starting} testID={`start-routine-${routine.name}`} accessibilityLabel={`Start ${routine.name}`} />
    </Card>
  );
}

const styles = StyleSheet.create({
  folder: { flexDirection: 'row', alignItems: 'center', minHeight: touch.min, flex: 1, borderRadius: radius.sm },
  iconBtn: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
});
