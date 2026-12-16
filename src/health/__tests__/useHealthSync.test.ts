import { act, renderHook } from '@testing-library/react-native';

import { syncHealthType } from '@/health/syncHealth';
import type { HealthRecordType } from '@/health/healthConnect';

import { useHealthSync } from '../useHealthSync';

jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => ({}) }));
jest.mock('@/health/syncHealth', () => ({ syncHealthType: jest.fn() }));

const sync = syncHealthType as jest.Mock;
/** What was synced so far, as "Type:full" or "Type:recent". */
const calls = () => sync.mock.calls.map(([, type, full]: [unknown, string, boolean]) => `${type}:${full ? 'full' : 'recent'}`);

beforeEach(() => {
  jest.clearAllMocks();
  sync.mockResolvedValue(1);
});
afterEach(() => jest.useRealTimers());

type Props = { g: HealthRecordType[]; t?: number; h?: boolean };
const setup = (initialProps: Props, onDone = jest.fn()) =>
  renderHook(({ g, t = 1, h = false }: Props) => useHealthSync(g, t, onDone, h), { initialProps });

it('imports the full history first, then only recent days, at most every 10 minutes', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-14T12:00:00Z') });
  const onDone = jest.fn();
  const { rerender } = await setup({ g: ['Weight'] }, onDone);
  await act(async () => {});
  expect(calls()).toEqual(['Weight:full']);
  expect(onDone).toHaveBeenCalledTimes(1);

  await rerender({ g: ['Weight'], t: 2 }); // within 10 minutes: skipped
  await act(async () => {});
  expect(calls()).toEqual(['Weight:full']);

  jest.setSystemTime(new Date('2026-12-14T12:11:00Z'));
  await rerender({ g: ['Weight'], t: 3 });
  await act(async () => {});
  expect(calls()).toEqual(['Weight:full', 'Weight:recent']);
});

it('reads only the granted types', async () => {
  await setup({ g: ['Steps', 'SleepSession'] });
  await act(async () => {});
  expect(calls()).toEqual(['Steps:full', 'SleepSession:full']);
});

it('does nothing with no granted type', async () => {
  await setup({ g: [] });
  await act(async () => {});
  expect(sync).not.toHaveBeenCalled();
});

it('imports a newly granted type in full right away, and the rest only recent', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-14T12:00:00Z') });
  const { rerender } = await setup({ g: ['Steps'] });
  await act(async () => {});
  await rerender({ g: ['Steps', 'BodyFat'], t: 2 }); // inside the 10 minutes
  await act(async () => {});
  expect(calls()).toEqual(['Steps:full', 'Steps:recent', 'BodyFat:full']);
});

it('reads everything in full again right away when past data is allowed', async () => {
  const { rerender } = await setup({ g: ['Weight', 'Steps'] });
  await act(async () => {});
  await rerender({ g: ['Weight', 'Steps'], h: true });
  await act(async () => {});
  expect(calls()).toEqual(['Weight:full', 'Steps:full', 'Weight:full', 'Steps:full']);
});

it('keeps asking for the full history of a type until one import succeeds', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-14T12:00:00Z') });
  sync.mockResolvedValueOnce(null).mockResolvedValue(0); // Weight failed, Steps fine
  const { rerender } = await setup({ g: ['Weight', 'Steps'] });
  await act(async () => {});
  jest.setSystemTime(new Date('2026-12-14T12:11:00Z'));
  await rerender({ g: ['Weight', 'Steps'], t: 2 });
  await act(async () => {});
  expect(calls()).toEqual(['Weight:full', 'Steps:full', 'Weight:full', 'Steps:recent']);
});

it('one type failing with an exception does not block a retry later', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-14T12:00:00Z') });
  sync.mockRejectedValueOnce(new Error('boom'));
  const { rerender } = await setup({ g: ['Steps'] });
  await act(async () => {});
  await rerender({ g: ['Steps'], t: 2 }); // retried at once: the failure reset the gap
  await act(async () => {});
  expect(calls()).toEqual(['Steps:full', 'Steps:full']);
});

it('a type granted while a sync is running is imported when that sync ends, not 10 minutes later', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-14T12:00:00Z') });
  let release!: () => void;
  sync.mockImplementationOnce(() => new Promise((r) => (release = () => r(1))));
  const { rerender } = await setup({ g: ['Steps'] });
  await rerender({ g: ['Steps', 'BodyFat'], t: 2 }); // arrives mid-sync
  await act(async () => release());
  expect(calls()).toEqual(['Steps:full', 'Steps:recent', 'BodyFat:full']);
});

it('a full import that began before past data was allowed is done again', async () => {
  let release!: () => void;
  sync.mockImplementationOnce(() => new Promise((r) => (release = () => r(1))));
  const { rerender } = await setup({ g: ['Weight'] });
  await rerender({ g: ['Weight'], h: true }); // history allowed mid-import
  await act(async () => release());
  expect(calls()).toEqual(['Weight:full', 'Weight:full']);
});

it('syncNow reads recent days inside the 10 minutes, and resolves when they are in', async () => {
  const onDone = jest.fn();
  const { result } = await setup({ g: ['Steps'] }, onDone);
  await act(async () => {});
  await act(async () => result.current());
  expect(calls()).toEqual(['Steps:full', 'Steps:recent']);
  expect(onDone).toHaveBeenCalledTimes(2);
});

it('syncNow during a sync goes round once more and waits for it', async () => {
  let release!: () => void;
  sync.mockImplementationOnce(() => new Promise((r) => (release = () => r(1))));
  const { result } = await setup({ g: ['Steps'] });
  let done = false;
  await act(async () => {
    void result.current().then(() => (done = true));
  });
  expect(done).toBe(false);
  await act(async () => release());
  expect(done).toBe(true);
  expect(calls()).toEqual(['Steps:full', 'Steps:recent']);
});

it('syncNow does nothing with no granted type', async () => {
  const { result } = await setup({ g: [] });
  await act(async () => result.current());
  expect(sync).not.toHaveBeenCalled();
});
