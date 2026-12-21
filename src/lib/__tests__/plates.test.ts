import { describePlates, parsePlateList, platesFor, DEFAULT_PLATES } from '@/lib/plates';
import { warmupRamp } from '@/lib/warmup';

describe('platesFor', () => {
  it('loads greedily per side', () => {
    expect(platesFor(225, 45, DEFAULT_PLATES.lb)).toEqual({ perSide: [45, 45], remainder: 0, belowBar: false });
    expect(platesFor(185, 45, DEFAULT_PLATES.lb).perSide).toEqual([45, 25]);
    expect(platesFor(100, 20, DEFAULT_PLATES.kg).perSide).toEqual([25, 15]);
  });

  it('reports what cannot be loaded and weights under the bar', () => {
    expect(platesFor(47, 45, DEFAULT_PLATES.lb)).toEqual({ perSide: [], remainder: 2, belowBar: false });
    expect(platesFor(30, 45, DEFAULT_PLATES.lb).belowBar).toBe(true);
  });

  it('describes the result', () => {
    expect(describePlates(platesFor(225, 45, DEFAULT_PLATES.lb), 45, 'lb')).toBe('2×45 per side');
    expect(describePlates(platesFor(45, 45, DEFAULT_PLATES.lb), 45, 'lb')).toBe('Just the bar');
    expect(describePlates(platesFor(50, 45, [45, 10]), 45, 'lb')).toBe("Just the bar (5 lb can't be loaded)");
    expect(describePlates(platesFor(20, 45, DEFAULT_PLATES.lb), 45, 'lb')).toBe('Below the 45 lb bar');
  });

  it('parses a plate list', () => {
    expect(parsePlateList('45, 25 10 10')).toEqual([45, 25, 10]);
    expect(parsePlateList('25; 20; 10')).toEqual([25, 20, 10]);
    // Decimal commas: a comma between digits is part of the number.
    expect(parsePlateList('25, 20, 5, 2,5, 1,25')).toEqual([25, 20, 5, 2.5, 1.25]);
    expect(parsePlateList('45,35,25')).toBeNull();
    expect(parsePlateList('45, x')).toBeNull();
    expect(parsePlateList('')).toBeNull();
  });
});

describe('warmupRamp', () => {
  it('ramps a barbell lift from the bar', () => {
    expect(warmupRamp(225, 'lb', 45)).toEqual([
      { weight: 45, reps: 10 },
      { weight: 115, reps: 5 },
      { weight: 160, reps: 3 },
      { weight: 190, reps: 1 },
    ]);
  });

  it('uses fewer steps for light weights and skips steps under the bar', () => {
    expect(warmupRamp(85, 'lb', 45)).toEqual([{ weight: 45, reps: 10 }]);
    expect(warmupRamp(30, 'lb', null)).toEqual([{ weight: 20, reps: 6 }]);
    expect(warmupRamp(100, 'kg', null)).toEqual([
      { weight: 50, reps: 5 },
      { weight: 70, reps: 3 },
      { weight: 85, reps: 1 },
    ]);
    expect(warmupRamp(0, 'kg', 20)).toEqual([]);
  });
});

describe('plate-loaded machines (no bar)', () => {
  it('shows plates per side from zero', () => {
    const r = platesFor(60, 0, [25, 20, 15, 10, 5, 2.5, 1.25]);
    expect(r.perSide).toEqual([25, 5]);
    expect(describePlates(r, 0, 'kg')).toBe('25 + 5 per side');
  });
  it('says "No plates", not "Just the bar", when nothing is loaded', () => {
    expect(describePlates(platesFor(1, 0, [25, 20, 15, 10, 5, 2.5, 1.25]), 0, 'kg')).toBe("No plates (1 kg can't be loaded)");
    expect(describePlates({ perSide: [], remainder: 0, belowBar: false }, 0, 'kg')).toBe('No plates');
  });
});

describe('one-arm plate-loaded (sides 1)', () => {
  it('puts the whole weight on the one horn', () => {
    const r = platesFor(30, 0, [25, 20, 15, 10, 5, 2.5, 1.25], 1);
    expect(r.perSide).toEqual([25, 5]);
    expect(describePlates(r, 0, 'kg', 1)).toBe('25 + 5 on the arm');
  });
  it('reports a remainder at full size', () => {
    expect(platesFor(31, 0, [25, 5], 1).remainder).toBe(1);
  });
});
