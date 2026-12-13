import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button, EmptyState, Field, Segmented } from '../ui';

describe('Button', () => {
  it('calls onPress', async () => {
    const onPress = jest.fn();
    await render(<Button title="Start workout" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start workout' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does nothing when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" disabled onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('shows a spinner and ignores presses while loading', async () => {
    const onPress = jest.fn();
    await render(<Button title="Export backup" loading onPress={onPress} />);
    expect(screen.queryByText('Export backup')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Export backup' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('Segmented', () => {
  it('marks the selected option and reports changes', async () => {
    const onChange = jest.fn();
    await render(
      <Segmented
        options={[
          { label: 'lb', value: 'lb' },
          { label: 'kg', value: 'kg' },
        ]}
        value="lb"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('button', { name: 'lb' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'kg' })).not.toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'kg' }));
    expect(onChange).toHaveBeenCalledWith('kg');
  });
});

describe('Field', () => {
  it('is findable by its label and reports typing', async () => {
    const onChangeText = jest.fn();
    await render(<Field label="Age" value="" onChangeText={onChangeText} />);
    await fireEvent.changeText(screen.getByLabelText('Age'), '31');
    expect(onChangeText).toHaveBeenCalledWith('31');
  });

  it('shows an error instead of the hint', async () => {
    await render(<Field label="Weight" hint="In your unit" error="Required" value="" />);
    expect(screen.getByText('Required')).toBeOnTheScreen();
    expect(screen.queryByText('In your unit')).toBeNull();
  });
});

describe('EmptyState', () => {
  it('renders title, message and action', async () => {
    await render(<EmptyState title="No workouts" message="Start one" action={<Button title="Go" onPress={() => {}} />} />);
    expect(screen.getByText('No workouts')).toBeOnTheScreen();
    expect(screen.getByText('Start one')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Go' })).toBeOnTheScreen();
  });
});
