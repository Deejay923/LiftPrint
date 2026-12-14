import { formatSleep, healthSeries, healthSummary, latestPerDay, sleepByWakeDate } from '../health';

/** A local time: month is 1-based. */
const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).toISOString();

describe('latestPerDay', () => {
  it('keeps the latest reading of each local day', () => {
    const m = latestPerDay(
      [
        { t: at(2026, 12, 1, 8), v: 1 },
        { t: at(2026, 12, 1, 21), v: 2 },
        { t: at(2026, 12, 2, 7), v: 3 },
      ],
      (r) => r.t,
    );
    expect(m.get('2026-12-01')?.v).toBe(2);
    expect(m.get('2026-12-02')?.v).toBe(3);
    expect(m.size).toBe(2);
  });
  it('is not fooled by order and skips invalid times', () => {
    const m = latestPerDay(
      [
        { t: at(2026, 12, 1, 21), v: 2 },
        { t: 'garbage', v: 9 },
        { t: at(2026, 12, 1, 8), v: 1 },
      ],
      (r) => r.t,
    );
    expect(m.get('2026-12-01')?.v).toBe(2);
    expect(m.size).toBe(1);
  });
  it('uses the local date, not UTC (11:30 pm local is still that day)', () => {
    const m = latestPerDay([{ t: at(2026, 12, 1, 23, 30), v: 1 }], (r) => r.t);
    expect([...m.keys()]).toEqual(['2026-12-01']);
  });
});

describe('sleepByWakeDate', () => {
  it('counts a night on the day you wake up', () => {
    const r = sleepByWakeDate([{ startTime: at(2026, 12, 1, 23), endTime: at(2026, 12, 2, 7) }]);
    expect(r).toEqual({ '2026-12-02': 480 });
  });
  it('does not double count two apps recording the same night', () => {
    const r = sleepByWakeDate([
      { startTime: at(2026, 12, 1, 23), endTime: at(2026, 12, 2, 7) },
      { startTime: at(2026, 12, 1, 23, 30), endTime: at(2026, 12, 2, 7, 15) },
    ]);
    expect(r['2026-12-02']).toBe(8 * 60 + 15);
  });
  it('adds a nap to the night', () => {
    const r = sleepByWakeDate([
      { startTime: at(2026, 12, 1, 23), endTime: at(2026, 12, 2, 7) },
      { startTime: at(2026, 12, 2, 14), endTime: at(2026, 12, 2, 14, 45) },
    ]);
    expect(r['2026-12-02']).toBe(480 + 45);
  });
  it('subtracts awake and out-of-bed stages', () => {
    const r = sleepByWakeDate([
      {
        startTime: at(2026, 12, 1, 23),
        endTime: at(2026, 12, 2, 7),
        stages: [
          { startTime: at(2026, 12, 1, 23), endTime: at(2026, 12, 2, 3), stage: 4 },
          { startTime: at(2026, 12, 2, 3), endTime: at(2026, 12, 2, 3, 30), stage: 1 },
          { startTime: at(2026, 12, 2, 3, 30), endTime: at(2026, 12, 2, 6), stage: 5 },
          { startTime: at(2026, 12, 2, 6), endTime: at(2026, 12, 2, 6, 20), stage: 3 },
          { startTime: at(2026, 12, 2, 6, 20), endTime: at(2026, 12, 2, 7), stage: 6 },
        ],
      },
    ]);
    expect(r['2026-12-02']).toBe(480 - 30 - 20);
  });
  it('splits sessions ending on different dates', () => {
    const r = sleepByWakeDate([
      { startTime: at(2026, 12, 1, 23), endTime: at(2026, 12, 2, 6) },
      { startTime: at(2026, 12, 2, 23), endTime: at(2026, 12, 3, 6) },
    ]);
    expect(r).toEqual({ '2026-12-02': 420, '2026-12-03': 420 });
  });
  it('ignores empty, backwards and invalid sessions', () => {
    expect(
      sleepByWakeDate([
        { startTime: at(2026, 12, 1, 23), endTime: at(2026, 12, 1, 23) },
        { startTime: at(2026, 12, 2, 7), endTime: at(2026, 12, 1, 23) },
        { startTime: 'x', endTime: 'y' },
      ]),
    ).toEqual({});
  });
  it('measures real elapsed time across a DST change', () => {
    // Elapsed time, not clock difference: two instants 7 hours apart are 420 minutes in any zone.
    const start = new Date('2026-03-08T05:00:00Z');
    const end = new Date(start.getTime() + 7 * 3600000);
    const r = sleepByWakeDate([{ startTime: start.toISOString(), endTime: end.toISOString() }]);
    expect(Object.values(r)).toEqual([420]);
  });
});

describe('healthSeries', () => {
  const days = [
    { date: '2026-12-07', value: 1000 }, // Monday
    { date: '2026-12-08', value: 3000 },
    { date: '2026-12-09', value: null },
    { date: '2026-12-14', value: 5000 }, // next Monday
  ];
  it('averages over days with data, leaving gaps null', () => {
    const r = healthSeries(days, 'week', 1, '2026-12-07', '2026-12-20');
    expect(r).toEqual([
      { key: '2026-12-07', value: 2000 },
      { key: '2026-12-14', value: 5000 },
    ]);
  });
  it('leaves a week without data null, not 0', () => {
    const r = healthSeries(days, 'week', 1, '2026-11-30', '2026-12-13');
    expect(r).toEqual([
      { key: '2026-11-30', value: null },
      { key: '2026-12-07', value: 2000 },
    ]);
  });
  it('leaves out days on or after excludeFrom (today is not over)', () => {
    const r = healthSeries(days, 'week', 1, '2026-12-07', '2026-12-20', '2026-12-14');
    expect(r[1].value).toBeNull();
    expect(r[0].value).toBe(2000);
  });
  it('averages by month', () => {
    const r = healthSeries(days, 'month', 1, '2026-12-01', '2026-12-31');
    expect(r).toEqual([{ key: '2026-12-01', value: 3000 }]);
  });
  it('ignores days outside the range', () => {
    const r = healthSeries(days, 'week', 1, '2026-12-08', '2026-12-13');
    expect(r).toEqual([{ key: '2026-12-07', value: 3000 }]);
  });
});

describe('healthSummary', () => {
  const days = [
    { date: '2026-12-07', value: 1000 },
    { date: '2026-12-08', value: 3000 },
    { date: '2026-12-09', value: null },
    { date: '2026-12-14', value: 500 },
  ];
  it('averages days with data and counts them', () => {
    expect(healthSummary(days, '2026-12-01', '2026-12-31')).toEqual({ average: 1500, count: 3 });
  });
  it('leaves out today when asked, and is null when nothing is left', () => {
    expect(healthSummary(days, '2026-12-01', '2026-12-31', '2026-12-14')).toEqual({ average: 2000, count: 2 });
    expect(healthSummary(days, '2026-12-14', '2026-12-14', '2026-12-14')).toEqual({ average: null, count: 0 });
  });
});

describe('formatSleep', () => {
  it('writes hours and minutes', () => {
    expect(formatSleep(444)).toBe('7 h 24 min');
    expect(formatSleep(480)).toBe('8 h');
    expect(formatSleep(45)).toBe('45 min');
  });
});
