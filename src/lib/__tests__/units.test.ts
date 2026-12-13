import {
  displayWeight,
  formatNumber,
  fromKg,
  kgForDisplay,
  makeStoredWeight,
  parseDecimal,
  toKg,
} from '../units';

describe('units', () => {
  it('keeps a typed lb value exact when displayed in lb', () => {
    const w = makeStoredWeight(225, 'lb');
    expect(w.weight_kg).toBeCloseTo(102.0583, 3);
    expect(displayWeight(w, 'lb')).toBe(225);
  });

  it('converts typed kg to lb rounded to 0.5', () => {
    const w = makeStoredWeight(100, 'kg');
    expect(displayWeight(w, 'lb')).toBe(220.5);
    expect(displayWeight(w, 'kg')).toBe(100);
  });

  it('converts typed lb to kg rounded to 0.25', () => {
    expect(displayWeight(makeStoredWeight(135, 'lb'), 'kg')).toBe(61.25);
  });

  it('handles empty weights', () => {
    const w = makeStoredWeight(null, 'kg');
    expect(w).toEqual({ weight_kg: null, weight_input: null, input_unit: null });
    expect(displayWeight(w, 'kg')).toBeNull();
  });

  it('round-trips kg <-> lb', () => {
    expect(fromKg(toKg(315, 'lb'), 'lb')).toBeCloseTo(315, 10);
    expect(kgForDisplay(toKg(315, 'lb'), 'lb')).toBe(315);
  });

  it('formats numbers without trailing zeros', () => {
    expect(formatNumber(102.5)).toBe('102.5');
    expect(formatNumber(100)).toBe('100');
    expect(formatNumber(61.25)).toBe('61.25');
    expect(formatNumber(null)).toBe('');
  });

  it('parses decimal input with comma or dot', () => {
    expect(parseDecimal('102,5')).toBe(102.5);
    expect(parseDecimal(' 80 ')).toBe(80);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });
});
