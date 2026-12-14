import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Row, T } from '@/components/ui';
import type { FinishedToday, TodaySuggestion } from '@/db/today';
import { formatDuration } from '@/lib/dates';
import { useTheme } from '@/theme';

/** Today's workout: what you did, or what to do next (plan D4). Hidden while one is in progress. */
export function TodayWorkoutCard({
  suggestion,
  doneToday,
  starting,
  onStartRoutine,
  onStartEmpty,
}: {
  suggestion: TodaySuggestion;
  doneToday: FinishedToday[];
  starting: string | null;
  onStartRoutine: (id: string) => void;
  onStartEmpty: () => void;
}) {
  const { c } = useTheme();
  if (doneToday.length > 0) {
    return (
      <Card testID="today-workout-done">
        <T variant="small" muted weight="600">
          TODAY&apos;S WORKOUT
        </T>
        {doneToday.map((w) => {
          const secs = w.ended_at ? (new Date(w.ended_at).getTime() - new Date(w.started_at).getTime()) / 1000 : null;
          return (
            <Row key={w.id} style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <T variant="title" numberOfLines={1}>
                  ✓ {w.name}
                </T>
                <T variant="small" muted>
                  {w.setCount} {w.setCount === 1 ? 'set' : 'sets'}
                  {secs != null && secs > 0 ? ` · ${formatDuration(secs)}` : ''}
                </T>
              </View>
              <Button
                title="View"
                variant="secondary"
                onPress={() => router.push({ pathname: '/workout/[id]', params: { id: w.id } })}
                testID={`today-workout-view-${w.id}`}
              />
            </Row>
          );
        })}
      </Card>
    );
  }
  const label =
    suggestion.kind === 'program' ? `UP NEXT · ${suggestion.folder!.toUpperCase()}` : suggestion.kind === 'rotation' ? 'SUGGESTED' : "TODAY'S WORKOUT";
  return (
    <Card style={suggestion.kind === 'none' ? undefined : { borderColor: c.accent }} testID="today-workout">
      <T variant="small" muted weight="600">
        {label}
      </T>
      {suggestion.routines.map((r) => (
        <Row key={r.id} style={{ justifyContent: 'space-between' }}>
          <T variant="title" style={{ flex: 1 }} testID={`today-routine-${r.name}`}>
            {r.name} · {r.exerciseCount} {r.exerciseCount === 1 ? 'exercise' : 'exercises'}
          </T>
          <Button title="Start" onPress={() => onStartRoutine(r.id)} loading={starting === r.id} testID={`today-start-${r.name}`} />
        </Row>
      ))}
      {suggestion.kind === 'none' ? <T muted>No routines yet. Build one on the Workout tab, or just start.</T> : null}
      <Button title="Empty workout" variant="secondary" onPress={onStartEmpty} loading={starting === 'empty'} testID="today-start-empty" />
    </Card>
  );
}
