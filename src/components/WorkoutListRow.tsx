import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ListItem, T } from '@/components/ui';
import type { WorkoutListItem } from '@/db/history';
import { formatDateLabel, formatDuration } from '@/lib/dates';
import { formatWeight, type WeightUnit } from '@/lib/units';
import { radius, space, useTheme } from '@/theme';

/** One finished workout in a list (Workout tab, History). Opens the workout. */
export function WorkoutListRow({ item, unit }: { item: WorkoutListItem; unit: WeightUnit }) {
  const { c } = useTheme();
  const { workout, exerciseNames, setCount, volumeKg, prCount } = item;
  const duration =
    workout.ended_at != null ? formatDuration((new Date(workout.ended_at).getTime() - new Date(workout.started_at).getTime()) / 1000) : '';
  const stats = [`${setCount} ${setCount === 1 ? 'set' : 'sets'}`, duration, volumeKg > 0 ? formatWeight(volumeKg, unit) : ''].filter(Boolean);
  const names = exerciseNames.slice(0, 3).join(', ') + (exerciseNames.length > 3 ? `, +${exerciseNames.length - 3} more` : '');
  return (
    <ListItem
      title={`${workout.name} · ${formatDateLabel(workout.local_date)}`}
      subtitle={`${stats.join(' · ')}\n${names}`}
      onPress={() => router.push({ pathname: '/workout/[id]', params: { id: workout.id } })}
      right={
        prCount > 0 ? (
          <View style={[styles.pill, { backgroundColor: c.highlightSoft }]} accessibilityLabel={`${prCount} ${prCount === 1 ? 'record' : 'records'}`}>
            <T variant="caption" weight="700" color={c.text}>
              🏆 {prCount}
            </T>
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 2 },
});
