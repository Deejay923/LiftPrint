import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';

import { T } from '@/components/ui';
import type { HeartBucket } from '@/health/healthConnect';
import { fontFamily, space, useTheme } from '@/theme';

const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/**
 * Heart rate over a stretch of time: the average as a line and the lowest-to-highest as a band
 * behind it, from Health Connect's own buckets. `marks` draws thin vertical lines (exercise
 * boundaries in a workout). Nothing is drawn without data.
 */
export function HeartChart({
  buckets,
  from,
  to,
  marks = [],
  height = 150,
  label,
}: {
  buckets: readonly HeartBucket[];
  from: number;
  to: number;
  marks?: readonly number[];
  height?: number;
  label: string;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  if (buckets.length === 0) return null;
  const left = 36;
  const right = 8;
  const top = 8;
  const bottom = 22;
  const lo = Math.floor(Math.min(...buckets.map((b) => b.min)) / 10) * 10;
  const hi = Math.ceil(Math.max(...buckets.map((b) => b.max)) / 10) * 10;
  const sx = (t: number) => left + ((t - from) / Math.max(1, to - from)) * Math.max(1, width - left - right);
  const sy = (v: number) => height - bottom - ((v - lo) / Math.max(1, hi - lo)) * (height - bottom - top);
  const pts = buckets.map((b) => ({ x: sx(Date.parse(b.time)), min: sy(b.min), avg: sy(b.avg), max: sy(b.max) }));
  const band = `M${pts.map((p) => `${p.x},${p.max}`).join(' L')} L${[...pts].reverse().map((p) => `${p.x},${p.min}`).join(' L')} Z`;
  const line = `M${pts.map((p) => `${p.x},${p.avg}`).join(' L')}`;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height, marginVertical: space.xs }} accessible accessibilityLabel={label} testID="heart-chart">
      {width > 0 ? (
        <Svg width={width} height={height}>
          {[lo, hi].map((v) => (
            <Line key={v} x1={left} x2={width - right} y1={sy(v)} y2={sy(v)} stroke={c.border} strokeWidth={1} />
          ))}
          {[lo, hi].map((v) => (
            <SvgText key={`t${v}`} fontFamily={fontFamily} x={left - 6} y={sy(v) + 4} fontSize={11} fill={c.textMuted} textAnchor="end">
              {v}
            </SvgText>
          ))}
          {marks.map((m) => (
            <Line key={m} x1={sx(m)} x2={sx(m)} y1={top} y2={height - bottom} stroke={c.textMuted} strokeWidth={1} strokeDasharray="3 3" />
          ))}
          <Path d={band} fill={c.accentSoft} />
          <Path d={line} stroke={c.accent} strokeWidth={2} fill="none" />
          <SvgText fontFamily={fontFamily} x={left} y={height - 6} fontSize={11} fill={c.textMuted} textAnchor="start">
            {clock(from)}
          </SvgText>
          <SvgText fontFamily={fontFamily} x={width - right} y={height - 6} fontSize={11} fill={c.textMuted} textAnchor="end">
            {clock(to)}
          </SvgText>
        </Svg>
      ) : (
        <T muted> </T>
      )}
    </View>
  );
}
