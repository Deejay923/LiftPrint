import type { Goals } from '@/db/goals';
import type { NutritionDay } from '@/lib/progressStats';
import {
  DEFAULT_WEEKLY_TARGETS,
  canTurnOff,
  mergeWeeklyTargets,
  resolveTargets,
  resolveWorkoutTarget,
  scoreWeek,
  scoreWeeks,
  weekTargets,
  weightDirection,
  type ResolvedTargets,
  type ScoreInput,
} from '@/lib/weeklyScore';

// 2026-12-07 is a Monday; the week runs to Sunday 2026-12-13.
const MON = '2026-12-07';
const TODAY = '2026-12-20';
const G: Goals = { kcal: 2000, protein: 100, carbs: 200, fat: 60 };
const T: ResolvedTargets = { kcal: 4, protein: 4, logging: 5, workouts: 3, weighIns: 2 };

function day(date: string, kcal: number, protein = 100): NutritionDay {
  return { date, kcal, protein, entries: 1 };
}
function input(p: Partial<ScoreInput> = {}): ScoreInput {
  const days = p.days ?? [];
  const goals: Record<string, Goals> = {};
  for (const d of days) goals[d.date] = G;
  return { days, goals, trainingDates: [], weighInDates: [], firstDataDay: null, ...p, ...(p.goals ? {} : { goals }) };
}
const row = (s: ReturnType<typeof scoreWeek>, r: string) => s.rows.find((x) => x.row === r);

describe('scoreWeek calories', () => {
  it.each([
    [1699, false], // 84.95%
    [1700, true], // 85%
    [2300, true], // 115%
    [2301, false],
  ])('%i kcal -> %s', (kcal, hit) => {
    const s = scoreWeek(input({ days: [day(MON, kcal)] }), MON, TODAY, { ...T, kcal: 1 });
    expect(row(s, 'kcal')!.count).toBe(hit ? 1 : 0);
  });
});

describe('scoreWeek protein', () => {
  it.each([
    [89, false],
    [90, true],
    [150, true],
  ])('%i g -> %s', (protein, hit) => {
    const s = scoreWeek(input({ days: [day(MON, 2000, protein)] }), MON, TODAY, T);
    expect(row(s, 'protein')!.count).toBe(hit ? 1 : 0);
  });
});

describe('scoreWeek logging', () => {
  it('a day under 25% of its goal is not logged and earns nothing', () => {
    const s = scoreWeek(input({ days: [day(MON, 499, 200), day('2026-12-08', 500, 200)] }), MON, TODAY, T);
    expect(row(s, 'logging')!.count).toBe(1);
    expect(row(s, 'kcal')!.count).toBe(0); // 500 kcal is nowhere near 2000
    expect(row(s, 'protein')!.count).toBe(1);
  });

  it('an over-goal day still earns Logging but not Calories', () => {
    const s = scoreWeek(input({ days: [day(MON, 3000)] }), MON, TODAY, T);
    expect(row(s, 'logging')!.count).toBe(1);
    expect(row(s, 'kcal')!.count).toBe(0);
  });

  it("today's food is not judged, but yesterday's is", () => {
    const today = '2026-12-09';
    const s = scoreWeek(input({ days: [day('2026-12-08', 2000), day(today, 2000)] }), MON, today, T);
    expect(row(s, 'logging')!.count).toBe(1);
  });

  it('judges each day by its own goal', () => {
    const goals = { [MON]: G, '2026-12-08': { ...G, kcal: 3000 } };
    const s = scoreWeek(
      { days: [day(MON, 2000), day('2026-12-08', 2000)], goals, trainingDates: [], weighInDates: [], firstDataDay: null },
      MON,
      TODAY,
      T,
    );
    expect(row(s, 'kcal')!.count).toBe(1); // 2000 vs 3000 is a miss on day 2
  });

  it('ignores days outside the week', () => {
    const s = scoreWeek(input({ days: [day('2026-12-06', 2000), day('2026-12-14', 2000)] }), MON, TODAY, T);
    expect(row(s, 'logging')!.count).toBe(0);
  });
});

