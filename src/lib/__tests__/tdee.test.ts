import {
  bmr,
  closestPace,
  fastPaceNote,
  flagsFromGoal,
  goalDate,
  goalFromFlags,
  kcalFloor,
  paceOptions,
  paceRows,
  proteinWeightKg,
  recompNote,
  suggestGoals,
  tdee,
  GOAL_NOTE,
  type BodyProfile,
  type GoalType,
} from '../tdee';

const base: BodyProfile = {
  sex: 'male',
  age: 30,
  heightCm: 180,
  weightKg: 80,
  activity: 'moderate',
  goal: 'maintain',
};

describe('tdee', () => {
  it('computes Mifflin-St Jeor BMR', () => {
    expect(bmr(base)).toBe(1780); // 800 + 1125 - 150 + 5
    expect(bmr({ ...base, sex: 'female' })).toBe(1614);
  });

  it('applies the activity multiplier', () => {
    expect(tdee(base)).toBeCloseTo(2759, 0);
  });

  it.each<GoalType>(['maintain', 'lose', 'gain', 'recomp'])('macros add up to the calorie goal (%s)', (goal) => {
    const g = suggestGoals({ ...base, goal });
    const macroKcal = g.protein * 4 + g.carbs * 4 + g.fat * 9;
    expect(Math.abs(macroKcal - g.kcal)).toBeLessThanOrEqual(2);
  });

  it('suggests maintenance goals', () => {
    const g = suggestGoals(base);
    expect(g.kcal).toBe(2760);
    expect(g.protein).toBe(130); // 1.6 g/kg: 128 → 130
  });

  it('recomp is a small deficit with the highest protein', () => {
    const recomp = suggestGoals({ ...base, goal: 'recomp' });
    const lose = suggestGoals({ ...base, goal: 'lose' });
    const maintain = suggestGoals(base);
    expect(recomp.kcal).toBe(2510); // 2759 - 250
    expect(recomp.kcal).toBeLessThan(maintain.kcal);
    expect(recomp.kcal).toBeGreaterThan(lose.kcal);
    expect(recomp.protein).toBe(175); // 2.2 g/kg
    expect(recomp.protein).toBeGreaterThan(lose.protein);
    expect(lose.protein).toBe(160); // 2.0 g/kg
  });

  it('never cuts below BMR', () => {
    const g = suggestGoals({ ...base, activity: 'sedentary', goal: 'lose' });
    expect(g.kcal).toBeGreaterThanOrEqual(bmr(base));
  });

  it('gains at a lean 0.25 lb/wk by default', () => {
    expect(suggestGoals({ ...base, goal: 'gain' }).kcal).toBe(2885); // 2759 + 126
  });

  it('loses at about 1 lb/wk by default and follows the chosen pace', () => {
    expect(suggestGoals({ ...base, goal: 'lose' }).kcal).toBe(2260); // 2759 − 499
    expect(suggestGoals({ ...base, goal: 'lose' }, -0.5 * 0.45359237).kcal).toBe(2510);
    // A pace for the other direction is ignored.
    expect(suggestGoals({ ...base, goal: 'lose' }, 0.5).kcal).toBe(2260);
  });
});

