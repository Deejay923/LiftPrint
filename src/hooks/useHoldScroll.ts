/**
 * Keeps a ScrollView still when a row is removed. At the bottom of a list, shorter content makes
 * Android pull the scroll offset back, so everything on screen jumps. `hold()` (call it just
 * before removing) keeps the content as tall as what's on screen; the spare room goes away again
 * as the user scrolls up.
 */
import { useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

export function useHoldScroll() {
  const offset = useRef(0);
  const height = useRef(0);
  const [minHeight, setMinHeight] = useState(0);
  const release = () => setMinHeight((m) => Math.min(m, offset.current + height.current));
  return {
    hold: () => setMinHeight(offset.current + height.current),
    /** For the contentContainerStyle. */
    minHeight,
    /** Spread onto the ScrollView. */
    scrollProps: {
      onLayout: (e: LayoutChangeEvent) => {
        height.current = e.nativeEvent.layout.height;
      },
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = e.nativeEvent.contentOffset.y;
      },
      scrollEventThrottle: 16,
      onScrollEndDrag: release,
      onMomentumScrollEnd: release,
    },
  };
}
