import { act, renderHook } from '@testing-library/react-native';

import { importHealthWeights } from '@/db/bodyweight';
import { readWeightHistory } from '@/health/healthConnect';

import { useWeightSync } from '../useWeightSync';

jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => ({}) }));
jest.mock('@/db/bodyweight', () => ({ importHealthWeights: jest.fn() }));
jest.mock('@/health/healthConnect', () => ({ readWeightHistory: jest.fn() }));

const read = readWeightHistory as jest.Mock;
const imp = importHealthWeights as jest.Mock;

/** The year of the `since` date of each Health Connect read so far. */
const sinceYears = () => read.mock.calls.map(([since]: [Date]) => since.getFullYear());

beforeEach(() => {
  jest.clearAllMocks();
  read.mockResolvedValue([{ kg: 80, time: '2026-12-01T08:00:00Z' }]);
  imp.mockResolvedValue(1);
});

afterEach(() => jest.useRealTimers());

it('imports the full history first, then only recent days, at most every 10 minutes', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-14T12:00:00Z') });
  const onDone = jest.fn();
  const { rerender } = await renderHook(({ t }: { t: number }) => useWeightSync(['Weight'], t, onDone), { initialProps: { t: 1 } });
  await act(async () => {});
  expect(sinceYears()).toEqual([2010]);
  expect(onDone).toHaveBeenCalledTimes(1);

  await rerender({ t: 2 }); // within 10 minutes: skipped
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(1);

  jest.setSystemTime(new Date('2026-12-14T12:11:00Z'));
  await rerender({ t: 3 });
  await act(async () => {});
  expect(sinceYears()).toEqual([2010, 2026]); // the last 30 days
});

it('reads everything again right away when past data is allowed', async () => {
  const { rerender } = await renderHook(({ h }: { h: boolean }) => useWeightSync(['Weight'], 1, jest.fn(), h), {
    initialProps: { h: false },
  });
  await act(async () => {});
  await rerender({ h: true });
  await act(async () => {});
  expect(sinceYears()).toEqual([2010, 2010]);
});

it('keeps asking for the full history until one import succeeds', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-14T12:00:00Z') });
  read.mockResolvedValueOnce(null); // Health Connect failed
  const { rerender } = await renderHook(({ t }: { t: number }) => useWeightSync(['Weight'], t, jest.fn()), { initialProps: { t: 1 } });
  await act(async () => {});
  jest.setSystemTime(new Date('2026-12-14T12:11:00Z'));
  await rerender({ t: 2 });
  await act(async () => {});
  expect(sinceYears()).toEqual([2010, 2010]);
});

it('does nothing without the Weight permission', async () => {
  await renderHook(() => useWeightSync(['Steps'], 1, jest.fn()));
  await act(async () => {});
  expect(read).not.toHaveBeenCalled();
});
