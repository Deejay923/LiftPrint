import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from 'react-native';

import { UNDO_MS, UndoProvider, useUndo } from '@/state/UndoContext';

import { ringState } from '../CalorieRing';
import { parseWeightInput, weightError } from '../WeighInCard';

function Trigger({ undo, label = 'Deleted A', name = 'go' }: { undo: () => void; label?: string; name?: string }) {
  const { showUndo } = useUndo();
  return <Button title={name} onPress={() => showUndo(label, undo)} />;
}

describe('Undo snackbar', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows the message and runs the undo once when Undo is pressed', async () => {
    const undo = jest.fn();
    await render(<UndoProvider><Trigger undo={undo} /></UndoProvider>);
    expect(screen.queryByTestId('snackbar')).toBeNull();
    await fireEvent.press(screen.getByText(/^go$/i));
    expect(screen.getByText('Deleted A')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('undo'));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('snackbar')).toBeNull();
  });

  it('commits (hides, never undoes) after 5 seconds', async () => {
    const undo = jest.fn();
    await render(<UndoProvider><Trigger undo={undo} /></UndoProvider>);
    await fireEvent.press(screen.getByText(/^go$/i));
    await act(async () => {
      jest.advanceTimersByTime(UNDO_MS - 1);
    });
    expect(screen.getByTestId('snackbar')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(2);
    });
    expect(screen.queryByTestId('snackbar')).toBeNull();
    expect(undo).not.toHaveBeenCalled();
  });

  it('a second message replaces the first, which can no longer be undone, and restarts the timer', async () => {
    const first = jest.fn();
    const second = jest.fn();
    await render(
      <UndoProvider>
        <Trigger undo={first} label="Deleted A" name="one" />
        <Trigger undo={second} label="Deleted B" name="two" />
      </UndoProvider>,
    );
    await fireEvent.press(screen.getByText(/^one$/i));
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    await fireEvent.press(screen.getByText(/^two$/i));
    expect(screen.queryByText('Deleted A')).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.getByText('Deleted B')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('undo'));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});

describe('ringState', () => {
  it('fills toward the goal and counts kcal left', () => {
    expect(ringState(500, 2000)).toEqual({ fraction: 0.25, over: false, amount: 1500 });
    expect(ringState(0, 2000)).toEqual({ fraction: 0, over: false, amount: 2000 });
  });
  it('is full and over past the goal', () => {
    expect(ringState(2300, 2000)).toEqual({ fraction: 1, over: true, amount: 300 });
  });
  it('is exactly at the goal: full, nothing left, not over', () => {
    expect(ringState(2000, 2000)).toEqual({ fraction: 1, over: false, amount: 0 });
  });
  it('copes with no goal', () => {
    expect(ringState(500, 0)).toEqual({ fraction: 0, over: false, amount: 0 });
  });
});

describe('weight input', () => {
  it('accepts plausible weights in the user unit, with a comma decimal', () => {
    expect(parseWeightInput('181.5', 'lb')).toBe(181.5);
    expect(parseWeightInput('82,4', 'kg')).toBe(82.4);
  });
  it('rejects empty, zero, text and implausible values', () => {
    for (const t of ['', '0', 'abc', '5', '9999']) expect(parseWeightInput(t, 'kg')).toBeNull();
    expect(weightError('abc', 'lb')).toMatch(/lb/);
    expect(weightError('180', 'lb')).toBeNull();
  });
  it('judges the plausible range in kg: 30 kg is fine, 30 lb is not', () => {
    expect(parseWeightInput('30', 'kg')).toBe(30);
    expect(parseWeightInput('30', 'lb')).toBeNull();
  });
});
