import { fireEvent, render, screen } from '@testing-library/react-native';

import { RepRangePicker, validateRepRange } from '../RepRangePicker';

const chip = (name: string) => screen.getByRole('button', { name });

describe('validateRepRange', () => {
  it.each([
    [5, 12, null],
    [8, 8, null],
    [1, 30, null],
    [0, 8, 'Keep the range between 1 and 30 reps.'],
    [5, 31, 'Keep the range between 1 and 30 reps.'],
    [12, 5, 'Min must be less than or equal to max.'],
    [5.5, 8, 'Use whole numbers.'],
    [NaN, 8, 'Use whole numbers.'],
  ])('%s–%s → %s', (min, max, expected) => {
    expect(validateRepRange(min, max)).toBe(expected);
  });
});

describe('RepRangePicker', () => {
  it('selects the matching preset and changes range on a chip tap', async () => {
    const onChange = jest.fn();
    await render(<RepRangePicker min={8} max={12} onChange={onChange} />);
    expect(chip('8–12')).toBeSelected();
    await fireEvent.press(chip('5–12'));
    expect(onChange).toHaveBeenCalledWith(5, 12);
  });

  it('opens Custom for a range that is not a preset', async () => {
    await render(<RepRangePicker min={4} max={6} onChange={jest.fn()} />);
    expect(chip('Custom')).toBeSelected();
    expect(screen.getByTestId('rep-min').props.value).toBe('4');
  });

  it('saves a valid custom range and rejects an invalid one', async () => {
    const onChange = jest.fn();
    await render(<RepRangePicker min={8} max={12} onChange={onChange} />);
    await fireEvent.press(chip('Custom'));
    await fireEvent.changeText(screen.getByTestId('rep-min'), '15');
    await fireEvent(screen.getByTestId('rep-min'), 'endEditing');
    expect(screen.getByText('Min must be less than or equal to max.')).toBeOnTheScreen();
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('rep-min'), '6');
    await fireEvent(screen.getByTestId('rep-min'), 'endEditing');
    expect(onChange).toHaveBeenCalledWith(6, 12);
  });
});
