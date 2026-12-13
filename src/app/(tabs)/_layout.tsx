import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { useSettings } from '@/state/SettingsContext';
import { useTheme } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function TabIcon({ name, color, size }: { name: IconName; color: ColorValue; size: number }) {
  return <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
}

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Today', icon: 'today-outline' },
  { name: 'workout', title: 'Workout', icon: 'barbell-outline' },
  { name: 'food', title: 'Food', icon: 'restaurant-outline' },
  { name: 'progress', title: 'Progress', icon: 'stats-chart-outline' },
  { name: 'profile', title: 'Profile', icon: 'person-circle-outline' },
];

export default function TabLayout() {
  const { settings } = useSettings();
  const { c } = useTheme();

  if (!settings.onboarded) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.textMuted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, size }) => <TabIcon name={t.icon} color={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
