import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { rowsLabel, scoreText } from '@/components/ScoreRows';
import { Card, Row, T } from '@/components/ui';
import type { WeeklyScoreData } from '@/db/weeklyScore';
import { ROW_ID, ROW_LABEL } from '@/lib/weeklyScore';
import { radius, space, useTheme } from '@/theme';

/**
 * Today's "This week · 2 of 4 goals" (plan H9), with each goal named underneath: a tick once hit,
 * else its count ("Calories 2/4"), so the score can't be read as a workout count. Past weeks and
 * "How it's counted" are on Progress, which a tap opens.
 */
export function WeeklyScoreCard({ data }: { data: WeeklyScoreData }) {
  const { c } = useTheme();
  const week = data.weeks[0];
  if (!week) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`This week, ${scoreText(week.hitCount, week.total)} goals hit: ${rowsLabel(week.rows)}. Open Progress`}
      onPress={() => router.navigate('/(tabs)/progress')}
      testID="week-score"
    >
      <Card>
        <View style={{ gap: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T weight="600">This week</T>
            <T variant="title" weight="700" num testID="week-score-total">
              {scoreText(week.hitCount, week.total)} goals
            </T>
          </Row>
          <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
            {week.rows.map((r) => (
              <View
                key={r.row}
                testID={`week-dot-${ROW_ID[r.row]}${r.hit ? '-hit' : ''}`}
                style={{
                  paddingHorizontal: space.sm,
                  paddingVertical: 2,
                  borderRadius: radius.pill,
                  backgroundColor: r.hit ? c.accent : c.surfaceAlt,
                }}
              >
                <T variant="small" weight="600" color={r.hit ? c.accentText : c.textMuted}>
                  {r.hit ? `✓ ${ROW_LABEL[r.row]}` : `${ROW_LABEL[r.row]} ${r.count}/${r.target}`}
                </T>
              </View>
            ))}
          </Row>
        </View>
      </Card>
    </Pressable>
  );
}
