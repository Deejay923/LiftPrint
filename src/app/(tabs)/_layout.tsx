import { Redirect, Tabs, useSegments } from 'expo-router';
import type { ColorValue } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { useSettings } from '@/state/SettingsContext';
import { fontFamily, useTheme } from '@/theme';

function TabIcon({ name, color, size, focused }: { name: IconName; color: ColorValue; size: number; focused: boolean }) {
  return <Icon name={name} color={typeof color === 'string' ? color : '#000000'} size={size} filled={focused} />;
}

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Today', icon: 'today' },
  { name: 'workout', title: 'Workout', icon: 'workout' },
  { name: 'food', title: 'Food', icon: 'food' },
  { name: 'health', title: 'Health', icon: 'health' },
  { name: 'progress', title: 'Progress', icon: 'progress' },
];

export default function TabLayout() {
  const { settings } = useSettings();
  const { c } = useTheme();

  // The e2e seed link opens on top of the tabs and sets onboarded itself.
  const seeding = useSegments()[0] === 'e2e';

  if (!settings.onboarded && !seeding) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Build every tab at launch, behind Today: a lazy tab drew empty on its first tap and then filled in.
        lazy: false,
        tabBarActiveTintColor: c.accentInk,
        tabBarInactiveTintColor: c.textMuted,
        tabBarLabelStyle: { fontFamily, fontWeight: '500' },
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, size, focused }) => <TabIcon name={t.icon} color={color} size={size} focused={focused} />,
          }}
        />
      ))}
    </Tabs>
  );
}
