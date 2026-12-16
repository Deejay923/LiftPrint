import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Row, T } from '@/components/ui';
import { space, useTheme } from '@/theme';

/** Back arrow, a title, and an optional action on the right. For screens that hide the native header. */
export function ScreenHeader({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  const { c } = useTheme();
  return (
    <Row style={[styles.header, { borderBottomColor: c.border }]}>
      <Pressable
        onPress={onBack ?? (() => router.back())}
        accessibilityRole="button"
        accessibilityLabel="Back"
        testID="screen-back"
        style={styles.iconBtn}
      >
        <T variant="title">‹</T>
      </Pressable>
      <T variant="title" style={{ flex: 1 }} numberOfLines={1}>
        {title}
      </T>
      {right}
    </Row>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
