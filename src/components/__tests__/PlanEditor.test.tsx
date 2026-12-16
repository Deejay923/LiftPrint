import { fireEvent, render, screen } from '@testing-library/react-native';

import type { SchemeSet } from '@/lib/schemes';

import { PlanEditor } from '../PlanEditor';

const sets: SchemeSet[] = [{ type: 'working', rep_min: null, rep_max: null, to_failure: false, rest_after_s: 60, target_duration_s: 45 }];

describe('PlanEditor for timed exercises', () => {
  it('has a Target column, and "+ Add set" copies the target', async () => {
    const onChange = jest.fn();
    await render(<PlanEditor sets={sets} onChange={onChange} reps={false} />);
    expect(screen.getByText('Target')).toBeTruthy();
    expect(screen.getByLabelText('Target time').props.value).toBe('0:45');
    await fireEvent.press(screen.getByTestId('routine-add-set'));
    expect(onChange).toHaveBeenCalledWith([sets[0], sets[0]]);
  });

  it('has none for counted exercises', async () => {
    await render(<PlanEditor sets={sets} onChange={jest.fn()} />);
    expect(screen.queryByText('Target')).toBeNull();
  });
});
