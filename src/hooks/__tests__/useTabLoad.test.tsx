import { act, renderHook } from '@testing-library/react-native';

import { useTabLoad } from '@/hooks/useTabLoad';

// A focus mock like react-navigation's: runs the callback in an effect when the screen is already
// focused, and again on each later focus event.
let mockFocused = false;
let mockFocusCb: (() => void) | null = null;
jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (cb: () => void) => {
      mockFocusCb = cb;
      React.useEffect(() => {
        if (mockFocused) cb();
      }, [cb]);
    },
  };
});

const flush = () => act(async () => {});

beforeEach(() => {
  mockFocused = false;
  mockFocusCb = null;
});

it('loads once on mount behind another tab, and refreshes on a later focus', async () => {
  const load = jest.fn(async () => {});
  await renderHook(() => useTabLoad(load));
  await flush();
  expect(load).toHaveBeenCalledTimes(1);

  await act(async () => mockFocusCb!());
  expect(load).toHaveBeenCalledTimes(2);
});

it('loads once, not twice, when mounted focused', async () => {
  mockFocused = true;
  const load = jest.fn(async () => {});
  await renderHook(() => useTabLoad(load));
  await flush();
  expect(load).toHaveBeenCalledTimes(1);
});

it('loads once when the load changes while focused (a day swipe)', async () => {
  mockFocused = true;
  const first = jest.fn(async () => {});
  const second = jest.fn(async () => {});
  const { rerender } = await renderHook(({ fn }: { fn: () => Promise<void> }) => useTabLoad(fn), { initialProps: { fn: first } });
  await flush();
  await rerender({ fn: second });
  await flush();
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
});

it('a later focus runs the newest load', async () => {
  const first = jest.fn(async () => {});
  const second = jest.fn(async () => {});
  const { rerender } = await renderHook(({ fn }: { fn: () => Promise<void> }) => useTabLoad(fn), { initialProps: { fn: first } });
  await rerender({ fn: second });
  await flush();
  await act(async () => mockFocusCb!());
  expect(second).toHaveBeenCalledTimes(2);
  expect(first).toHaveBeenCalledTimes(1);
});
