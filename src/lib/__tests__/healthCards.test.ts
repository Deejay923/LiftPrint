import { availableMetrics, dayInSentence, readingAgeLabel, sleepLabel } from '../healthCards';

const none = { steps: null, active_kcal: null, resting_hr: null, sleep_min: null, body_fat_pct: null, vo2max: null };

describe('availableMetrics', () => {
  it('needs both access and data, in card order', () => {
    const bounds = { ...none, active_kcal: '2026-01-01', steps: '2026-01-01', vo2max: '2026-01-01' };
    expect(availableMetrics(['Steps', 'ActiveCaloriesBurned', 'SleepSession'], bounds, false)).toEqual(['steps', 'active_kcal']);
  });

  it('shows weight for typed weigh-ins without any access', () => {
    expect(availableMetrics([], none, true)).toEqual(['weight']);
    expect(availableMetrics(['Weight'], none, false)).toEqual([]);
  });
});

it('says how old a reading is', () => {
  expect(readingAgeLabel('2026-11-09', '2026-11-09')).toBe('');
  expect(readingAgeLabel('2026-11-09', '2026-11-10')).toBe('1 day earlier');
  expect(readingAgeLabel('2026-11-09', '2026-11-12')).toBe('3 days earlier');
});

it('labels sleep by the night before the wake day', () => {
  expect(sleepLabel('2026-12-16', '2026-12-16')).toBe('Last night');
  expect(sleepLabel('2026-12-15', '2026-12-16')).toMatch(/^Night before .*15/);
});

it('words a day for use in a sentence', () => {
  expect(dayInSentence('2026-12-15', '2026-12-16')).toBe('yesterday');
  expect(dayInSentence('2026-12-07', '2026-12-16')).toMatch(/7/);
});