describe('scoreWeek workouts and weigh-ins', () => {
  it('counts distinct days and counts today at once', () => {
    const today = '2026-12-09';
    const s = scoreWeek(
      input({ trainingDates: [MON, MON, today], weighInDates: [today, '2026-12-10'] }),
      MON,
      today,
      T,
    );
    expect(row(s, 'workouts')!.count).toBe(2);
    expect(row(s, 'weighIns')!.count).toBe(1); // a future date can't count yet
    expect(row(s, 'workouts')!.days).toEqual([MON, today]); // once each, oldest first
    expect(row(s, 'weighIns')!.days).toEqual([today]);
  });

  it('lists the food days that counted, per row', () => {
    const s = scoreWeek(
      input({ days: [day('2026-12-08', 3000), day(MON, 2000, 50)] }),
      MON,
      TODAY,
      T,
    );
    expect(row(s, 'logging')!.days).toEqual([MON, '2026-12-08']);
    expect(row(s, 'kcal')!.days).toEqual([MON]); // 3000 is over by 50%
    expect(row(s, 'protein')!.days).toEqual(['2026-12-08']); // 50 g is short
  });

  it('hits at the target and not before', () => {
    const s = scoreWeek(input({ weighInDates: [MON, '2026-12-08'] }), MON, TODAY, T);
    expect(row(s, 'weighIns')).toMatchObject({ count: 2, target: 2, hit: true });
    expect(s.hitCount).toBe(1);
    expect(s.total).toBe(5);
  });
});

describe('targets', () => {
  it('a target of 0 removes the row and shrinks the total', () => {
    const s = scoreWeek(input(), MON, TODAY, { ...T, weighIns: 0 });
    expect(s.rows.map((r) => r.row)).toEqual(['kcal', 'protein', 'logging', 'workouts']);
    expect(s.total).toBe(4);
  });

  it('first week scales each target to the days left (H5)', () => {
    // Thursday 2026-12-10: Thu, Fri, Sat, Sun = 4 days left.
    const t = weekTargets(T, MON, '2026-12-10');
    expect(t).toEqual({ kcal: 3, protein: 3, logging: 3, workouts: 2, weighIns: 2 });
    expect(weekTargets(T, MON, '2026-12-07')).toEqual(T);
    expect(weekTargets(T, MON, '2026-12-14')).toEqual(T);
    expect(weekTargets({ ...T, weighIns: 0 }, MON, '2026-12-10').weighIns).toBe(0);
  });

  it('merges a partial object key by key', () => {
    expect(mergeWeeklyTargets({ kcal: 6, logging: 99, workouts: 4 })).toEqual({
      ...DEFAULT_WEEKLY_TARGETS,
      kcal: 6,
      workouts: 4,
    });
    expect(mergeWeeklyTargets(undefined)).toEqual(DEFAULT_WEEKLY_TARGETS);
    expect(mergeWeeklyTargets({ workouts: null, weighIns: 0 })).toMatchObject({ workouts: null, weighIns: 0 });
    // Every row off can't be set in the app: back to the defaults.
    expect(mergeWeeklyTargets({ kcal: 0, protein: 0, logging: 0, workouts: 0, weighIns: 0 })).toEqual(DEFAULT_WEEKLY_TARGETS);
  });

  it('Auto workouts: program size, else 3, clamped to 7; a number overrides', () => {
    expect(resolveWorkoutTarget(null, 4)).toBe(4);
    expect(resolveWorkoutTarget(null, 0)).toBe(3);
    expect(resolveWorkoutTarget(null, 12)).toBe(7);
    expect(resolveWorkoutTarget(2, 4)).toBe(2);
    expect(resolveWorkoutTarget(0, 4)).toBe(0);
    expect(resolveTargets(DEFAULT_WEEKLY_TARGETS, 5).workouts).toBe(5);
  });

  it('keeps at least one row on', () => {
    expect(canTurnOff({ ...T, kcal: 0, protein: 0, logging: 0, workouts: 0 }, 'weighIns')).toBe(false);
    expect(canTurnOff(T, 'weighIns')).toBe(true);
  });
});

