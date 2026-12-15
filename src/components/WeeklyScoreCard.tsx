import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { ScoreDots, rowsLabel, scoreText } from '@/components/ScoreRows';
import { Card, Row, T } from '@/components/ui';
import type { WeeklyScoreData } from '@/db/weeklyScore';
import { space } from '@/theme';

/**
 * Today's one-line "This week · 2 of 4 ●●○○" (plan H9). The rows, past weeks and "How it's
 * counted" are on Progress, which a tap opens.
 */
export function WeeklyScoreCard({ data }: { data: WeeklyScoreData }) {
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
        <Row style={{ justifyContent: 'space-between' }}>
          <T weight="600">This week</T>
          <Row gap={space.sm}>
            <ScoreDots rows={week.rows} />
            <T weight="600" testID="week-score-total">
              {scoreText(week.hitCount, week.total)}
            </T>
          </Row>
        </Row>
      </Card>
    </Pressable>
  );
}
