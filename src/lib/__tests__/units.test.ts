import {
  displayWeight,
  exerciseUnit,
  formatNumber,
  fromKg,
  kgForDisplay,
  makeStoredWeight,
  parseDecimal,
  reexpressWeights,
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
    expect(formatNumber(180, 0)).toBe('180');
    expect(formatNumber(10, 0)).toBe('10');
    expect(formatNumber(179.6, 0)).toBe('180');
    expect(formatNumber(0, 0)).toBe('0');
    expect(formatNumber(100.0, 1)).toBe('100');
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

describe('distance', () => {
  it('round-trips km and miles through metres', () => {
    const { metresFrom, metresTo, distanceUnitFor } = jest.requireActual('../units');
    expect(distanceUnitFor('kg')).toBe('km');
    expect(metresFrom(5, 'km')).toBe(5000);
    expect(metresTo(metresFrom(3.1, 'mi'), 'mi')).toBeCloseTo(3.1, 10);
  });
});

describe('per-exercise unit', () => {
  it('uses this workout, then last time, then the app-wide unit', () => {
    expect(exerciseUnit([{ input_unit: null }, { input_unit: 'kg' }], [{ input_unit: 'lb' }], 'lb')).toBe('kg');
    expect(exerciseUnit([{ input_unit: null }], [{ input_unit: 'kg' }], 'lb')).toBe('kg');
    expect(exerciseUnit([], [], 'lb')).toBe('lb');
  });

  it('re-expresses weights without changing the load', () => {
    const set = { ...makeStoredWeight(135, 'lb'), right_weight_kg: null, right_weight_input: null };
    const r = reexpressWeights(set, 'kg');
    expect(r.input_unit).toBe('kg');
    expect(r.weight_input).toBe(61.25);
    expect(r.right_weight_input).toBeNull();
    expect(reexpressWeights({ ...set, ...r }, 'lb').weight_input).toBe(135);
  });

  it('keeps an empty weight empty', () => {
    const r = reexpressWeights({ weight_kg: null, weight_input: null, input_unit: null, right_weight_kg: null, right_weight_input: null }, 'kg');
    expect(r).toEqual({ weight_input: null, right_weight_input: null, input_unit: 'kg' });
  });
});
