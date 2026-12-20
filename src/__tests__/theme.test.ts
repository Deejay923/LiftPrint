import { act, renderHook } from '@testing-library/react-native';

import { black, colorSchemeOverride, navy, paletteFor, setDarkStyle, stone, useTheme, type Palette } from '../theme';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => 'dark' }));

const PALETTES: [string, Palette][] = [
  ['stone', stone],
  ['black', black],
  ['navy', navy],
];

describe('appearance', () => {
  it('follows the phone on System and forces the palette otherwise', () => {
    expect(colorSchemeOverride('system')).toBe('auto');
    expect(colorSchemeOverride('light')).toBe('light');
    expect(colorSchemeOverride('dark')).toBe('dark');
  });

  it('picks the palette from the mode and dark style', () => {
    expect(paletteFor(false, 'navy')).toBe(stone);
    expect(paletteFor(true, 'black')).toBe(black);
    expect(paletteFor(true, 'navy')).toBe(navy);
  });

  it('useTheme defaults to black and follows the dark style store', async () => {
    const { result } = await renderHook(() => useTheme());
    expect(result.current.c).toBe(black);
    await act(() => setDarkStyle('navy'));
    expect(result.current.c).toBe(navy);
    await act(() => setDarkStyle('black'));
    expect(result.current.c).toBe(black);
  });
});

function lum(hex: string): number {
  const ch = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(PALETTES)('%s contrast', (_name, p) => {
  it.each(['bg', 'surface', 'surfaceAlt'] as const)('text and textMuted read on %s', (bg) => {
    expect(ratio(p.text, p[bg])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(p.textMuted, p[bg])).toBeGreaterThanOrEqual(4.5);
  });
  it('accentText reads on accent', () => {
    expect(ratio(p.accentText, p.accent)).toBeGreaterThanOrEqual(4.5);
  });
  it('cards stand out from the background and inner controls from cards', () => {
    // Borderless cards (cardSurface): the fill alone has to separate them.
    expect(ratio(p.surface, p.bg)).toBeGreaterThanOrEqual(1.04);
    expect(ratio(p.surfaceAlt, p.surface)).toBeGreaterThanOrEqual(1.1);
  });
  it.each(['bg', 'surface'] as const)('input border reads on %s', (bg) => {
    expect(ratio(p.borderStrong, p[bg])).toBeGreaterThanOrEqual(3);
  });
});
