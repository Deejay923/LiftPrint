import type { HeartBucket } from '@/health/healthConnect';

import { exerciseWindows, hrStats } from '../hrWindows';

const t = (m: number) => new Date(Date.UTC(2026, 11, 10, 12, m)).toISOString();
const set = (m: number | null, completed = 1) => ({ completed, completed_at: m == null ? null : t(m) });
const workout = { started_at: t(0), ended_at: t(60) };

describe('exerciseWindows', () => {
  it('runs from the previous exercise\'s last set to its own', () => {
    const w = exerciseWindows(workout, [
      { key: 'a', sets: [set(5), set(10)] },
      { key: 'b', sets: [set(20), set(25)] },
    ]);
    expect(w.map((x) => [x.keys, x.start, x.end])).toEqual([
      [['a'], Date.parse(t(0)), Date.parse(t(10))],
      [['b'], Date.parse(t(10)), Date.parse(t(25))],
    ]);
  });

  it('ignores sets stamped at Finish and unticked ones, and skips an exercise with no timed set', () => {
    const w = exerciseWindows(workout, [
      { key: 'a', sets: [set(10), set(60)] },
      { key: 'b', sets: [set(60), set(null), set(30, 0)] },
    ]);
    expect(w.map((x) => x.keys)).toEqual([['a']]);
    expect(w[0].end).toBe(Date.parse(t(10)));
  });

  it('merges windows that overlap (switching back and forth)', () => {
    const w = exerciseWindows(workout, [
      { key: 'a', sets: [set(10), set(30)] },
      { key: 'b', sets: [set(20), set(40)] },
      { key: 'c', sets: [set(35)] },
    ]);
    // b ends after a, c was ticked back inside b's window.
    expect(w).toHaveLength(2);
    expect(w[1].keys).toEqual(['b', 'c']);
  });
});

describe('hrStats', () => {
  const buckets: HeartBucket[] = [
    { time: t(1), min: 90, avg: 100, max: 110 },
    { time: t(2), min: 100, avg: 120, max: 150 },
    { time: t(30), min: 70, avg: 80, max: 90 },
  ];
  it('averages the bucket averages and takes the highest peak', () => {
    expect(hrStats(buckets, Date.parse(t(0)), Date.parse(t(10)))).toEqual({ avg: 110, peak: 150 });
  });
  it('is null with no data in the window', () => {
    expect(hrStats(buckets, Date.parse(t(10)), Date.parse(t(20)))).toBeNull();
  });
});
