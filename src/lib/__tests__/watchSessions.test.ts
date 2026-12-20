import type { WatchSession } from '@/db/watchSessions';

import {
  countVerdict,
  exclusionKey,
  exclusionLabel,
  mergeTrainingDates,
  overlapsWorkout,
  sessionName,
  watchTrainingDates,
} from '../watchSessions';

const session = (p: Partial<WatchSession> & { mins?: number } = {}): WatchSession => {
  const start = p.start_time ?? '2026-12-10T12:00:00.000Z';
  return {
    id: 'a',
    date: '2026-12-10',
    start_time: start,
    end_time: new Date(Date.parse(start) + (p.mins ?? 45) * 60_000).toISOString(),
    exercise_type: 0,
    title: null,
    source: null,
    auto_recorded: 0,
    ...p,
  };
};

describe('countVerdict', () => {
  it('needs 30 minutes, to the minute', () => {
    expect(countVerdict(session({ mins: 30 }), [])).toBe('counts');
    expect(countVerdict(session({ mins: 29 }), [])).toBe('short');
  });
  it('walks are held to the same 30 minutes', () => {
    expect(countVerdict(session({ exercise_type: 79, mins: 20 }), [])).toBe('short');
    expect(countVerdict(session({ exercise_type: 79, mins: 40 }), [])).toBe('counts');
  });
  it('skips automatically recorded sessions', () => {
    expect(countVerdict(session({ auto_recorded: 1 }), [])).toBe('auto');
  });
  it('skips excluded titles and types', () => {
    expect(countVerdict(session({ title: 'Sauna' }), ['title:Sauna'])).toBe('excluded');
    expect(countVerdict(session({ title: 'Sauna', exercise_type: 0 }), ['type:0'])).toBe('counts');
    expect(countVerdict(session({ exercise_type: 0 }), ['type:0'])).toBe('excluded');
  });
});

it('names and keys sessions by title, else type', () => {
  expect(sessionName(session({ title: ' Sauna ' }))).toBe('Sauna');
  expect(sessionName(session({ exercise_type: 79 }))).toBe('Walking');
  expect(exclusionKey(session({ title: 'Sauna' }))).toBe('title:Sauna');
  expect(exclusionKey(session({ exercise_type: 79 }))).toBe('type:79');
  expect(exclusionLabel('title:Sauna')).toBe('Sauna sessions');
  expect(exclusionLabel('type:79')).toBe('Walking sessions');
});

describe('training dates', () => {
  it('counts a day once, with lifting and watch sessions together', () => {
    const watch = watchTrainingDates(
      [session({ date: '2026-12-10' }), session({ id: 'b', date: '2026-12-10' }), session({ id: 'c', date: '2026-12-11', mins: 10 })],
      [],
    );
    expect(watch).toEqual(['2026-12-10']);
    expect(mergeTrainingDates(['2026-12-10', '2026-12-12'], watch)).toEqual(['2026-12-10', '2026-12-12']);
  });
});

describe('overlapsWorkout', () => {
  const w = { started_at: '2026-12-10T12:05:00.000Z', ended_at: '2026-12-10T12:50:00.000Z' };
  it('matches a session that is the same effort', () => {
    expect(overlapsWorkout(session(), w)).toBe(true);
  });
  it('does not match a separate one, or a workout still running', () => {
    expect(overlapsWorkout(session({ start_time: '2026-12-10T18:00:00.000Z' }), w)).toBe(false);
    expect(overlapsWorkout(session(), { started_at: w.started_at, ended_at: null })).toBe(false);
  });
  it('needs more than half of the shorter one', () => {
    // A 15-minute session shares 10 minutes with the workout (over half of the shorter one)...
    expect(overlapsWorkout(session({ mins: 15 }), w)).toBe(true);
    // ...but sharing 5 of its 15 minutes isn't enough.
    expect(overlapsWorkout(session({ mins: 15 }), { started_at: '2026-12-10T12:10:00.000Z', ended_at: '2026-12-10T12:55:00.000Z' })).toBe(false);
    expect(overlapsWorkout(session({ mins: 10, start_time: '2026-12-10T11:55:00.000Z' }), w)).toBe(false);
  });
});
