import { addDays, daysBetween, formatClockTime, formatDuration, parseDuration, startOfWeek, toLocalDate } from '../dates';

describe('dates', () => {
  it('uses the local calendar date, not UTC', () => {
    // 11:30pm local on Jan 5 must be Jan 5 even when UTC is already Jan 6.
    const lateNight = new Date(2026, 0, 5, 23, 30);
    expect(toLocalDate(lateNight)).toBe('2026-01-05');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts days between dates across DST', () => {
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(daysBetween('2026-11-01', '2026-10-31')).toBe(-1);
  });

  it('finds the start of the week', () => {
    // 2026-12-12 is a Saturday.
    expect(startOfWeek('2026-12-12', 1)).toBe('2026-12-07'); // Monday
    expect(startOfWeek('2026-12-12', 0)).toBe('2026-12-06'); // Sunday
    expect(startOfWeek('2026-12-07', 1)).toBe('2026-12-07');
  });

  it('formats durations', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(-5)).toBe('0:00');
  });
});

describe('parseDuration', () => {
  it('reads seconds, m:ss and h:mm:ss', () => {
    expect(parseDuration('90')).toBe(90);
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('1:02:05')).toBe(3725);
  });
  it('rejects junk', () => {
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('1:x')).toBeNull();
    expect(parseDuration('1:2:3:4')).toBeNull();
  });
});

describe('formatClockTime', () => {
  it.each([
    [0, 5, '12:05 AM'],
    [9, 0, '9:00 AM'],
    [12, 30, '12:30 PM'],
    [22, 42, '10:42 PM'],
  ])('%s:%s → %s', (h, m, expected) => {
    expect(formatClockTime(new Date(2026, 11, 13, h, m))).toBe(expected);
  });
});
