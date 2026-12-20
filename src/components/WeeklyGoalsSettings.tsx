import { useSQLiteContext } from 'expo-sqlite';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Row, T } from '@/components/ui';
import { loadProgram } from '@/db/today';
import { exclusionLabel } from '@/lib/watchSessions';
import {
  ROW_ID,
  ROW_LABEL,
  SCORE_ROWS,
  canTurnOff,
  resolveTargets,
  type ScoreRow,
  type WeeklyTargets,
} from '@/lib/weeklyScore';
import { useSettings } from '@/state/SettingsContext';
import { space } from '@/theme';

/** Profile → Weekly goals (plan H4): a 0-7 stepper per row, 0 = Off, workouts can be Auto. */
export function WeeklyGoalsSettings() {
  const db = useSQLiteContext();
  const { settings, update } = useSettings();
  const [program, setProgram] = useState<{ folder: string | null; size: number }>({ folder: null, size: 0 });
  useFocusEffect(
    useCallback(() => {
      void loadProgram(db).then(setProgram, () => {});
    }, [db]),
  );
  const t = settings.weeklyTargets;
  const resolved = resolveTargets(t, program.size);

  const set = (row: ScoreRow, value: number) => update({ weeklyTargets: { ...t, [row]: value } as WeeklyTargets });
  const detail = (row: ScoreRow) => {
    if (resolved[row] === 0) return 'Off';
    if (row === 'workouts' && t.workouts == null) {
      const days = `Auto: ${resolved.workouts} days a week`;
      return program.folder ? `${days} (from ${program.folder})` : days;
    }
    return `${resolved[row]} ${resolved[row] === 1 ? 'day' : 'days'} a week`;
  };

  return (
    <Card testID="weekly-goals">
      <T weight="600">Weekly goals</T>
      <T variant="caption" muted>
        How many days a week count as a goal hit. 0 turns a row off. The week score is how many rows you hit.
      </T>
      {SCORE_ROWS.map((row) => {
        const value = resolved[row];
        const id = ROW_ID[row];
        const minusOff = value <= 0 || (value === 1 && !canTurnOff(resolved, row));
        return (
          <View key={row} style={{ gap: 2 }} testID={`weekly-${id}`}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <T weight="600">{ROW_LABEL[row]}</T>
                <T variant="small" muted testID={`weekly-${id}-value`}>
                  {detail(row)}
                </T>
              </View>
              <Row gap={space.xs}>
                <Button
                  title="−"
                  variant="secondary"
                  disabled={minusOff}
                  onPress={() => set(row, value - 1)}
                  accessibilityLabel={`Fewer ${ROW_LABEL[row]} days`}
                  testID={`weekly-${id}-minus`}
                />
                <Button
                  title="+"
                  variant="secondary"
                  disabled={value >= 7}
                  onPress={() => set(row, value + 1)}
                  accessibilityLabel={`More ${ROW_LABEL[row]} days`}
                  testID={`weekly-${id}-plus`}
                />
              </Row>
            </Row>
            {row === 'workouts' && t.workouts != null ? (
              <Button
                title="Use Auto"
                variant="ghost"
                onPress={() => update({ weeklyTargets: { ...t, workouts: null } })}
                testID="weekly-workouts-auto"
              />
            ) : null}
          </View>
        );
      })}
      {settings.scoreExcludedSessions.length > 0 ? (
        <View style={{ gap: space.xs }} testID="weekly-excluded">
          <T weight="600">Not counted from your watch</T>
          {settings.scoreExcludedSessions.map((key) => (
            <Row key={key} style={{ justifyContent: 'space-between' }}>
              <T style={{ flex: 1 }}>{exclusionLabel(key)}</T>
              <Button
                title="Count again"
                variant="ghost"
                onPress={() => update({ scoreExcludedSessions: settings.scoreExcludedSessions.filter((k) => k !== key) })}
                testID="weekly-excluded-undo"
              />
            </Row>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
