import { addDays, daysBetween, formatClockTime, formatDuration, formatTimerDigits, secondsToTimerDigits, startOfWeek, timerDigitsToSeconds, toLocalDate } from '../dates';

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

describe('timer digits', () => {
  it.each([
    ['1', 1, '0:01'],
    ['13', 13, '0:13'],
    ['130', 90, '1:30'],
    ['190', 150, '1:90'],
    ['9000', 5400, '90:00'],
    ['10205', 3725, '1:02:05'],
  ])('%s is %i s, shown %s', (digits, seconds, shown) => {
    expect(timerDigitsToSeconds(digits)).toBe(seconds);
    expect(formatTimerDigits(digits)).toBe(shown);
  });

  it('writes seconds back as digits', () => {
    expect(secondsToTimerDigits(0)).toBe('0');
    expect(secondsToTimerDigits(45)).toBe('45');
    expect(secondsToTimerDigits(90)).toBe('130');
    expect(secondsToTimerDigits(150)).toBe('230');
    expect(secondsToTimerDigits(3725)).toBe('10205');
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
