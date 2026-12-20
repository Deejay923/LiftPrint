import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';

import { T } from '@/components/ui';
import { linearScale, niceAxis } from '@/lib/chart';
import { fontFamily, space, useTheme } from '@/theme';

export interface Bar {
  key: string;
  /** null = nothing logged: no bar at all (a gap), never a zero-height bar. */
  value: number | null;
  /** The label shown under the first and last bar (vertical charts) or beside the bar (horizontal). */
  label: string;
  /** Horizontal only: a second, outlined bar (e.g. the average next to this week). */
  secondary?: number | null;
}

const LEFT = 44;
const RIGHT = 8;
const TOP = 10;
const BOTTOM = 24;

/**
 * Bars on react-native-svg. Vertical: one bar per bucket with round y ticks, the first and last
 * label on the x axis, an optional goal tick across each bar, and tap-to-select (one Pressable
 * over the plot; the bar comes from the touch's x, since 50 thin bars can't each be a target).
 * Horizontal: a row per label with a solid bar and an outlined bar (the sets-per-muscle table).
 */
export function BarChart({
  bars,
  orientation = 'vertical',
  refValues,
  formatY,
  selected,
  onSelect,
  height = 180,
  legend,
  accessibilityLabel,
  testID,
}: {
  bars: readonly Bar[];
  orientation?: 'vertical' | 'horizontal';
  /** Vertical only: a goal tick per bar (null = none). */
  refValues?: readonly (number | null)[];
  formatY: (v: number) => string;
  selected?: number;
  onSelect?: (index: number) => void;
  height?: number;
  /** Horizontal only: names for the solid and outlined bars. */
  legend?: { primary: string; secondary: string };
  accessibilityLabel: string;
  testID?: string;
}) {
  return orientation === 'horizontal' ? (
    <HorizontalBars bars={bars} formatY={formatY} legend={legend} accessibilityLabel={accessibilityLabel} testID={testID} />
  ) : (
    <VerticalBars
      bars={bars}
      refValues={refValues}
      formatY={formatY}
      selected={selected}
      onSelect={onSelect}
      height={height}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    />
  );
}

/** Which bar a touch at `x` (inside the chart's own box) lands on, or null outside the plot. */
export function barIndexAt(x: number, width: number, count: number): number | null {
  const plotW = width - LEFT - RIGHT;
  if (count < 1 || plotW <= 0 || x < LEFT || x > width - RIGHT) return null;
  return Math.min(count - 1, Math.floor(((x - LEFT) / plotW) * count));
}

