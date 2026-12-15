import { addDays } from '../dates';
import type { Session } from '../exerciseStats';
import type { PrSet } from '../prs';
import type { TrainingSet } from '../progressStats';
import {
  pickTips,
  stalledExercises,
  weekStreak,
  workoutRun,
  type StallCandidate,
  type TipInputs,
  type TipPrefs,
} from '../tips';

const TODAY = '2026-12-14'; // a Monday
const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m);
const ago = (n: number) => addDays(TODAY, -n);

function set(date: string, primary: string, secondary: string[] = [], extra: Partial<TrainingSet> = {}): TrainingSet {
  return {
    date,
    type: 'working',
    completed: 1,
    weight_kg: 50,
    right_weight_kg: null,
    reps: 8,
    reps_left: null,
    reps_right: null,
    bodyweight_kg: null,
    primary_muscle: primary,
    secondary_muscles: JSON.stringify(secondary),
    log_type: 'weight_reps',
    load_type: 'total',
    ...extra,
  };
}

/** Everything trained recently, so only the group a test removes can fire. */
function allGroups(date: string): TrainingSet[] {
  return ['chest', 'lats', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps'].map((m) => set(date, m));
}

function inputs(over: Partial<TipInputs> = {}): TipInputs {
  return {
    now: at(12),
    today: TODAY,
    weekStart: 1,
    sets: allGroups(ago(1)),
    workoutDates: [],
    streakTarget: 3,
    eatenToday: null,
    goalProtein: 150,
    yesterday: null,
    stall: [],
    ...over,
  };
}

const NONE: TipPrefs = { dismissed: { date: '', ids: [] }, off: [] };
const ids = (i: TipInputs, p: TipPrefs = NONE) => pickTips(i, p).map((t) => t.id);

describe('untrained', () => {
  const twoWorkouts = [ago(3), ago(10)];

  it('fires after 7 days without a hard set, not after 6', () => {
    const sets = [...allGroups(ago(2)).filter((s) => s.primary_muscle !== 'hamstrings'), set(ago(6), 'hamstrings')];
    expect(ids(inputs({ sets, workoutDates: twoWorkouts }))).toEqual([]);
    const seven = [...allGroups(ago(2)).filter((s) => s.primary_muscle !== 'hamstrings'), set(ago(7), 'hamstrings')];
    expect(ids(inputs({ sets: seven, workoutDates: twoWorkouts }))).toEqual(['untrained:hamstrings']);
  });

  it('needs two finished workouts in the last 14 days', () => {
    const sets = allGroups(ago(2)).filter((s) => s.primary_muscle !== 'chest');
    expect(ids(inputs({ sets, workoutDates: [ago(3)] }))).toEqual([]);
    expect(ids(inputs({ sets, workoutDates: [ago(3), ago(14)] }))).toEqual([]);
    expect(ids(inputs({ sets, workoutDates: [ago(3), ago(13)] }))).toEqual(['untrained:chest']);
  });

  it('counts secondary work: rows keep biceps trained', () => {
    const sets = [...allGroups(ago(2)).filter((s) => s.primary_muscle !== 'biceps'), set(ago(1), 'lats', ['biceps'])];
    expect(ids(inputs({ sets, workoutDates: twoWorkouts }))).toEqual([]);
  });

  it('ignores warm-ups, unfinished sets and cardio', () => {
    const sets = [
      ...allGroups(ago(2)).filter((s) => s.primary_muscle !== 'quads'),
      set(ago(1), 'quads', [], { type: 'warmup' }),
      set(ago(1), 'quads', [], { completed: 0 }),
      set(ago(1), 'cardio', ['quads'], { log_type: 'distance_duration' }),
    ];
    expect(ids(inputs({ sets, workoutDates: twoWorkouts }))).toEqual(['untrained:quads']);
  });

  it('shows only the group with the longest gap', () => {
    const rest = allGroups(ago(2)).filter((s) => !['hamstrings', 'glutes'].includes(s.primary_muscle));
    const sets = [...rest, set(ago(9), 'hamstrings'), set(ago(20), 'glutes')];
    expect(ids(inputs({ sets, workoutDates: twoWorkouts }))).toEqual(['untrained:glutes']);
  });

  it('says "over 8 weeks" for a group not trained in the window', () => {
    const sets = allGroups(ago(2)).filter((s) => s.primary_muscle !== 'triceps');
    const tip = pickTips(inputs({ sets, workoutDates: twoWorkouts }), NONE)[0];
    expect(tip.text).toBe("Triceps haven't been trained in over 8 weeks.");
    const nine = [...sets, set(ago(9), 'triceps')];
    expect(pickTips(inputs({ sets: nine, workoutDates: twoWorkouts }), NONE)[0].text).toBe("Triceps haven't been trained in 9 days.");
  });

  it('lets the next group through when the longest is dismissed', () => {
    const rest = allGroups(ago(2)).filter((s) => !['hamstrings', 'glutes'].includes(s.primary_muscle));
    const i = inputs({ sets: [...rest, set(ago(9), 'hamstrings'), set(ago(20), 'glutes')], workoutDates: twoWorkouts });
    expect(ids(i, { dismissed: { date: TODAY, ids: ['untrained:glutes'] }, off: [] })).toEqual(['untrained:hamstrings']);
  });
});

describe('recovery', () => {
  const run = (n: number, from = 0) => Array.from({ length: n }, (_, k) => ago(from + k));

  it('fires at 7 days in a row, not 6', () => {
    expect(ids(inputs({ workoutDates: run(6) }))).toEqual([]);
    expect(ids(inputs({ workoutDates: run(7) }))).toEqual(['recovery']);
  });

  it('counts from yesterday when today has no workout, and a gap breaks the run', () => {
    expect(workoutRun(run(7, 1), TODAY)).toBe(7);
    expect(workoutRun([...run(3), ...run(5, 4)], TODAY)).toBe(3);
    expect(workoutRun([ago(1), ago(2), ago(4)], TODAY)).toBe(2);
  });
});

describe('protein', () => {
  const eaten = (protein: number) => ({ protein });

  it('starts at 18:00', () => {
    expect(ids(inputs({ now: at(17, 59), eatenToday: eaten(50) }))).toEqual([]);
    expect(ids(inputs({ now: at(18, 0), eatenToday: eaten(50) }))).toEqual(['protein']);
  });

  it('fires under 70% of the goal, not at 70%', () => {
    expect(ids(inputs({ now: at(19), eatenToday: eaten(104) }))).toEqual(['protein']); // 69.3%
    expect(ids(inputs({ now: at(19), eatenToday: eaten(105) }))).toEqual([]); // exactly 70%
  });

  it('needs an entry today and says how much is left', () => {
    expect(ids(inputs({ now: at(20), eatenToday: null }))).toEqual([]);
    expect(pickTips(inputs({ now: at(20), eatenToday: eaten(98) }), NONE)[0].text).toContain('52 g protein left');
  });
});

describe('calories', () => {
  const y = (kcal: number, meals = 3) => ({ kcal, meals, goalKcal: 2200 });

  it('fires outside +-20% of yesterday\'s goal', () => {
    expect(ids(inputs({ yesterday: y(2900) }))).toEqual(['calories']);
    expect(ids(inputs({ yesterday: y(1500) }))).toEqual(['calories']);
    expect(ids(inputs({ yesterday: y(2640) }))).toEqual([]); // exactly +20%
    expect(ids(inputs({ yesterday: y(1760) }))).toEqual([]); // exactly -20%
  });

  it('needs 2 meals logged, so a half-logged day stays quiet', () => {
    expect(ids(inputs({ yesterday: y(900, 1) }))).toEqual([]);
    expect(ids(inputs({ yesterday: y(900, 2) }))).toEqual(['calories']);
  });

  it('is neutral and names both numbers', () => {
    const t = pickTips(inputs({ yesterday: y(2900) }), NONE)[0].text;
    expect(t).toContain('2,900');
    expect(t).toContain('2,200');
    expect(t).toContain("One day doesn't matter");
  });
});

describe('stall', () => {
  const lift = { log_type: 'weight_reps', load_type: 'total' } as const;

  function sess(daysAgo: number, kg: number, reps = 5): Session<PrSet> {
    const d = new Date(2026, 11, 14 - daysAgo, 10, 0, 0);
    return {
      workoutId: `w${daysAgo}`,
      startedAt: d.toISOString(),
      sets: [
        {
          id: `s${daysAgo}`,
          workout_id: `w${daysAgo}`,
          started_at: d.toISOString(),
          input_unit: 'kg',
          duration_s: null,
          distance_m: null,
          type: 'working',
          completed: 1,
          weight_kg: kg,
          right_weight_kg: null,
          reps,
          reps_left: null,
          reps_right: null,
          bodyweight_kg: null,
        },
      ],
    };
  }
  const cand = (name: string, sessions: Session<PrSet>[], ex: StallCandidate['ex'] = lift): StallCandidate => ({
    exerciseId: name.toLowerCase(),
    name,
    ex,
    sessions,
  });

  it('flags 4 sessions where none of the last 3 beat the one before', () => {
    const c = cand('Bench', [sess(21, 100), sess(14, 100), sess(7, 98), sess(2, 100)]);
    expect(stalledExercises([c], TODAY).map((x) => x.name)).toEqual(['Bench']);
  });

  it('a tie is no progress, and a PR in the last 3 clears it', () => {
    const tie = cand('Tie', [sess(21, 100), sess(14, 100), sess(7, 100), sess(2, 100)]);
    const pr = cand('Pr', [sess(21, 100), sess(14, 100), sess(7, 102.5), sess(2, 100)]);
    expect(stalledExercises([tie, pr], TODAY).map((x) => x.name)).toEqual(['Tie']);
  });

  it('needs 4 sessions, not 3', () => {
    expect(stalledExercises([cand('Few', [sess(14, 100), sess(7, 100), sess(2, 100)])], TODAY)).toEqual([]);
  });

  it('needs the newest session within 14 days', () => {
    const old = (n: number) => [sess(n + 21, 100), sess(n + 14, 100), sess(n + 7, 100), sess(n, 100)];
    expect(stalledExercises([cand('Old', old(15))], TODAY)).toEqual([]);
    expect(stalledExercises([cand('Fresh', old(14))], TODAY)).toHaveLength(1);
  });

  it('respects lower-is-better for assisted lifts', () => {
    const assisted = { log_type: 'weight_reps', load_type: 'assisted' } as const;
    const withBw = (daysAgo: number, assist: number) => {
      const s = sess(daysAgo, assist, 8);
      s.sets[0].bodyweight_kg = 80;
      return s;
    };
    const improving = cand('Assisted', [withBw(21, 30), withBw(14, 30), withBw(7, 25), withBw(2, 25)], assisted);
    const stuck = cand('Stuck', [withBw(21, 30), withBw(14, 30), withBw(7, 30), withBw(2, 35)], assisted);
    expect(stalledExercises([improving, stuck], TODAY).map((x) => x.name)).toEqual(['Stuck']);
  });

  it('skips cardio and timed exercises', () => {
    const timed = cand('Plank', [sess(21, 0), sess(14, 0), sess(7, 0), sess(2, 0)], { log_type: 'duration', load_type: 'total' });
    expect(stalledExercises([timed], TODAY)).toEqual([]);
  });

  it('shows the lift that last improved longest ago, linking to it', () => {
    const recent = cand('Recent', [sess(28, 90), sess(21, 100), sess(14, 100), sess(7, 100), sess(2, 100)]);
    const long = cand('Long', [sess(28, 100), sess(21, 100), sess(14, 100), sess(7, 100), sess(2, 100)]);
    const tip = pickTips(inputs({ stall: [recent, long] }), NONE)[0];
    expect(tip.id).toBe('stall:long');
    expect(tip.action).toEqual({ label: 'View exercise', exerciseId: 'long' });
    expect(tip.text).toContain("Long hasn't gone up in 3 sessions");
  });
});

describe('streak', () => {
  // Monday 2026-12-14: the finished weeks are 12-07..12-13, 11-30..12-06, 11-23..11-29.
  const wk = (w: number, n: number) => Array.from({ length: n }, (_, k) => ago(7 * (w - 1) + 1 + k));

  it('needs the last 2 finished weeks to each have 3 workouts', () => {
    expect(ids(inputs({ workoutDates: [...wk(1, 3), ...wk(2, 3)] }))).toEqual(['streak']);
    expect(ids(inputs({ workoutDates: [...wk(1, 3), ...wk(2, 2)] }))).toEqual([]);
    expect(ids(inputs({ workoutDates: [...wk(1, 2), ...wk(2, 3)] }))).toEqual([]);
  });

  it('excludes the current week', () => {
    expect(weekStreak([TODAY, TODAY, TODAY, ...wk(1, 3)], TODAY, 1, 3)).toBe(1);
  });

  it('follows weekStart', () => {
    // Dec 6 is a Sunday: the end of one week with a Monday start, the start of the next with a Sunday start.
    const dates = ['2026-12-06', '2026-12-08', '2026-12-09', '2026-12-01', '2026-12-02', '2026-12-03'];
    expect(weekStreak(dates, TODAY, 1, 3)).toBe(0); // Dec 7-13 holds only 2
    expect(weekStreak(dates, TODAY, 0, 3)).toBe(2); // Dec 6-12 holds 3, Nov 29-Dec 5 holds 3
  });

  it('uses the weekly workouts target and says so', () => {
    const dates = [...wk(1, 4), ...wk(2, 4)];
    const tips = pickTips(inputs({ workoutDates: dates, streakTarget: 4 }), NONE);
    expect(tips.map((t) => t.id)).toEqual(['streak']);
    expect(tips[0].text).toContain('with 4+ training days');
    expect(ids(inputs({ workoutDates: dates, streakTarget: 5 }))).toEqual([]);
    expect(ids(inputs({ workoutDates: dates, streakTarget: 0 }))).toEqual([]); // workouts row off
  });

  it('counts two workouts on one day once', () => {
    const doubled = [...wk(1, 3), ...wk(1, 3), ...wk(2, 2), ago(8), ago(8)];
    expect(weekStreak(doubled, TODAY, 1, 3)).toBe(1);
    expect(weekStreak(doubled, TODAY, 1, 4)).toBe(0);
  });

  it('counts how many weeks in a row', () => {
    expect(weekStreak([...wk(1, 3), ...wk(2, 4), ...wk(3, 3)], TODAY, 1, 3)).toBe(3);
  });
});

describe('picking', () => {
  const busy = () =>
    inputs({
      now: at(19),
      eatenToday: { protein: 40 },
      workoutDates: Array.from({ length: 7 }, (_, k) => ago(k)),
      yesterday: { kcal: 3000, meals: 3, goalKcal: 2200 },
    });

  it('shows at most 2, warnings first', () => {
    expect(ids(busy())).toEqual(['recovery', 'protein']);
  });

  it('skips a rule that was switched off', () => {
    expect(ids(busy(), { dismissed: { date: '', ids: [] }, off: ['recovery'] })).toEqual(['protein', 'calories']);
  });

  it('hides a tip dismissed today but not one dismissed yesterday', () => {
    expect(ids(busy(), { dismissed: { date: TODAY, ids: ['recovery'] }, off: [] })).toEqual(['protein', 'calories']);
    expect(ids(busy(), { dismissed: { date: ago(1), ids: ['recovery'] }, off: [] })).toEqual(['recovery', 'protein']);
  });

  it('shows nothing when nothing applies', () => {
    expect(pickTips(inputs(), NONE)).toEqual([]);
  });
});
