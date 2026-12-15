import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { InfoSheet, ScoreRows, scoreText } from '@/components/ScoreRows';
import { Card, Row, T } from '@/components/ui';
import type { WeeklyScoreData } from '@/db/weeklyScore';
import { bucketLabel } from '@/lib/progressStats';
import { type WeekScore } from '@/lib/weeklyScore';
import { radius, space, useTheme } from '@/theme';

/** Progress: the current week and up to 8 before it, five dots each (plan H9). Ignores the range toggle. */
export function WeeklyScoresSection({ data }: { data: WeeklyScoreData }) {
  const { c } = useTheme();
  const [open, setOpen] = useState<WeekScore | null>(null);
  if (data.weeks.length === 0) return null;
  return (
    <Card testID="weekly-scores">
      <T variant="small" muted weight="600">
        WEEKLY SCORES
      </T>
      <T variant="small" muted>
        This week and the 8 before it. The range below doesn&apos;t change this.
      </T>
      {data.weeks.map((w, i) => (
        <Pressable
          key={w.weekKey}
          accessibilityRole="button"
          accessibilityLabel={`Week of ${bucketLabel(w.weekKey, 'week')}, ${scoreText(w.hitCount, w.total)} goals hit${i === 0 ? ', this week' : ''}`}
          onPress={() => setOpen(w)}
          testID={`week-${w.weekKey}`}
          style={{ paddingVertical: space.xs }}
        >
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={space.sm} style={{ flex: 1 }}>
              <T weight="600">{bucketLabel(w.weekKey, 'week')}</T>
              <T muted>· {scoreText(w.hitCount, w.total)}</T>
              {i === 0 ? (
                <T variant="small" muted>
                  this week
                </T>
              ) : null}
              {w.weekKey === data.bestWeek ? (
                <T variant="small" weight="700" color={c.accent} testID="week-best">
                  Best
                </T>
              ) : null}
            </Row>
            <Row gap={4}>
              {w.rows.map((r) => (
                <View
                  key={r.row}
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: radius.pill,
                    backgroundColor: r.hit ? c.accent : c.surfaceAlt,
                    borderWidth: 1,
                    borderColor: r.hit ? c.accent : c.border,
                  }}
                />
              ))}
            </Row>
          </Row>
        </Pressable>
      ))}
      <InfoSheet
        visible={open != null}
        title={open ? `Week of ${bucketLabel(open.weekKey, 'week')} · ${scoreText(open.hitCount, open.total)}` : ''}
        onClose={() => setOpen(null)}
        testID="week-sheet"
      >
        {open ? <ScoreRows rows={open.rows} /> : null}
      </InfoSheet>
    </Card>
  );
}
