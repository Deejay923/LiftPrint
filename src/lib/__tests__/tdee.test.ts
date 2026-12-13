import { bmr, suggestGoals, tdee, type BodyProfile } from '../tdee';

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

  it('suggests goals whose macros roughly add up to the calories', () => {
    const g = suggestGoals(base);
    expect(g.kcal).toBe(2760);
    expect(g.protein).toBe(145);
    const macroKcal = g.protein * 4 + g.carbs * 4 + g.fat * 9;
    expect(Math.abs(macroKcal - g.kcal)).toBeLessThan(30);
  });

  it('never cuts below BMR', () => {
    const g = suggestGoals({ ...base, activity: 'sedentary', goal: 'lose' });
    expect(g.kcal).toBeGreaterThanOrEqual(bmr(base));
  });

  it('adds a surplus for gaining', () => {
    expect(suggestGoals({ ...base, goal: 'gain' }).kcal).toBe(3060);
  });
});
