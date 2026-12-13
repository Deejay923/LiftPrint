import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Vibration, View } from 'react-native';

import { T } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { formatDuration } from '@/lib/dates';
import { radius, space, touch, useTheme } from '@/theme';

/** Seconds left until `restUntil`, never negative. */
export function restRemaining(restUntil: string | null, now: number): number {
  if (!restUntil) return 0;
  return Math.max(0, Math.ceil((new Date(restUntil).getTime() - now) / 1000));
}

/**
 * Countdown pinned to the bottom of the workout. Counts from the stored end time, so it stays
 * right after the app is backgrounded or killed. Vibrates once when it reaches zero.
 */
export function RestBar({
  restUntil,
  notificationsOff,
  onAdjust,
  onSkip,
}: {
  restUntil: string | null;
  notificationsOff: boolean;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
}) {
  const { c } = useTheme();
  const now = useNow(250, restUntil != null);
  const left = restRemaining(restUntil, now);
  const ended = useRef<string | null>(null);

  useEffect(() => {
    if (restUntil && left === 0 && ended.current !== restUntil) {
      ended.current = restUntil;
      // Only buzz if it ended just now; coming back to the app later shouldn't vibrate.
      if (now - new Date(restUntil).getTime() < 3000) {
        Vibration.vibrate([0, 300, 150, 300]);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      onSkip();
    }
  }, [left, now, restUntil, onSkip]);

  if (!restUntil || left === 0) return null;

  return (
    <View style={[styles.bar, { backgroundColor: c.highlightSoft, borderColor: c.highlight }]} testID="rest-bar">
      <View style={{ flex: 1 }}>
        <T variant="caption" muted>
          Rest
        </T>
        <T variant="title" weight="700" testID="rest-remaining">
          {formatDuration(left)}
        </T>
        {notificationsOff ? (
          <T variant="caption" muted>
            Notifications are off, so this only counts in the app.
          </T>
        ) : null}
      </View>
      {[
        { label: '−15', onPress: () => onAdjust(-15) },
        { label: '+15', onPress: () => onAdjust(15) },
        { label: 'Skip', onPress: onSkip },
      ].map((b) => (
        <Pressable
          key={b.label}
          onPress={b.onPress}
          accessibilityRole="button"
          accessibilityLabel={b.label === 'Skip' ? 'Skip rest' : `${b.label} seconds`}
          style={({ pressed }) => [styles.btn, { backgroundColor: pressed ? c.border : c.surfaceAlt }]}
        >
          <T weight="600">{b.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  btn: { minWidth: 56, minHeight: touch.min, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm },
});