describe('pace', () => {
  const lose = { ...base, goal: 'lose' as const };

  it('labels rows in the user’s unit', () => {
    expect(paceOptions('lose', 'lb').map((o) => o.amount)).toEqual([0.5, 1, 1.5, 2]);
    expect(paceOptions('lose', 'kg').map((o) => o.amount)).toEqual([0.25, 0.5, 0.75, 1]);
    expect(paceOptions('gain', 'lb').map((o) => o.key)).toEqual(['lean', 'moderate', 'fast']);
    expect(paceOptions('gain', 'lb')[2].flag).toBe('Mostly adds fat');
    expect(paceOptions('maintain', 'lb')).toEqual([]);
    expect(paceOptions('recomp', 'lb')).toEqual([]);
  });

  it('gives kcal and % of maintenance per row', () => {
    const rows = paceRows(lose, 'lb');
    expect(rows.map((r) => r.kcal)).toEqual([2510, 2260, 2010, 1780]);
    expect(rows.map((r) => r.pct)).toEqual([91, 82, 73, 65]);
    // 2 lb/wk would go below BMR (1,780), so that row is capped there.
    expect(rows.map((r) => r.capped)).toEqual([false, false, false, true]);
  });

  it('flags paces over 1% of body weight a week', () => {
    const rows = paceRows({ ...lose, weightKg: 60 }, 'lb');
    expect(rows.map((r) => r.fast)).toEqual([false, false, true, true]);
    expect(fastPaceNote('new')).toContain('Keep protein high');
  });

  it('floors calories and shows the real, slower pace', () => {
    const small: BodyProfile = { sex: 'female', age: 40, heightCm: 155, weightKg: 52, activity: 'sedentary', goal: 'lose' };
    expect(kcalFloor(small)).toBe(1200);
    const rows = paceRows(small, 'lb');
    const aggressive = rows[3];
    expect(aggressive.capped).toBe(true);
    expect(aggressive.kcal).toBe(Math.round(kcalFloor(small) / 5) * 5);
    expect(Math.abs(aggressive.realKgPerWeek)).toBeLessThan(Math.abs(aggressive.option.kgPerWeek));
    expect(kcalFloor({ ...base })).toBe(1780); // BMR above 1,500
  });

  it('picks the closest row for a stored pace, including one from the other unit', () => {
    expect(closestPace('lose', 'lb', -0.45)!.key).toBe('steady');
    expect(closestPace('lose', 'kg', -0.45)!.key).toBe('steady');
    expect(closestPace('gain', 'lb', null)!.key).toBe('lean');
    expect(closestPace('gain', 'lb', -0.5)!.key).toBe('lean'); // wrong direction → default
    expect(closestPace('maintain', 'lb', null)).toBeNull();
  });

  it('estimates the goal date, or null if the pace heads the other way', () => {
    const from = new Date('2026-01-01T00:00:00Z');
    expect(goalDate(84, 80, -0.5, from)!.toISOString().slice(0, 10)).toBe('2026-02-26');
    expect(goalDate(84, 88, -0.5, from)).toBeNull();
    expect(goalDate(84, 84, -0.5, from)).toBeNull();
  });

  it('tailors the recomp note to experience', () => {
    expect(recompNote('new')).toContain('great fit');
    expect(recompNote('3plus')).toContain('slow');
    expect(recompNote(null)).toBe(GOAL_NOTE.recomp);
  });

  it('maps the two goal toggles to a goal and back', () => {
    expect(goalFromFlags(false, false)).toBe('maintain');
    expect(goalFromFlags(true, false)).toBe('lose');
    expect(goalFromFlags(false, true)).toBe('gain');
    expect(goalFromFlags(true, true)).toBe('recomp');
    for (const goal of ['maintain', 'lose', 'gain', 'recomp'] as const) {
      const f = flagsFromGoal(goal);
      expect(goalFromFlags(f.loseFat, f.buildMuscle)).toBe(goal);
    }
  });
});

describe('proteinWeightKg', () => {
  // 180 cm: BMI 25 = 81 kg, BMI 30 = 97.2 kg, BMI 18.5 = 59.94 kg.
  it('uses your weight when there is no lower goal and BMI is under 30', () => {
    expect(proteinWeightKg({ weightKg: 95, heightCm: 180 })).toBe(95);
    expect(proteinWeightKg({ weightKg: 80, heightCm: 180 }, 90)).toBe(80); // goal above current: gaining
  });
  it('uses a lower goal weight', () => {
    expect(proteinWeightKg({ weightKg: 120, heightCm: 180 }, 95)).toBe(95);
  });
  it('caps at the BMI-25 weight from BMI 30 up when no goal is set', () => {
    expect(proteinWeightKg({ weightKg: 150, heightCm: 180 })).toBeCloseTo(81, 5);
  });
  it('treats a goal under BMI 18.5 as a typo', () => {
    expect(proteinWeightKg({ weightKg: 100, heightCm: 180 }, 40)).toBeCloseTo(59.94, 5);
  });
  it('feeds suggestGoals', () => {
    const heavy: BodyProfile = { ...base, weightKg: 150, goal: 'lose' };
    expect(suggestGoals(heavy).protein).toBe(160); // 2.0 × 81 = 162 → 160, not 300
    expect(suggestGoals(heavy, null, 110).protein).toBe(220);
    expect(suggestGoals(base).protein).toBe(130); // unchanged for a lean user: 1.6 × 80 = 128
  });
});
