import { colorSchemeOverride } from '../theme';

describe('appearance', () => {
  it('follows the phone on System and forces the palette otherwise', () => {
    expect(colorSchemeOverride('system')).toBe('auto');
    expect(colorSchemeOverride('light')).toBe('light');
    expect(colorSchemeOverride('dark')).toBe('dark');
  });
});
