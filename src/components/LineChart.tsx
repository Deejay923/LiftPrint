import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { T } from '@/components/ui';
import { linearScale, linePath, niceAxis, type Point } from '@/lib/chart';
import { space, useTheme } from '@/theme';

/**
 * A small line chart on react-native-svg: round y ticks, first/last date on the x axis, and the
 * latest value marked. The maths lives in src/lib/chart.ts. Reused by the Progress tab later.
 */
export function LineChart({
  points,
  height = 180,
  formatY,
  formatX,
  accessibilityLabel,
}: {
  points: readonly Point[];
  height?: number;
  formatY: (v: number) => string;
  formatX: (x: number) => string;
  accessibilityLabel: string;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);

  if (points.length === 0) {
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
        <T muted variant="small">
          Nothing to chart in this range yet.
        </T>
      </View>
    );
  }

  const ys = points.map((p) => p.y);
  const axis = niceAxis(Math.min(...ys), Math.max(...ys));
  const left = 44;
  const right = 12;
  const top = 10;
  const bottom = 24;
  const xs = points.map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const sx = linearScale(x0, x1, left, Math.max(left, width - right));
  const sy = linearScale(axis.lo, axis.hi, height - bottom, top);
  const screen = points.map((p) => ({ x: sx(p.x), y: sy(p.y) }));
  const last = screen[screen.length - 1];

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height, marginVertical: space.xs }}
      accessible
      accessibilityLabel={accessibilityLabel}
      testID="line-chart"
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          {axis.ticks.map((t) => (
            <Line key={`g${t}`} x1={left} x2={width - right} y1={sy(t)} y2={sy(t)} stroke={c.border} strokeWidth={1} />
          ))}
          {axis.ticks.map((t) => (
            <SvgText key={`t${t}`} x={left - 6} y={sy(t) + 4} fontSize={11} fill={c.textMuted} textAnchor="end">
              {formatY(t)}
            </SvgText>
          ))}
          <SvgText x={left} y={height - 6} fontSize={11} fill={c.textMuted} textAnchor="start">
            {formatX(x0)}
          </SvgText>
          {x1 !== x0 ? (
            <SvgText x={width - right} y={height - 6} fontSize={11} fill={c.textMuted} textAnchor="end">
              {formatX(x1)}
            </SvgText>
          ) : null}
          {screen.length > 1 ? <Path d={linePath(screen)} stroke={c.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" /> : null}
          {screen.map((p, i) => (
            <Circle key={i} cx={p.x} cy={p.y} r={i === screen.length - 1 ? 5 : 3} fill={i === screen.length - 1 ? c.highlight : c.accent} />
          ))}
          <SvgText
            x={Math.min(last.x, width - right)}
            y={Math.max(top + 10, last.y - 10)}
            fontSize={12}
            fontWeight="700"
            fill={c.text}
            textAnchor={last.x > width / 2 ? 'end' : 'start'}
          >
            {formatY(points[points.length - 1].y)}
          </SvgText>
        </Svg>
      ) : null}
    </View>
  );
}
