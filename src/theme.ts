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
  /** Primary actions and selection fills (navy in light, lifted navy blue in dark). */
  accent: string;
  accentText: string;
  /** Accent as text or icons on surfaces (links, guided line, active tab). */
  accentInk: string;
  accentSoft: string;
  /** Attention: rest, the set you're on, warm-up/drop stripes, PRs. Always the icon's orange. */
  highlight: string;
  /** Text or icons drawn on a `highlight` fill. */
  onHighlight: string;
  /** Orange as text on surfaces (darker in light mode so it stays readable). */
  highlightInk: string;
  highlightSoft: string;
  success: string;
  /** Tick drawn on a `success` fill. */
  onSuccess: string;
  successSoft: string;
  warning: string;
  danger: string;
  protein: string;
  carbs: string;
  fat: string;
}

// Brand colours from the icon: navy #0A2152 and orange #FF7A1A (scripts/make_icon.py).
// Light "warm stone": no pure white anywhere and navy ink instead of black, so it's easier on
// the eyes (body text ~14:1 rather than ~18:1).
const light: Palette = {
  bg: '#F4F1EC',
  surface: '#FBF9F6',
  surfaceAlt: '#ECE7DF',
  surfaceRaised: '#FDFCFA',
  border: '#E2DBD0',
  text: '#14213D',
  textMuted: '#5E6678',
  accent: '#0A2152',
  accentText: '#FFFFFF',
  accentInk: '#0A2152',
  accentSoft: '#E4E8F1',
  highlight: '#FF7A1A',
  onHighlight: '#0A2152',
  highlightInk: '#A84B0A',
  highlightSoft: '#FBE5D2',
  success: '#1E8A5C',
  onSuccess: '#FFFFFF',
  successSoft: '#E3F0E8',
  warning: '#A84B0A',
  danger: '#C93C3C',
  protein: '#2F5BD3',
  carbs: '#1E8A5C',
  fat: '#B7791F',
};

// OLED black background (unlit pixels stay off), cards tinted with the icon's navy. Buttons use
// the navy lifted to #3D6FE0, about the lightest blue that still carries white text (~4.6:1);
// blue text uses the lighter accentInk. Orange is kept for attention only.
const dark: Palette = {
  bg: '#000000',
  surface: '#0D1526',
  surfaceAlt: '#17223D',
  surfaceRaised: '#2A3A60',
  border: '#22304F',
  text: '#E9EDF5',
  textMuted: '#95A0B6',
  accent: '#3D6FE0',
  accentText: '#FFFFFF',
  accentInk: '#8AAEFF',
  accentSoft: '#16264A',
  highlight: '#FF8A3D',
  onHighlight: '#0A2152',
  highlightInk: '#FF9A57',
  highlightSoft: '#2A1C14',
  success: '#3CC38B',
  onSuccess: '#06251A',
  successSoft: '#0F2A22',
  warning: '#FFB067',
  danger: '#F06B6B',
  protein: '#7C9BFF',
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
/** The one app font (bundled via the expo-font plugin in app.json). Weights 400/500/600/700. */
export const fontFamily = 'Rubik';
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
