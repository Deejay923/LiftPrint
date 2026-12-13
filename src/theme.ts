import { useColorScheme } from 'react-native';

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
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

const dark: Palette = {
  bg: '#0E1116',
  surface: '#171B22',
  surfaceAlt: '#1F2530',
  border: '#2A313D',
  text: '#EEF1F5',
  textMuted: '#97A3B3',
  accent: '#6B9BFF',
  accentText: '#0E1116',
  accentSoft: '#1E2A44',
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

export function useTheme(): Theme {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  return { dark: isDark, c: isDark ? dark : light };
}
