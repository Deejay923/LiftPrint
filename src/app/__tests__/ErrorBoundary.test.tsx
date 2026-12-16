import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { ErrorBoundary } from '../_layout';

jest.mock('react-native-health-connect', () => ({ SdkAvailabilityStatus: {} }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

describe('root ErrorBoundary', () => {
  const error = Object.assign(new Error('Cannot read property "reps" of undefined'), { stack: 'at SetRow (SetRow.tsx:42)' });

  it('explains the problem instead of showing a blank screen', async () => {
    await render(<ErrorBoundary error={error} retry={jest.fn()} />);
    expect(screen.getByText('Something went wrong')).toBeOnTheScreen();
    expect(screen.getByText(/Cannot read property "reps" of undefined/)).toBeOnTheScreen();
  });

  it('retries', async () => {
    const retry = jest.fn();
    await render(<ErrorBoundary error={error} retry={retry} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  it('copies the error name, message and stack', async () => {
    await render(<ErrorBoundary error={error} retry={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Copy details' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      expect.stringContaining('Error: Cannot read property "reps" of undefined'),
    );
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(expect.stringContaining('SetRow.tsx:42'));
    // The app version + phone, so a pasted report says which build crashed.
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(expect.stringMatching(/LiftPrint \S+ \(/));
  });
});
