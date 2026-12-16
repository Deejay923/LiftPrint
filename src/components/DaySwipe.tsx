import * as Haptics from 'expo-haptics';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { addDays } from '@/lib/dates';
import { swipeOutcome } from '@/lib/daySwipe';

/** Sideways travel before the swipe takes over; vertical travel that makes it give way to scrolling. */
const ACTIVATE_X = 24;
const FAIL_Y = 12;
/** Touches starting this close to either edge are left to Android's back gesture. */
const EDGE = 24;
const SLIDE_MS = 90;

/**
 * Swipe sideways to page through days: finger right = previous day, left = next day.
 * A shortcut for the ‹ › arrows of DateSwitcher, which stay the accessible way to do it.
 * Future days are allowed unless `max` is given, as with the arrows.
 */
export function DaySwipe({
  date,
  onChange,
  style,
  children,
  max,
}: {
  date: string;
  onChange: (date: string) => void;
  /** The last day that can be swiped to (none = no limit). */
  max?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const tx = useSharedValue(0);
  /** Set when a swipe changed the day, so the new day slides in from the opposite side. */
  const incoming = useRef<1 | -1 | null>(null);

  const atMax = max !== undefined && date >= max;

  const commit = (dir: 1 | -1) => {
    void Haptics.selectionAsync();
    incoming.current = reduceMotion ? null : dir;
    onChange(addDays(date, dir));
  };

  useLayoutEffect(() => {
    const dir = incoming.current;
    incoming.current = null;
    if (dir == null) return;
    // The next day (+1) arrives from the right, the previous day from the left.
    tx.set(dir * width);
    tx.set(withTiming(0, { duration: SLIDE_MS * 2 }));
  }, [date, tx, width]);

  const pan = usePanGesture({
    testID: 'day-swipe',
    activeOffsetX: [-ACTIVATE_X, ACTIVATE_X],
    failOffsetY: [-FAIL_Y, FAIL_Y],
    hitSlop: { left: -EDGE, right: -EDGE },
    onUpdate: (e) => {
      'worklet';
      if (!reduceMotion) tx.set(e.translationX);
    },
    onDeactivate: (e) => {
      'worklet';
      const outcome = swipeOutcome(e.translationX, e.velocityX, width);
      if (outcome === 'cancel' || (outcome === 'next' && atMax)) {
        tx.set(reduceMotion ? 0 : withSpring(0, { damping: 20, stiffness: 300 }));
        return;
      }
      const dir = outcome === 'next' ? 1 : -1;
      if (reduceMotion) {
        scheduleOnRN(commit, dir);
        return;
      }
      // Slide the old day off in the direction of the finger, then swap.
      tx.set(
        withTiming(-dir * width, { duration: SLIDE_MS }, (done) => {
          if (done) scheduleOnRN(commit, dir);
          else tx.set(0);
        }),
      );
    },
  });

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: tx.get() }] }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[style, slide]}>{children}</Animated.View>
    </GestureDetector>
  );
}