describe('scoreWeeks', () => {
  it('lists the current week and 8 before, not before the first data week', () => {
    const all = scoreWeeks(input({ firstDataDay: '2026-01-01' }), TODAY, 1, T);
    expect(all.weeks).toHaveLength(9);
    expect(all.weeks[0].weekKey).toBe('2026-12-14');
    expect(all.weeks[8].weekKey).toBe('2026-10-19');
    const young = scoreWeeks(input({ firstDataDay: '2026-12-10' }), TODAY, 1, T);
    expect(young.weeks.map((w) => w.weekKey)).toEqual(['2026-12-14', '2026-12-07']);
  });

  it('follows weekStart', () => {
    expect(scoreWeeks(input(), TODAY, 0, T).weeks[0].weekKey).toBe('2026-12-20'); // a Sunday
    expect(scoreWeeks(input(), TODAY, 1, T).weeks[0].weekKey).toBe('2026-12-14');
  });

  it('best week = most rows hit, the latest on a tie, never the current week', () => {
    const w = (n: number) => ['2026-12-07', '2026-12-08', '2026-12-09'].slice(0, n);
    const dates = [...w(2), '2026-11-30', '2026-12-01', '2026-12-14', '2026-12-15'];
    const r = scoreWeeks(input({ weighInDates: dates, firstDataDay: '2026-11-30' }), TODAY, 1, T);
    // Weeks of 12-07 and 11-30 each hit weigh-ins (1 row); the later one wins; 12-14 is current.
    expect(r.bestWeek).toBe('2026-12-07');
  });

  it('no best week when nothing was hit', () => {
    expect(scoreWeeks(input({ firstDataDay: '2026-11-30' }), TODAY, 1, T).bestWeek).toBeNull();
  });

  it('no best week with only one finished week to compare', () => {
    const r = scoreWeeks(input({ weighInDates: ['2026-12-07', '2026-12-08'], firstDataDay: '2026-12-07' }), TODAY, 1, T);
    expect(r.weeks).toHaveLength(2);
    expect(r.bestWeek).toBeNull();
  });
});

describe('weightDirection', () => {
  const ok = (deltaKg: number) => ({ kind: 'ok' as const, currentAvgKg: 80, previousAvgKg: 80 - deltaKg, deltaKg });
  const none = { kind: 'not-enough' as const };

  it('is hidden without a goal and explains missing data', () => {
    expect(weightDirection(ok(-1), null, -0.5)).toBeNull();
    expect(weightDirection(none, 'lose', -0.5)).toBe('Not enough weigh-ins for a direction yet');
  });

  it.each([
    [-0.75, 'On track'], // 0.5 kg/week = pace
    [-0.375, 'On track'], // exactly 50%
    [-0.3, 'Slower than planned'],
    [-1.125, 'On track'], // exactly 150%
    [-1.2, 'Faster than planned'],
    [0.2, 'Going the other way'],
  ])('lose, %f kg over the windows -> %s', (delta, label) => {
    expect(weightDirection(ok(delta), 'lose', -0.5)).toBe(label);
  });

  it('gain mirrors lose', () => {
    expect(weightDirection(ok(0.75), 'gain', 0.5)).toBe('On track');
    expect(weightDirection(ok(-0.4), 'gain', 0.5)).toBe('Going the other way');
  });

  it('a lean pace (0.11) only gives a direction', () => {
    expect(weightDirection(ok(0.5), 'gain', 0.11)).toBe('Trending up');
    expect(weightDirection(ok(-0.5), 'gain', 0.11)).toBe('Trending down');
    expect(weightDirection(ok(0.1), 'gain', 0.11)).toBe('Trending flat');
  });

  it('maintain and recomp use a band of 0.25 kg/week', () => {
    expect(weightDirection(ok(0.375), 'maintain', null)).toBe('Steady');
    expect(weightDirection(ok(0.4), 'maintain', null)).toBe('Drifting up');
    expect(weightDirection(ok(-0.4), 'recomp', null)).toBe('Drifting down');
  });
});
