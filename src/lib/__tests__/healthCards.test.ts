import type { HealthHubData } from '@/db/healthHub';

import { availableMetrics, dayInSentence, formatMetric, metricOnDay, readingAgeLabel, sleepLabel } from '../healthCards';

const none = { steps: null, active_kcal: null, resting_hr: null, sleep_min: null, body_fat_pct: null, vo2max: null, distance_m: null, lean_mass_kg: null };

describe('availableMetrics', () => {
  it('shows distance and lean mass only with access and data', () => {
    const bounds = { ...none, distance_m: '2026-01-01', lean_mass_kg: '2026-01-01' };
    expect(availableMetrics(['Steps', 'Distance', 'LeanBodyMass'], bounds, false)).toEqual(['distance_m', 'lean_mass_kg']);
    expect(availableMetrics(['Distance'], bounds, false)).toEqual(['distance_m']);
  });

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

describe('metricOnDay', () => {
  const day = { active_kcal: null, resting_hr: null, sleep_min: null, body_fat_pct: null, vo2max: null, distance_m: null, lean_mass_kg: null, body_water_kg: null, bone_mass_kg: null };
  const data: HealthHubData = {
    date: '2026-11-12',
    bounds: none,
    firstWeighIn: null,
    week: [
      { ...day, date: '2026-11-11', steps: 1000 },
      { ...day, date: '2026-11-12', steps: 3000 },
    ],
    weighIns: [],
    latest: { weight: null, body_fat_pct: { date: '2026-11-09', value: 17.5 }, vo2max: null, lean_mass_kg: null },
  };

  it('gives a daily value for that day only, with the week average', () => {
    expect(metricOnDay('steps', data, null, '2026-11-20')).toEqual({ value: 3000, age: '', average: 2000 });
    expect(metricOnDay('sleep_min', data, null, '2026-11-20')).toEqual({ value: null, age: '', average: null });
  });

  it('shows the live count today and leaves today out of its average', () => {
    expect(metricOnDay('steps', data, { steps: 3500, activeKcal: null }, '2026-11-12')).toEqual({ value: 3500, age: '', average: 1000 });
  });

  it("leaves today's synced, still-growing count out of the average when there is no live one", () => {
    expect(metricOnDay('steps', data, null, '2026-11-12')).toEqual({ value: 3000, age: '', average: 1000 });
  });

  it('gives the latest reading with its age', () => {
    expect(metricOnDay('body_fat_pct', data, null)).toEqual({ value: 17.5, age: '3 days earlier', average: null });
    expect(metricOnDay('vo2max', data, null).value).toBeNull();
  });
});

it('formats each metric with its unit', () => {
  expect(formatMetric('sleep_min', 444, 'lb')).toBe('7 h 24 min');
  expect(formatMetric('weight', 80, 'kg')).toBe('80 kg');
  expect(formatMetric('body_fat_pct', 17.46, 'kg')).toBe('17.5%');
});
