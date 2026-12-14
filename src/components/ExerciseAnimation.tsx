import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';

import { Segmented } from '@/components/ui';
import { drawFigure, drawScenery, figureBounds, GROUND_Y, propBehind, type Figure, type FigureView, type ViewName } from '@/lib/figure';
import { space, useTheme } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Pause at each end of the rep, in ms. */
const HOLD = 350;

const VIEW_LABEL: Record<ViewName, string> = { side: 'Side', front: 'Front', back: 'Back' };

/**
 * A looping movement diagram: a stick figure (src/lib/figure.ts) blending between the start and
 * end of the rep. Drawn on the UI thread with Reanimated, so it stays smooth while the rest of
 * the screen works. With "Remove animations" on in Android settings it shows the end position.
 * A figure drawn from more than one angle gets a Side / Front (or Back) switch underneath.
 */
export function ExerciseAnimation({ figure, height = 200, label }: { figure: Figure; height?: number; label: string }) {
  // The chosen angle belongs to one figure: a new exercise starts on its first (best) angle.
  const [chosen, setChosen] = useState<{ figure: Figure; index: number } | null>(null);
  const index = chosen?.figure === figure ? Math.min(chosen.index, figure.views.length - 1) : 0;
  const setIndex = (i: number) => setChosen({ figure, index: i });
  const view = figure.views[index];
  return (
    <View style={{ gap: space.xs }}>
      <FigureSvg key={`${index}`} figure={figure} view={view} height={height} label={`${label}, ${VIEW_LABEL[view.view].toLowerCase()} view`} />
      {figure.views.length > 1 ? (
        <Segmented
          options={figure.views.map((v, i) => ({ label: VIEW_LABEL[v.view], value: i }))}
          value={index}
          onChange={setIndex}
        />
      ) : null}
    </View>
  );
}

function FigureSvg({ figure, view, height, label }: { figure: Figure; view: FigureView; height: number; label: string }) {
  const { c } = useTheme();
  const t = useSharedValue(0);
  const [bx, by, bw, bh] = useMemo(() => figureBounds(figure, view), [figure, view]);
  const scenery = useMemo(() => drawScenery(view), [view]);
  const behind = propBehind(figure, view.view);
  const duration = (figure.tempo ?? 1.3) * 1000;

  useEffect(() => {
    t.value = 0;
    const ease = Easing.linear; // the rig eases each rep itself
    t.value = withRepeat(
      withSequence(withDelay(HOLD, withTiming(1, { duration, easing: ease })), withDelay(HOLD, withTiming(0, { duration, easing: ease }))),
      -1,
    );
    return () => cancelAnimation(t);
  }, [duration, t]);

  // One animated path per layer; each works out the pose for the current frame.
  const far = useAnimatedProps(() => ({ d: drawFigure(figure, view, t.value).far || 'M0,0' }));
  const near = useAnimatedProps(() => ({ d: drawFigure(figure, view, t.value).near || 'M0,0' }));
  const head = useAnimatedProps(() => ({ d: drawFigure(figure, view, t.value).head || 'M0,0' }));
  const cable = useAnimatedProps(() => ({ d: drawFigure(figure, view, t.value).cable || 'M0,0' }));
  const propStroke = useAnimatedProps(() => ({ d: drawFigure(figure, view, t.value).propStroke || 'M0,0' }));
  const propFill = useAnimatedProps(() => ({ d: drawFigure(figure, view, t.value).propFill || 'M0,0' }));

  const scene = c.border;
  const farColor = c.textMuted;
  const prop = [
    <AnimatedPath key="pf" animatedProps={propFill} fill={c.highlight} fillOpacity={0.9} />,
    <AnimatedPath key="ps" animatedProps={propStroke} stroke={c.highlight} strokeWidth={3} strokeLinecap="round" fill="none" />,
  ];
  return (
    <View style={{ height, width: '100%' }} accessible accessibilityRole="image" accessibilityLabel={label} testID="exercise-animation">
      <Svg width="100%" height="100%" viewBox={`${bx} ${by} ${bw} ${bh}`} preserveAspectRatio="xMidYMid meet">
        {figure.ground !== false ? <Line x1={bx} x2={bx + bw} y1={GROUND_Y + 1.5} y2={GROUND_Y + 1.5} stroke={scene} strokeWidth={2} /> : null}
        {scenery.stroke ? <Path d={scenery.stroke} stroke={scene} strokeWidth={3.5} strokeLinecap="round" fill="none" /> : null}
        {scenery.fill ? <Path d={scenery.fill} fill={scene} /> : null}
        <AnimatedPath animatedProps={far} stroke={farColor} strokeOpacity={0.55} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <AnimatedPath animatedProps={cable} stroke={c.textMuted} strokeWidth={0.8} fill="none" />
        {behind ? prop : prop[0]}
        <AnimatedPath animatedProps={near} stroke={c.text} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <AnimatedPath animatedProps={head} fill={c.text} />
        {behind ? null : prop[1]}
      </Svg>
    </View>
  );
}
