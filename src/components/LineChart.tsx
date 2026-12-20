import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { T } from '@/components/ui';
import { fitsAxis, linearScale, linePath, niceAxis, type Point } from '@/lib/chart';
import { fontFamily, space, useTheme } from '@/theme';

/**
 * A small line chart on react-native-svg: round y ticks, first/last date on the x axis, and the
 * latest value marked. The maths lives in src/lib/chart.ts. Used by the exercise page and Progress.
 */
export function LineChart({
  points,
  line,
  refLine,
  height = 180,
  formatY,
  formatX,
  accessibilityLabel,
}: {
  /** The data. Drawn as a joined line with dots, or as dots only when `line` is given. */
  points: readonly Point[];
  /** A smoothed series (e.g. a 7-day average) drawn as the line while `points` become dots. */
  line?: readonly Point[];
  /** A dashed reference line (e.g. goal weight), drawn only when inside the axis the data needs. */
  refLine?: { y: number; label: string };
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

  const smooth = line && line.length > 0 ? line : undefined;
  const all = smooth ? [...points, ...smooth] : points;
  const ys = all.map((p) => p.y);
  const axis = niceAxis(Math.min(...ys), Math.max(...ys));
  const showRef = refLine != null && fitsAxis(ys, refLine.y);
  const left = 44;
  const right = 12;
  const top = 10;
  const bottom = 24;
  const xs = all.map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const sx = linearScale(x0, x1, left, Math.max(left, width - right));
  const sy = linearScale(axis.lo, axis.hi, height - bottom, top);
  const screen = points.map((p) => ({ x: sx(p.x), y: sy(p.y) }));
  const lineScreen = smooth ? smooth.map((p) => ({ x: sx(p.x), y: sy(p.y) })) : screen;
  const lastPoint = smooth ? smooth[smooth.length - 1] : points[points.length - 1];
  const last = lineScreen[lineScreen.length - 1];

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
            <SvgText fontFamily={fontFamily} key={`t${t}`} x={left - 6} y={sy(t) + 4} fontSize={11} fill={c.textMuted} textAnchor="end">
              {formatY(t)}
            </SvgText>
          ))}
          <SvgText fontFamily={fontFamily} x={left} y={height - 6} fontSize={11} fill={c.textMuted} textAnchor="start">
            {formatX(x0)}
          </SvgText>
          {x1 !== x0 ? (
            <SvgText fontFamily={fontFamily} x={width - right} y={height - 6} fontSize={11} fill={c.textMuted} textAnchor="end">
              {formatX(x1)}
            </SvgText>
          ) : null}
          {showRef && refLine ? (
            <>
              <Line x1={left} x2={width - right} y1={sy(refLine.y)} y2={sy(refLine.y)} stroke={c.textMuted} strokeWidth={1.5} strokeDasharray="6,4" />
              <SvgText fontFamily={fontFamily} x={width - right} y={sy(refLine.y) - 4} fontSize={11} fill={c.textMuted} textAnchor="end">
                {refLine.label}
              </SvgText>
            </>
          ) : null}
          {lineScreen.length > 1 ? <Path d={linePath(lineScreen)} stroke={c.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" /> : null}
          {smooth
            ? screen.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={2.5} fill={c.textMuted} opacity={0.55} />)
            : screen.map((p, i) => (
                <Circle key={i} cx={p.x} cy={p.y} r={i === screen.length - 1 ? 5 : 3} fill={i === screen.length - 1 ? c.highlight : c.accent} />
              ))}
          {smooth ? <Circle cx={last.x} cy={last.y} r={5} fill={c.highlight} /> : null}
          <SvgText fontFamily={fontFamily}
            x={Math.min(last.x, width - right)}
            y={Math.max(top + 10, last.y - 10)}
            fontSize={12}
            fontWeight="700"
            fill={c.text}
            textAnchor={last.x > width / 2 ? 'end' : 'start'}
          >
            {formatY(lastPoint.y)}
          </SvgText>
        </Svg>
      ) : null}
    </View>
  );
}
