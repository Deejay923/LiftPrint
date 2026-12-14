import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { radius, space, touch, useTheme } from '@/theme';

/** Approximate height of the tab bar, so the bar floats above it on the tab screens. */
export const TAB_BAR_CLEARANCE = 64;

/** A short message with one action ("Undo"). Shown by UndoProvider; no timing of its own. */
export function Snackbar({
  message,
  actionLabel = 'Undo',
  onAction,
  bottomOffset = TAB_BAR_CLEARANCE,
}: {
  message: string;
  actionLabel?: string;
  onAction: () => void;
  bottomOffset?: number;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + bottomOffset }]}>
      <View
        accessibilityLiveRegion="polite"
        style={[styles.bar, { backgroundColor: c.text, borderColor: c.border }]}
        testID="snackbar"
      >
        <T color={c.bg} style={{ flex: 1 }} numberOfLines={2}>
          {message}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          testID="undo"
          onPress={onAction}
          hitSlop={8}
          style={styles.action}
        >
          <T weight="700" color={c.highlight}>
            {actionLabel}
          </T>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, paddingHorizontal: space.lg },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    minHeight: touch.min,
    elevation: 6,
  },
  action: { minHeight: touch.min, paddingHorizontal: space.md, justifyContent: 'center' },
});
