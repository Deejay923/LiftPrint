import { formatWeight, MIN_WEIGH_INS, trendLine, weightTrend } from '../weight';

const row = (date: string, weight_kg: number) => ({ date, weight_kg });
const TODAY = '2026-12-14';

describe('weightTrend', () => {
  it('compares the last 7 days average with the 7 days before', () => {
    const rows = [
      row('2026-12-01', 80), row('2026-12-03', 80.2), row('2026-12-06', 79.8), // previous window: 12-01..12-07
      row('2026-12-09', 79.5), row('2026-12-11', 79.7), row('2026-12-14', 79.3), // current: 12-08..12-14
    ];
    const t = weightTrend(rows, TODAY);
    expect(t.kind).toBe('ok');
    if (t.kind === 'ok') {
      expect(t.previousAvgKg).toBeCloseTo(80, 5);
      expect(t.currentAvgKg).toBeCloseTo(79.5, 5);
      expect(t.deltaKg).toBeCloseTo(-0.5, 5);
    }
  });

  it('needs MIN_WEIGH_INS in each window', () => {
    expect(MIN_WEIGH_INS).toBe(3);
    const cur = [row('2026-12-09', 80), row('2026-12-11', 80), row('2026-12-14', 80)];
    const prev = [row('2026-12-01', 80), row('2026-12-03', 80)];
    expect(weightTrend([...cur, ...prev], TODAY).kind).toBe('not-enough');
    expect(weightTrend([...cur, ...prev, row('2026-12-07', 80)], TODAY).kind).toBe('ok');
  });

  it('puts the window edges on the right days', () => {
    // 12-08 is the first day of the current window, 12-07 the last of the previous, 12-01 the first of that.
    const rows = [row('2026-11-30', 90), row('2026-12-01', 80), row('2026-12-02', 80), row('2026-12-07', 80), row('2026-12-08', 79), row('2026-12-09', 79), row('2026-12-14', 79), row('2026-12-15', 50)];
    const t = weightTrend(rows, TODAY);
    expect(t.kind === 'ok' && t.deltaKg).toBeCloseTo(-1, 5);
  });
});

describe('formatting', () => {
  it('shows the unit the user reads', () => {
    expect(formatWeight(80, 'kg')).toBe('80.0 kg');
    expect(formatWeight(81.6466, 'lb')).toBe('180.0 lb');
  });

  it('words the trend, with a real minus sign', () => {
    const ok = (d: number) => ({ kind: 'ok' as const, currentAvgKg: 80 + d, previousAvgKg: 80, deltaKg: d });
    expect(trendLine(ok(-0.4), 'kg')).toBe('−0.4 kg vs last week');
    expect(trendLine(ok(0.25), 'kg')).toBe('+0.3 kg vs last week');
    expect(trendLine(ok(0.01), 'kg')).toBe('No change vs last week');
    expect(trendLine({ kind: 'not-enough' }, 'kg')).toBe('Not enough weigh-ins yet');
  });
});
