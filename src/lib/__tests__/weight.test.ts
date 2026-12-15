import { formatWeight, MIN_WEIGH_INS, trendHeadline, trendLine, weekAverageKg, weightTrend } from '../weight';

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
    expect(MIN_WEIGH_INS).toBe(2);
    const cur = [row('2026-12-09', 80), row('2026-12-11', 80), row('2026-12-14', 80)];
    const prev = [row('2026-11-30', 80)];
    expect(weightTrend([...cur, ...prev], TODAY).kind).toBe('not-enough');
    expect(weightTrend([...cur, ...prev, row('2026-12-07', 80)], TODAY).kind).toBe('ok');
  });

  it('puts the window edges on the right days', () => {
    // 12-08 is the first day of the current window, 12-07 the last of the baseline, 11-24 its first day.
    const rows = [row('2026-11-23', 90), row('2026-11-24', 80), row('2026-12-01', 80), row('2026-12-02', 80), row('2026-12-07', 80), row('2026-12-08', 79), row('2026-12-09', 79), row('2026-12-14', 79), row('2026-12-15', 50)];
    const t = weightTrend(rows, TODAY);
    expect(t.kind === 'ok' && t.deltaKg).toBeCloseTo(-1, 5);
  });
});

describe('weekAverageKg', () => {
  it('averages the 7 days ending on the date, with no earlier baseline needed', () => {
    const rows = [row('2026-12-07', 90), row('2026-12-08', 80), row('2026-12-14', 81), row('2026-12-15', 70)];
    expect(weekAverageKg(rows, TODAY)).toBeCloseTo(80.5, 5);
    expect(weightTrend(rows, TODAY).kind).toBe('not-enough');
  });

  it('is null with fewer than MIN_WEIGH_INS weigh-ins in the week', () => {
    expect(weekAverageKg([row(TODAY, 80)], TODAY)).toBeNull();
    expect(weekAverageKg([], TODAY)).toBeNull();
  });
});

describe('formatting', () => {
  it('shows the unit the user reads', () => {
    expect(formatWeight(80, 'kg')).toBe('80.0 kg');
    expect(formatWeight(81.6466, 'lb')).toBe('180.0 lb');
  });

  it('words the trend, with a real minus sign', () => {
    const ok = (d: number) => ({ kind: 'ok' as const, currentAvgKg: 80 + d, previousAvgKg: 80, deltaKg: d });
    expect(trendLine(ok(-0.4), 'kg')).toBe('−0.4 kg vs the 2 weeks before');
    expect(trendLine(ok(0.25), 'kg')).toBe('+0.3 kg vs the 2 weeks before');
    expect(trendLine(ok(0.01), 'kg')).toBe('No change vs before');
    expect(trendLine({ kind: 'not-enough' }, 'kg')).toBe('Not enough weigh-ins yet');
  });
});

describe('trendHeadline', () => {
  const none = { kind: 'not-enough' as const };
  it('says how long ago the last weigh-in was when there are none this week', () => {
    expect(trendHeadline(none, 'kg', '2026-11-27', TODAY)).toBe('No weigh-ins in the last 7 days (last one 17 days ago)');
  });
  it('keeps the generic line when weighing in recently, or never', () => {
    expect(trendHeadline(none, 'kg', '2026-12-13', TODAY)).toBe('Not enough weigh-ins yet');
    expect(trendHeadline(none, 'kg', null, TODAY)).toBe('Not enough weigh-ins yet');
  });
  it('passes a real trend through', () => {
    expect(trendHeadline({ kind: 'ok', currentAvgKg: 80, previousAvgKg: 81, deltaKg: -1 }, 'kg', TODAY, TODAY)).toBe('−1.0 kg vs the 2 weeks before');
  });
});

it('uses a two-week baseline, so a thin previous week does not hide the trend', () => {
  const rows = [row('2026-12-05', 81), row('2026-11-26', 81), row('2026-12-09', 80), row('2026-12-12', 80)];
  const t = weightTrend(rows, TODAY);
  expect(t.kind).toBe('ok');
  // 11-24 is the first day of the baseline (20 days back); 11-23 is out.
  expect(weightTrend([row('2026-11-23', 81), row('2026-12-05', 81), row('2026-12-09', 80), row('2026-12-12', 80)], TODAY).kind).toBe('not-enough');
});
