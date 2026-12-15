import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { HowCountedSheet, ScoreRows, scoreText } from '@/components/ScoreRows';
import { Button, Card, Row, T } from '@/components/ui';
import type { WeeklyScoreData } from '@/db/weeklyScore';
import { SCALE_NOTE } from '@/lib/weight';
import { space } from '@/theme';

/** Today's "This week · 3 of 5" card (plan H9). */
export function WeeklyScoreCard({ data }: { data: WeeklyScoreData }) {
  const [info, setInfo] = useState(false);
  const week = data.weeks[0];
  if (!week) return null;
  return (
    <Card testID="week-score">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`This week, ${scoreText(week.hitCount, week.total)} goals hit. Open Progress`}
        onPress={() => router.navigate('/(tabs)/progress')}
        testID="week-score-header"
      >
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="title">This week</T>
          <T variant="title" testID="week-score-total">
            {scoreText(week.hitCount, week.total)}
          </T>
        </Row>
      </Pressable>
      <ScoreRows rows={week.rows} />
      {data.direction ? (
        <>
          <T variant="small" testID="week-direction">
            Weight: {data.direction}
          </T>
          <T variant="small" muted>
            {SCALE_NOTE}
          </T>
        </>
      ) : null}
      <Row gap={space.sm} style={{ justifyContent: 'space-between' }}>
        <T variant="small" muted style={{ flex: 1 }}>
          Today&apos;s food counts tomorrow.
        </T>
        <Button title="How it's counted" variant="ghost" onPress={() => setInfo(true)} testID="week-info" />
      </Row>
      <HowCountedSheet visible={info} onClose={() => setInfo(false)} />
    </Card>
  );
}
