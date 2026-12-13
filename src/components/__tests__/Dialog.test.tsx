import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Dialog, DialogHost, resetDialogs } from '../Dialog';

const show = (...args: Parameters<typeof Dialog.alert>) => act(() => Dialog.alert(...args));

describe('Dialog', () => {
  afterEach(() => act(() => resetDialogs()));

  it('shows nothing until asked', async () => {
    await render(<DialogHost />);
    expect(screen.queryByTestId('dialog')).toBeNull();
  });

  it('shows title, message and a default OK that closes it', async () => {
    await render(<DialogHost />);
    await show('Import complete', '12 records imported.');
    expect(screen.getByText('Import complete')).toBeOnTheScreen();
    expect(screen.getByText('12 records imported.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByTestId('dialog')).toBeNull();
  });

  it('runs the pressed button and closes', async () => {
    const onDiscard = jest.fn();
    await render(<DialogHost />);
    await show('Discard workout?', undefined, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onDiscard },
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('dialog')).toBeNull();
  });

  it('queues a dialog opened from a button, showing it next', async () => {
    await render(<DialogHost />);
    await show('Finish workout?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Finish', onPress: () => Dialog.alert('Workout saved') },
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByText('Workout saved')).toBeOnTheScreen();
    expect(screen.queryByText('Finish workout?')).toBeNull();
  });

  it('backdrop acts as cancel, but never triggers a destructive choice', async () => {
    const onCancel = jest.fn();
    const onDelete = jest.fn();
    await render(<DialogHost />);
    await show('Remove?', undefined, [
      { text: 'Cancel', style: 'cancel', onPress: onCancel },
      { text: 'Remove', style: 'destructive', onPress: onDelete },
    ]);
    await fireEvent.press(screen.getByLabelText('Close dialog'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByTestId('dialog')).toBeNull();
  });
});
