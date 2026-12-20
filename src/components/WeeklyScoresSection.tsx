import { useState } from 'react';
import { Pressable } from 'react-native';

import { HowCountedSheet, InfoSheet, ScoreDots, ScoreRows, rowsLabel, scoreText } from '@/components/ScoreRows';
import { Button, Card, Row, T } from '@/components/ui';
import type { WeeklyScoreData } from '@/db/weeklyScore';
import { bucketLabel } from '@/lib/progressStats';
import { type WeekScore } from '@/lib/weeklyScore';
import { space, useTheme } from '@/theme';

/**
 * Progress: the current week and up to 8 before it, a dot per row (plan H9), each week opening its
 * rows, and "How it's counted". Ignores the range toggle. Today's card is the one-line summary.
 */
export function WeeklyScoresSection({ data }: { data: WeeklyScoreData }) {
  const { c } = useTheme();
  const [open, setOpen] = useState<WeekScore | null>(null);
  const [info, setInfo] = useState(false);
  if (data.weeks.length === 0) return null;
  return (
    <Card testID="weekly-scores">
      <T variant="small" muted weight="600">
        WEEKLY SCORES
      </T>
      <T variant="small" muted>
        This week and the 8 before it; tap a week for its goals. Today&apos;s food counts tomorrow. The range
        below doesn&apos;t change this.
      </T>
      {data.weeks.map((w, i) => (
        <Pressable
          key={w.weekKey}
          accessibilityRole="button"
          accessibilityLabel={`Week of ${bucketLabel(w.weekKey, 'week')}, ${scoreText(w.hitCount, w.total)} goals hit${i === 0 ? ', this week' : ''}: ${rowsLabel(w.rows)}`}
          onPress={() => setOpen(w)}
          testID={`week-${w.weekKey}`}
          style={{ paddingVertical: space.xs }}
        >
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={space.sm} style={{ flex: 1 }}>
              <T weight="600">{bucketLabel(w.weekKey, 'week')}</T>
              <T muted>· {scoreText(w.hitCount, w.total)}</T>
              {i === 0 ? (
                <T variant="small" muted testID="week-current">
                  this week
                </T>
              ) : null}
              {w.weekKey === data.bestWeek ? (
                <T variant="small" weight="700" color={c.accent} testID="week-best">
                  Best
                </T>
              ) : null}
            </Row>
            <ScoreDots rows={w.rows} />
          </Row>
        </Pressable>
      ))}
      <Button title="How it's counted" variant="ghost" onPress={() => setInfo(true)} testID="week-info" />
      <HowCountedSheet visible={info} onClose={() => setInfo(false)} />
      <InfoSheet
        visible={open != null}
        title={open ? `Week of ${bucketLabel(open.weekKey, 'week')} · ${scoreText(open.hitCount, open.total)}` : ''}
        onClose={() => setOpen(null)}
        testID="week-sheet"
      >
        {open ? <ScoreRows rows={open.rows} weekKey={open.weekKey} watchDates={data.watchDates} /> : null}
      </InfoSheet>
    </Card>
  );
}
