import { useSyncExternalStore } from 'react';
import { Platform, useColorScheme, type ViewStyle } from 'react-native';

import type { Appearance, DarkStyle } from '@/db/settings';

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
  /** Outline of a control you tap or type into (inputs): at least 3:1 on bg and surface. */
  borderStrong: string;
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
export const stone: Palette = {
  bg: '#F4F1EC',
  surface: '#FBF9F6',
  surfaceAlt: '#ECE7DF',
  surfaceRaised: '#FDFCFA',
  border: '#E2DBD0',
  borderStrong: '#8A8272',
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
export const black: Palette = {
  bg: '#000000',
  surface: '#0D1526',
  surfaceAlt: '#17223D',
  surfaceRaised: '#2A3A60',
  border: '#22304F',
  borderStrong: '#5A6C94',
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

// Navy dark style: the icon's navy as the background, cards one step lighter (Tonal). Same blue
// buttons and orange highlights as black. The contrast test in src/__tests__/theme.test.ts gates it.
export const navy: Palette = {
  ...black,
  bg: '#0B1224',
  surface: '#16213D',
  surfaceAlt: '#212F52',
  surfaceRaised: '#334670',
  border: '#2B3B63',
  borderStrong: '#6477A3',
  accentSoft: '#1D3158',
  highlightSoft: '#33261F',
  successSoft: '#14332B',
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
  /** The one headline number on a card. */
  number: 40,
} as const;

/** Minimum touch target; the gym screens use the larger value. */
/** The one app font (bundled via the expo-font plugin in app.json). Weights 400/500/600/700. */
export const fontFamily = 'Rubik';
export const touch = { min: 44, large: 56 } as const;

export interface Theme {
  dark: boolean;
  c: Palette;
}

/* The dark style lives in a tiny store: useTheme() is called above SettingsProvider (RootLayout),
   so it can't read settings. The provider writes it; without one the default (black) applies. */
let darkStyle: DarkStyle = 'black';
const listeners = new Set<() => void>();

export function setDarkStyle(next: DarkStyle): void {
  if (next === darkStyle) return;
  darkStyle = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function paletteFor(isDark: boolean, style: DarkStyle): Palette {
  if (!isDark) return stone;
  return style === 'navy' ? navy : black;
}

/**
 * Follows useColorScheme(), which reflects the Profile → Appearance override (SettingsProvider
 * applies it natively with Appearance.setColorScheme, so the status bar and keyboard match too),
 * plus the dark style (Navy / Black).
 */
export function useTheme(): Theme {
  const scheme = useColorScheme();
  const style = useSyncExternalStore(subscribe, () => darkStyle);
  const isDark = scheme === 'dark';
  return { dark: isDark, c: paletteFor(isDark, style) };
}

/**
 * The one card look: Raised in light (no border, soft shadow), Tonal in dark (no border, fill a
 * step lighter than the background).
 */
export function cardSurface(theme: Theme): ViewStyle {
  const base: ViewStyle = { backgroundColor: theme.c.surface, borderWidth: 0 };
  if (theme.dark) return base;
  return Platform.OS === 'android'
    ? { ...base, elevation: 2 }
    : { ...base, shadowColor: '#14213D', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } };
}
