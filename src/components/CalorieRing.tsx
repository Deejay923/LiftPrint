import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { T } from '@/components/ui';
import { formatKcal, remaining } from '@/lib/nutrition';
import { useTheme } from '@/theme';

export interface RingState {
  /** 0..1, how much of the ring is filled. */
  fraction: number;
  over: boolean;
  /** kcal left, or kcal over when `over`. */
  amount: number;
}

/** Eaten against the goal. No goal (0) shows an empty ring with nothing "left". */
export function ringState(eaten: number, goal: number): RingState {
  if (!(goal > 0)) return { fraction: 0, over: false, amount: 0 };
  const rem = remaining(goal, eaten);
  return {
    fraction: Math.max(0, Math.min(1, eaten / goal)),
    over: 'over' in rem,
    amount: 'over' in rem ? rem.over : rem.left,
  };
}

/** The Today calorie ring: kcal left (or over, in the attention colour) in the middle. */
export function CalorieRing({ eaten, goal, size = 148 }: { eaten: number; goal: number; size?: number }) {
  const { c } = useTheme();
  const s = ringState(eaten, goal);
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const color = s.over ? c.warning : c.accent;
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible
      accessibilityLabel={`${formatKcal(eaten)} of ${formatKcal(goal)} kilocalories eaten, ${formatKcal(s.amount)} ${s.over ? 'over' : 'left'}`}
      testID="calorie-ring"
    >
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surfaceAlt} strokeWidth={stroke} fill="none" />
        {s.fraction > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circ * s.fraction} ${circ}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <T variant="number" fit style={{ maxWidth: size - 40 }} color={s.over ? c.warning : c.text} testID="ring-amount">
        {formatKcal(s.amount)}
      </T>
      <T variant="caption" muted testID="ring-caption">
        {s.over ? 'kcal over' : 'kcal left'}
      </T>
    </View>
  );
}
