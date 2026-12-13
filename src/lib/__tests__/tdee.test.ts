import { bmr, flagsFromGoal, goalFromFlags, suggestGoals, tdee, type BodyProfile, type GoalType } from '../tdee';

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
    expect(g.protein).toBe(145); // 1.8 g/kg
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

  it('adds a surplus for gaining', () => {
    expect(suggestGoals({ ...base, goal: 'gain' }).kcal).toBe(3060);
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
