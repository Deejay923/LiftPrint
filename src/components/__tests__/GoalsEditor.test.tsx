import { fireEvent, render, screen } from '@testing-library/react-native';

import { DEFAULT_SETTINGS, type Settings } from '@/db/settings';
import { suggestGoals } from '@/lib/tdee';
import { toKg } from '@/lib/units';

import { GoalsEditor } from '../GoalsEditor';

async function setup(overrides: Partial<Settings> = {}) {
  const onSubmit = jest.fn();
  const settings = { ...DEFAULT_SETTINGS, ...overrides };
  await render(<GoalsEditor settings={settings} submitLabel="Save" onSubmit={onSubmit} />);
  return { onSubmit, settings };
}

const field = (label: string) => screen.getByLabelText(label);
const button = (name: string) => screen.getByRole('button', { name });

describe('GoalsEditor', () => {
  it('shows the current goals', async () => {
    await setup({ kcalGoal: 2400, proteinGoal: 170 });
    expect(field('Calories (kcal)').props.value).toBe('2400');
    expect(field('Protein (g)').props.value).toBe('170');
  });

  it('asks for an age before suggesting goals', async () => {
    const { onSubmit } = await setup();
    await fireEvent.press(button('Suggest my goals'));
    expect(screen.getByText('Enter an age between 13 and 100.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('suggests goals from a profile entered in lb and ft/in', async () => {
    await setup({ unit: 'lb', heightUnit: 'in' });
    await fireEvent.changeText(field('Age'), '30');
    await fireEvent.changeText(field('Weight (lb)'), '176');
    await fireEvent.changeText(field('Height (ft)'), '5');
    await fireEvent.changeText(field('(in)'), '11');
    await fireEvent.press(button('Suggest my goals'));

    const expected = suggestGoals({
      sex: 'male',
      age: 30,
      heightCm: 71 * 2.54,
      weightKg: toKg(176, 'lb'),
      activity: 'moderate',
      goal: 'maintain',
    });
    expect(field('Calories (kcal)').props.value).toBe(String(expected.kcal));
    expect(field('Protein (g)').props.value).toBe(String(expected.protein));
    expect(expected.kcal).toBeGreaterThan(2000);
    expect(expected.kcal).toBeLessThan(3500);
  });

  it('uses cm when the height unit is cm', async () => {
    await setup({ unit: 'kg', heightUnit: 'cm' });
    expect(screen.queryByLabelText('Height (ft)')).toBeNull();
    await fireEvent.changeText(field('Age'), '25');
    await fireEvent.changeText(field('Weight (kg)'), '70');
    await fireEvent.changeText(field('Height (cm)'), '175');
    await fireEvent.press(button('Female'));
    await fireEvent.press(button('Lose fat'));
    await fireEvent.press(button('Suggest my goals'));
    const expected = suggestGoals({ sex: 'female', age: 25, heightCm: 175, weightKg: 70, activity: 'moderate', goal: 'lose' });
    expect(field('Calories (kcal)').props.value).toBe(String(expected.kcal));
  });

  it('rejects an unrealistic height', async () => {
    await setup({ heightUnit: 'cm', unit: 'kg' });
    await fireEvent.changeText(field('Age'), '30');
    await fireEvent.changeText(field('Weight (kg)'), '80');
    await fireEvent.changeText(field('Height (cm)'), '18');
    await fireEvent.press(button('Suggest my goals'));
    expect(screen.getByText('Enter a valid height.')).toBeOnTheScreen();
  });

  it('blocks saving a calorie goal outside 800–8000', async () => {
    const { onSubmit } = await setup();
    await fireEvent.changeText(field('Calories (kcal)'), '500');
    await fireEvent.press(button('Save'));
    expect(screen.getByText('Calorie goal should be between 800 and 8000.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('blocks saving with a blank macro', async () => {
    const { onSubmit } = await setup();
    await fireEvent.changeText(field('Fat (g)'), '');
    await fireEvent.press(button('Save'));
    expect(screen.getByText('Fill in all macro goals.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves manual goals as whole numbers without requiring a profile', async () => {
    const { onSubmit } = await setup();
    await fireEvent.changeText(field('Calories (kcal)'), '2450.6');
    await fireEvent.changeText(field('Protein (g)'), '180');
    await fireEvent.changeText(field('Carbs (g)'), '250');
    await fireEvent.changeText(field('Fat (g)'), '70');
    await fireEvent.press(button('Save'));
    expect(onSubmit).toHaveBeenCalledWith({
      profile: null,
      kcalGoal: 2451,
      proteinGoal: 180,
      carbsGoal: 250,
      fatGoal: 70,
    });
  });

  it('saves the profile when one was entered', async () => {
    const { onSubmit } = await setup({ unit: 'kg', heightUnit: 'cm' });
    await fireEvent.changeText(field('Age'), '40');
    await fireEvent.changeText(field('Weight (kg)'), '90');
    await fireEvent.changeText(field('Height (cm)'), '185');
    await fireEvent.press(button('Save'));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: expect.objectContaining({ age: 40, weightKg: 90, heightCm: 185, sex: 'male' }),
      }),
    );
  });

  it('shows how many calories the macros add up to', async () => {
    await setup({ proteinGoal: 100, carbsGoal: 200, fatGoal: 50 });
    expect(screen.getByText('Macros add up to 1650 kcal.')).toBeOnTheScreen();
  });

  it('pre-fills an existing profile in the current unit', async () => {
    await setup({
      unit: 'lb',
      heightUnit: 'in',
      profile: { sex: 'male', age: 35, heightCm: 180.34, weightKg: toKg(200, 'lb'), activity: 'light', goal: 'lose' },
    });
    expect(field('Weight (lb)').props.value).toBe('200');
    expect(field('Height (ft)').props.value).toBe('5');
    expect(field('(in)').props.value).toBe('11');
    expect(field('Age').props.value).toBe('35');
  });
});
