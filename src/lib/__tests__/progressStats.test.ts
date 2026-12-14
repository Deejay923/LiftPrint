import type { Goals } from '@/db/goals';

import {
  bucketEnd,
  bucketKey,
  bucketMode,
  buckets,
  dayStatus,
  hardSetsByMuscle,
  muscleTable,
  weeklyNutrition,
  weeklyVolume,
  weightSeries,
  workoutsPerBucket,
  type TrainingSet,
} from '../progressStats';

// 2026-12-14 is a Monday, 2026-12-13 a Sunday.
describe('buckets', () => {
  it('starts weeks on Monday or Sunday', () => {
    expect(bucketKey('2026-12-13', 'week', 1)).toBe('2026-12-07');
    expect(bucketKey('2026-12-14', 'week', 1)).toBe('2026-12-14');
    expect(bucketKey('2026-12-13', 'week', 0)).toBe('2026-12-13');
    expect(bucketKey('2026-12-12', 'week', 0)).toBe('2026-12-06');
  });

  it('keys months by their first day', () => {
    expect(bucketKey('2026-12-31', 'month', 1)).toBe('2026-12-01');
  });

  it('keeps empty buckets so gaps stay gaps', () => {
    expect(buckets('2026-11-30', '2026-12-14', 'week', 1)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14']);
    expect(buckets('2026-10-20', '2027-01-03', 'month', 1)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01']);
  });

  it('steps across the autumn DST change without skipping or repeating a week', () => {
    // US clocks go back on 2026-11-01.
    expect(buckets('2026-10-19', '2026-11-09', 'week', 1)).toEqual(['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09']);
  });

  it('switches to months past 53 weeks', () => {
    expect(bucketMode('2025-12-15', '2026-12-14')).toBe('week');
    expect(bucketMode('2025-12-14', '2026-12-14')).toBe('week');
    expect(bucketMode('2025-12-01', '2026-12-14')).toBe('month');
  });
});

describe('bucketEnd', () => {
  it('ends weeks after 7 days and months on their last day', () => {
    expect(bucketEnd('2026-12-07', 'week')).toBe('2026-12-13');
    expect(bucketEnd('2026-02-01', 'month')).toBe('2026-02-28');
    expect(bucketEnd('2028-02-01', 'month')).toBe('2028-02-29');
    expect(bucketEnd('2026-12-01', 'month')).toBe('2026-12-31');
  });
});

describe('dayStatus', () => {
  const goal: Goals = { kcal: 2000, protein: 150, carbs: 200, fat: 60 };
  it('calls today today, a near-empty day partial, and the rest logged', () => {
    expect(dayStatus({ date: '2026-12-14', kcal: 2500 }, goal, '2026-12-14')).toBe('today');
    expect(dayStatus({ date: '2026-12-13', kcal: 499 }, goal, '2026-12-14')).toBe('partial');
    expect(dayStatus({ date: '2026-12-13', kcal: 500 }, goal, '2026-12-14')).toBe('logged');
    expect(dayStatus({ date: '2026-12-13', kcal: 100 }, undefined, '2026-12-14')).toBe('logged'); // no goal to compare with
  });
});

describe('weeklyNutrition', () => {
  const goalA: Goals = { kcal: 2000, protein: 150, carbs: 200, fat: 60 };
  const goalB: Goals = { kcal: 2400, protein: 170, carbs: 250, fat: 70 };
  const goals: Record<string, Goals> = {
    '2026-12-07': goalA,
    '2026-12-08': goalA,
    '2026-12-09': goalB,
    '2026-12-10': goalB,
  };

  it('averages logged days only, with each day\'s own goal, and leaves empty weeks null', () => {
    const days = [
      { date: '2026-12-07', kcal: 2000, protein: 100, entries: 3 },
      { date: '2026-12-08', kcal: 0, protein: 0, entries: 0 }, // no entries: not logged
      { date: '2026-12-09', kcal: 3000, protein: 200, entries: 1 },
    ];
    const out = weeklyNutrition(days, goals, 'week', 1, '2026-11-30', '2026-12-13');
    expect(out.map((b) => b.key)).toEqual(['2026-11-30', '2026-12-07']);
    expect(out[0]).toMatchObject({ loggedDays: 0, avgKcal: null, avgProtein: null, goalKcal: null });
    expect(out[1].loggedDays).toBe(2);
    expect(out[1].avgKcal).toBe(2500);
    expect(out[1].avgProtein).toBe(150);
    expect(out[1].goalKcal).toBe(2200); // (2000 + 2400) / 2: the goal changed mid-week
    expect(out[1].goalProtein).toBe(160);
    expect(out[1].days.map((d) => d.date)).toEqual(['2026-12-07', '2026-12-09']);
  });

  it('leaves today and partly logged days out of the averages, but keeps them in days', () => {
    const days = [
      { date: '2026-12-07', kcal: 2000, protein: 100, entries: 3 },
      { date: '2026-12-08', kcal: 120, protein: 2, entries: 1 }, // a coffee: under 25% of 2000
      { date: '2026-12-10', kcal: 659, protein: 40, entries: 2 }, // today, not over yet
    ];
    const out = weeklyNutrition(days, goals, 'week', 1, '2026-12-07', '2026-12-10', '2026-12-10');
    expect(out[0]).toMatchObject({ loggedDays: 1, avgKcal: 2000, goalKcal: 2000 });
    expect(out[0].days.map((d) => d.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-10']);
  });

  it('ignores days outside the range', () => {
    const out = weeklyNutrition([{ date: '2026-11-01', kcal: 1, protein: 1, entries: 1 }], goals, 'week', 1, '2026-12-07', '2026-12-13');
    expect(out).toHaveLength(1);
    expect(out[0].loggedDays).toBe(0);
  });
});

function set(over: Partial<TrainingSet> = {}): TrainingSet {
  return {
    type: 'working',
    completed: 1,
    weight_kg: 100,
    right_weight_kg: null,
    reps: 5,
    reps_left: null,
    reps_right: null,
    bodyweight_kg: null,
    date: '2026-12-14',
    primary_muscle: 'chest',
    secondary_muscles: '["triceps","shoulders"]',
    log_type: 'weight_reps',
    load_type: 'total',
    ...over,
  };
}

describe('hardSetsByMuscle', () => {
  it('gives the primary 1 and each secondary 0.5', () => {
    expect(hardSetsByMuscle([set()])).toEqual({ chest: 1, triceps: 0.5, shoulders: 0.5 });
  });

  it('leaves out warm-ups and unfinished sets, but counts drop and rest-pause sets as one each', () => {
    const out = hardSetsByMuscle([
      set({ type: 'warmup' }),
      set({ completed: 0 }),
      set({ type: 'drop' }),
      set({ type: 'rest_pause' }),
    ]);
    expect(out.chest).toBe(2);
  });

  it('leaves out cardio and distance/duration, keeps timed holds', () => {
    expect(hardSetsByMuscle([set({ primary_muscle: 'cardio', secondary_muscles: '[]' })])).toEqual({});
    expect(hardSetsByMuscle([set({ log_type: 'distance_duration', primary_muscle: 'quads', secondary_muscles: '[]' })])).toEqual({});
    expect(hardSetsByMuscle([set({ log_type: 'duration', primary_muscle: 'abs', secondary_muscles: '[]' })])).toEqual({ abs: 1 });
  });

  it('survives bad secondary JSON and a repeated primary in the secondaries', () => {
    expect(hardSetsByMuscle([set({ secondary_muscles: 'not json' })])).toEqual({ chest: 1 });
    expect(hardSetsByMuscle([set({ secondary_muscles: '{"a":1}' })])).toEqual({ chest: 1 });
    expect(hardSetsByMuscle([set({ secondary_muscles: '["chest","triceps","triceps"]' })])).toEqual({ chest: 1, triceps: 0.5 });
  });
});

describe('muscleTable', () => {
  it('divides by the range\'s weeks, empty ones included, and sorts by this week', () => {
    const sets = [
      set({ date: '2026-12-07', primary_muscle: 'lats', secondary_muscles: '[]' }),
      set({ date: '2026-12-07', primary_muscle: 'lats', secondary_muscles: '[]' }),
      set({ date: '2026-12-14', primary_muscle: 'chest', secondary_muscles: '[]' }),
      set({ date: '2026-11-01', primary_muscle: 'quads', secondary_muscles: '[]' }), // outside the range
    ];
    // exactly 4 weeks: 23 Nov .. 20 Dec
    const rows = muscleTable(sets, '2026-12-14', '2026-11-23', '2026-12-20', 1);
    expect(rows).toEqual([
      { muscle: 'chest', thisWeek: 1, avgPerWeek: 0.25 },
      { muscle: 'lats', thisWeek: 0, avgPerWeek: 0.5 },
    ]);
  });
});

it('does not dilute a range that ends mid-week', () => {
  const sets = [set({ date: '2026-12-14', primary_muscle: 'chest', secondary_muscles: '[]' })];
  // 14 days = 2 weeks
  expect(muscleTable(sets, '2026-12-14', '2026-12-01', '2026-12-14', 1)[0].avgPerWeek).toBeCloseTo(1 / 2, 5);
});

describe('weeklyVolume and workoutsPerBucket', () => {
  it('counts per_hand twice, skips warm-ups, and leaves empty weeks null', () => {
    const out = weeklyVolume(
      [
        set({ date: '2026-12-14', load_type: 'per_hand', weight_kg: 20, reps: 10 }), // 400
        set({ date: '2026-12-15', weight_kg: 100, reps: 5 }), // 500
        set({ date: '2026-12-15', type: 'warmup' }),
      ],
      'week',
      1,
      '2026-12-01',
      '2026-12-15',
    );
    expect(out).toEqual([
      { key: '2026-11-30', value: null },
      { key: '2026-12-07', value: null },
      { key: '2026-12-14', value: 900 },
    ]);
  });

  it('counts workouts, zero for empty weeks', () => {
    const out = workoutsPerBucket(['2026-12-07', '2026-12-13', '2026-12-14', '2026-10-01'], 'week', 1, '2026-12-07', '2026-12-14');
    expect(out).toEqual([
      { key: '2026-12-07', value: 2 },
      { key: '2026-12-14', value: 1 },
    ]);
  });
});

describe('weightSeries', () => {
  it('averages the 7 days up to each weigh-in', () => {
    const { dots, avg } = weightSeries([
      { date: '2026-12-01', weight_kg: 80 },
      { date: '2026-12-03', weight_kg: 82 },
      { date: '2026-12-09', weight_kg: 84 }, // 2026-12-03 is 6 days earlier: still in; 12-01 is out
    ]);
    expect(dots.map((p) => p.y)).toEqual([80, 82, 84]);
    expect(avg.map((p) => p.y)).toEqual([80, 81, 83]);
  });

  it('slides the window over unsorted input with gaps', () => {
    const { avg } = weightSeries([
      { date: '2026-12-20', weight_kg: 90 },
      { date: '2026-12-01', weight_kg: 80 },
      { date: '2026-12-02', weight_kg: 82 },
      { date: '2026-12-08', weight_kg: 84 }, // 12-02 in (6 days), 12-01 out
    ]);
    expect(avg.map((p) => p.y)).toEqual([80, 81, 83, 90]);
  });

  it('converts to the display unit', () => {
    const { dots } = weightSeries([{ date: '2026-12-01', weight_kg: 100 }], 'lb');
    expect(dots[0].y).toBeCloseTo(220.46, 1);
  });
});
