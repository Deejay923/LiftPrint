import { StyleSheet, View } from 'react-native';

import { Card, Row, T } from '@/components/ui';
import type { NutritionMode } from '@/db/settings';
import { formatGrams, formatKcal, remaining, type Nutrients } from '@/lib/nutrition';
import { radius, space, useTheme } from '@/theme';

export function Bar({ value, goal, color }: { value: number; goal: number; color: string }) {
  const { c } = useTheme();
  const pct = goal > 0 ? Math.min(1, value / goal) : 0;
  return (
    <View style={[styles.track, { backgroundColor: c.surfaceAlt }]}>
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color, borderRadius: radius.pill }} />
    </View>
  );
}

function MacroBar({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <View style={{ gap: 2 }} testID={`macro-${label.toLowerCase()}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="small" weight="600">
          {label}
        </T>
        <T variant="small" muted>
          {formatGrams(value)} / {goal} g
        </T>
      </Row>
      <Bar value={value} goal={goal} color={color} />
    </View>
  );
}

/** Calories against the goal, then macro bars. Carbs and fat hide in "Calories + protein only" mode. */
export function FoodTotalsCard({
  totals,
  goals,
  mode,
  footer,
}: {
  totals: Nutrients;
  goals: { kcal: number; protein: number; carbs: number; fat: number };
  mode: NutritionMode;
  footer?: React.ReactNode;
}) {
  const { c } = useTheme();
  const rem = remaining(goals.kcal, totals.kcal);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <T variant="title" testID="food-eaten">
          {formatKcal(totals.kcal)} / {formatKcal(goals.kcal)} kcal
        </T>
        <T weight="600" color={'over' in rem ? c.warning : c.textMuted} testID="food-remaining">
          {'over' in rem ? `${formatKcal(rem.over)} over` : `${formatKcal(rem.left)} left`}
        </T>
      </Row>
      <Bar value={totals.kcal} goal={goals.kcal} color={'over' in rem ? c.warning : c.accent} />
      <View style={{ gap: space.sm, marginTop: space.sm }}>
        <MacroBar label="Protein" value={totals.protein} goal={goals.protein} color={c.protein} />
        {mode === 'full' ? (
          <>
            <MacroBar label="Carbs" value={totals.carbs} goal={goals.carbs} color={c.carbs} />
            <MacroBar label="Fat" value={totals.fat} goal={goals.fat} color={c.fat} />
          </>
        ) : null}
      </View>
      {footer}
    </Card>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
});