function VerticalBars({
  bars,
  refValues,
  formatY,
  selected,
  onSelect,
  height,
  accessibilityLabel,
  testID,
}: {
  bars: readonly Bar[];
  refValues?: readonly (number | null)[];
  formatY: (v: number) => string;
  selected?: number;
  onSelect?: (index: number) => void;
  height: number;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const values = bars.map((b) => b.value).filter((v): v is number => v != null);
  const refs = (refValues ?? []).filter((v): v is number => v != null);

  if (values.length === 0) {
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center' }} testID={testID}>
        <T muted variant="small">
          Nothing to chart in this range yet.
        </T>
      </View>
    );
  }

  const axis = niceAxis(0, Math.max(...values, ...refs));
  const sy = linearScale(axis.lo, axis.hi, height - BOTTOM, TOP);
  const plotW = Math.max(1, width - LEFT - RIGHT);
  const slot = plotW / bars.length;
  const barW = Math.max(2, Math.min(28, slot * 0.7));
  const baseline = sy(axis.lo);

  const plot =
    width > 0 ? (
      <Svg width={width} height={height}>
        {axis.ticks.map((t) => (
          <Line key={`g${t}`} x1={LEFT} x2={width - RIGHT} y1={sy(t)} y2={sy(t)} stroke={c.border} strokeWidth={1} />
        ))}
        {axis.ticks.map((t) => (
          <SvgText fontFamily={fontFamily} key={`t${t}`} x={LEFT - 6} y={sy(t) + 4} fontSize={11} fill={c.textMuted} textAnchor="end">
            {formatY(t)}
          </SvgText>
        ))}
        {bars.map((b, i) => {
          if (b.value == null) return null;
          const cx = LEFT + slot * (i + 0.5);
          const top = sy(b.value);
          return (
            <Rect
              key={b.key}
              x={cx - barW / 2}
              y={top}
              width={barW}
              height={Math.max(1, baseline - top)}
              rx={Math.min(3, barW / 2)}
              fill={i === selected ? c.highlight : c.accent}
            />
          );
        })}
        {bars.map((b, i) => {
          const r = refValues?.[i];
          if (r == null) return null;
          const cx = LEFT + slot * (i + 0.5);
          const half = Math.max(barW / 2 + 2, 4);
          return <Line key={`r${b.key}`} x1={cx - half} x2={cx + half} y1={sy(r)} y2={sy(r)} stroke={c.textMuted} strokeWidth={2} />;
        })}
        <SvgText fontFamily={fontFamily} x={LEFT} y={height - 6} fontSize={11} fill={c.textMuted} textAnchor="start">
          {bars[0].label}
        </SvgText>
        {bars.length > 1 ? (
          <SvgText fontFamily={fontFamily} x={width - RIGHT} y={height - 6} fontSize={11} fill={c.textMuted} textAnchor="end">
            {bars[bars.length - 1].label}
          </SvgText>
        ) : null}
      </Svg>
    ) : null;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, marginVertical: space.xs }}
      accessible
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <Pressable
        testID={testID ? `${testID}-plot` : undefined}
        disabled={!onSelect}
        onPress={(e) => {
          const i = barIndexAt(e.nativeEvent.locationX, width, bars.length);
          if (i != null) onSelect?.(i);
        }}
      >
        {plot}
      </Pressable>
    </View>
  );
}

function HorizontalBars({
  bars,
  formatY,
  legend,
  accessibilityLabel,
  testID,
}: {
  bars: readonly Bar[];
  formatY: (v: number) => string;
  legend?: { primary: string; secondary: string };
  accessibilityLabel: string;
  testID?: string;
}) {
  const { c } = useTheme();
  const max = Math.max(1, ...bars.flatMap((b) => [b.value ?? 0, b.secondary ?? 0]));
  const BAR_H = 8;
  return (
    <View style={{ gap: space.sm }} testID={testID} accessibilityLabel={accessibilityLabel}>
      {legend ? (
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 14, height: BAR_H, borderRadius: 2, backgroundColor: c.accent }} />
            <T variant="small" muted>
              {legend.primary}
            </T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 14, height: BAR_H, borderRadius: 2, borderWidth: 1.5, borderColor: c.accent }} />
            <T variant="small" muted>
              {legend.secondary}
            </T>
          </View>
        </View>
      ) : null}
      {bars.map((b) => (
        <View
          key={b.key}
          testID={`sets-${b.key}`}
          accessible
          accessibilityLabel={`${b.label}: ${b.value == null ? 'none' : formatY(b.value)}${b.secondary == null ? '' : `, ${formatY(b.secondary)}`}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}
        >
          <View style={{ width: 92 }}>
            <T variant="small" numberOfLines={1}>
              {b.label}
            </T>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <BarLine value={b.value} max={max} height={BAR_H} fill={c.accent} outline={false} format={formatY} />
            {b.secondary !== undefined ? (
              <BarLine value={b.secondary} max={max} height={BAR_H} fill={c.accent} outline format={formatY} />
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function BarLine({
  value,
  max,
  height,
  fill,
  outline,
  format,
}: {
  value: number | null;
  max: number;
  height: number;
  fill: string;
  outline: boolean;
  format: (v: number) => string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height }}>
      {value != null && value > 0 ? (
        <View
          style={{
            width: `${Math.max(2, (value / max) * 78)}%`,
            height,
            borderRadius: 3,
            backgroundColor: outline ? 'transparent' : fill,
            borderWidth: outline ? 1.5 : 0,
            borderColor: fill,
          }}
        />
      ) : null}
      <T variant="small" muted>
        {value != null && value > 0 ? format(value) : '–'}
      </T>
    </View>
  );
}
