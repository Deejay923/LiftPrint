import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Dialog } from '@/components/Dialog';
import { Button, T } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { formatDuration } from '@/lib/dates';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { radius, space, useTheme } from '@/theme';

/** After this long, a workout was probably left open by mistake. */
export const STALE_AFTER_MS = 12 * 60 * 60 * 1000;

export function isStale(startedAt: string, now: number): boolean {
  return now - new Date(startedAt).getTime() > STALE_AFTER_MS;
}

/** "Workout in progress" card for the Today and Workout tabs. */
export function ResumeBanner() {
  const { c } = useTheme();
  const aw = useActiveWorkout();
  const now = useNow(1000, aw.full != null);
  if (!aw.full) return null;
  const { workout } = aw.full;
  const elapsed = (now - new Date(workout.started_at).getTime()) / 1000;
  const stale = isStale(workout.started_at, now);

  const confirmDiscard = () =>
    Dialog.alert('Discard workout?', 'Everything logged in it will be deleted.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => void aw.discard() },
    ]);

  return (
    <Pressable
      onPress={() => router.push('/workout/active')}
      accessibilityRole="button"
      accessibilityLabel="Resume workout"
      testID="resume-banner"
      style={[styles.banner, { backgroundColor: c.highlightSoft, borderColor: c.highlight }]}
    >
      <T variant="small" color={c.highlightInk} weight="700">
        {stale ? 'STILL OPEN FROM EARLIER' : 'WORKOUT IN PROGRESS'}
      </T>
      <T variant="title">{workout.name}</T>
      <T muted>
        {stale
          ? 'This workout was started over 12 hours ago. Finish it to keep what you logged, or discard it.'
          : `${formatDuration(elapsed)} · ${aw.completedCount()} sets done`}
      </T>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
        <Button title={stale ? 'Open to finish' : 'Resume'} onPress={() => router.push('/workout/active')} style={{ flex: 1 }} />
        {stale ? <Button title="Discard" variant="secondary" onPress={confirmDiscard} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.xs },
});
