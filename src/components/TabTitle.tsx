import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { Icon } from '@/components/Icon';
import { Row, T } from '@/components/ui';
import { touch, useTheme } from '@/theme';

/** The big heading at the top of a tab, with the gear that opens Profile. */
export function TabTitle({ title }: { title: string }) {
  const { c } = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <T variant="heading">{title}</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Profile and settings"
        testID="open-profile"
        onPress={() => router.push('/profile')}
        style={{ minWidth: touch.min, minHeight: touch.min, alignItems: 'flex-end', justifyContent: 'center' }}
      >
        <Icon name="settings" size={24} color={c.textMuted} />
      </Pressable>
    </Row>
  );
}
