import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { Dialog } from '@/components/Dialog';
import { ResumeBanner } from '@/components/ResumeBanner';
import { Button, Card, EmptyState, ListItem, Screen, SectionTitle, T } from '@/components/ui';
import { ActiveWorkoutExistsError, recentWorkouts, type WorkoutSummary } from '@/db/workouts';
import { formatDateLabel, formatDuration } from '@/lib/dates';
import { formatWeight } from '@/lib/units';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { useSettings } from '@/state/SettingsContext';

export default function Workout() {
  const db = useSQLiteContext();
  const { settings } = useSettings();
  const aw = useActiveWorkout();
  const [recent, setRecent] = useState<WorkoutSummary[] | null>(null);
  const activeId = aw.full?.workout.id;

  const refresh = useCallback(() => {
    recentWorkouts(db, 15).then(setRecent);
  }, [db]);
  useFocusEffect(refresh);
  // Also refresh when a workout finishes or is discarded while this tab is showing.
  useEffect(() => {
    refresh();
  }, [refresh, activeId]);

  const [starting, setStarting] = useState(false);
  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await aw.start();
      router.push('/workout/active');
    } catch (e) {
      if (e instanceof ActiveWorkoutExistsError) {
        // Started already (another tap or screen got there first): just open it.
        await aw.reload();
        router.push('/workout/active');
      } else {
        Dialog.alert("Couldn't start a workout", e instanceof Error ? e.message : String(e));
      }
    } finally {
      setStarting(false);
    }
  };

  return (
    <Screen>
      <T variant="heading">Workout</T>
      {aw.full ? (
        <ResumeBanner />
      ) : (
        <Button title="Start empty workout" large onPress={start} loading={starting} testID="start-workout" />
      )}

      <SectionTitle>History</SectionTitle>
      {recent && recent.length === 0 ? (
        <Card>
          <EmptyState title="No workouts yet" message="Finished workouts show up here." />
        </Card>
      ) : null}
      {recent && recent.length > 0 ? (
        <Card style={{ paddingVertical: 0 }}>
          {recent.map(({ workout, exerciseNames, setCount, volumeKg }) => {
            const mins =
              workout.ended_at != null
                ? formatDuration((new Date(workout.ended_at).getTime() - new Date(workout.started_at).getTime()) / 1000)
                : '';
            const stats = [
              `${setCount} ${setCount === 1 ? 'set' : 'sets'}`,
              mins,
              volumeKg > 0 ? formatWeight(volumeKg, settings.unit) : '',
            ].filter(Boolean);
            return (
              <ListItem
                key={workout.id}
                title={`${workout.name} · ${formatDateLabel(workout.local_date)}`}
                subtitle={`${stats.join(' · ')}\n${exerciseNames.join(', ')}`}
              />
            );
          })}
        </Card>
      ) : null}
    </Screen>
  );
}
