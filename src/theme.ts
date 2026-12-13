import { useColorScheme } from 'react-native';

import type { Appearance } from '@/db/settings';

/** The override for RN's Appearance.setColorScheme: 'auto' follows the phone. */
export function colorSchemeOverride(appearance: Appearance): 'light' | 'dark' | 'auto' {
  return appearance === 'system' ? 'auto' : appearance;
}

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  /** Raised control on top of surfaceAlt (selected segment). */
  surfaceRaised: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  success: string;
  warning: string;
  danger: string;
  protein: string;
  carbs: string;
  fat: string;
}

const light: Palette = {
  bg: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF1F4',
  surfaceRaised: '#FFFFFF',
  border: '#E1E5EA',
  text: '#14181F',
  textMuted: '#5F6B7A',
  accent: '#2F6FED',
  accentText: '#FFFFFF',
  accentSoft: '#E4ECFD',
  success: '#1E9E6A',
  warning: '#C98A0B',
  danger: '#D64545',
  protein: '#2F6FED',
  carbs: '#1E9E6A',
  fat: '#C98A0B',
};

// OLED black: pure #000 background so unlit pixels stay off; cards are
// neutral greys (no blue tint) so they read as raised without glowing.
const dark: Palette = {
  bg: '#000000',
  surface: '#121212',
  surfaceAlt: '#1C1C1E',
  surfaceRaised: '#3A3A3C',
  border: '#2A2A2D',
  text: '#F2F2F4',
  textMuted: '#9A9AA2',
  accent: '#6B9BFF',
  accentText: '#000000',
  accentSoft: '#14213D',
  success: '#3CC38B',
  warning: '#E5B23D',
  danger: '#F06B6B',
  protein: '#6B9BFF',
  carbs: '#3CC38B',
  fat: '#E5B23D',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const font = {
  caption: 12,
  small: 14,
  body: 16,
  title: 20,
  heading: 26,
  display: 34,
} as const;

/** Minimum touch target; the gym screens use the larger value. */
export const touch = { min: 44, large: 56 } as const;

export interface Theme {
  dark: boolean;
  c: Palette;
}

/**
 * Follows useColorScheme(), which reflects the Profile → Appearance override (SettingsProvider
 * applies it natively with Appearance.setColorScheme, so the status bar and keyboard match too).
 */
export function useTheme(): Theme {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  return { dark: isDark, c: isDark ? dark : light };
}
