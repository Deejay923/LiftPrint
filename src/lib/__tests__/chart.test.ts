import { inRange, linearScale, linePath, niceAxis, niceStep, rangeStart } from '../chart';
import { bestSetOf, chartMetrics, displayMetric, formatMetric, groupSessions, seriesFor, sessionValue } from '../exerciseStats';
import type { PrExercise, PrSet } from '../prs';

describe('chart maths', () => {
  it('scales linearly, and a flat domain maps to the middle', () => {
    const s = linearScale(0, 100, 200, 0);
    expect(s(0)).toBe(200);
    expect(s(50)).toBe(100);
    expect(s(100)).toBe(0);
    expect(linearScale(5, 5, 0, 10)(5)).toBe(5);
  });

  it('picks round steps', () => {
    expect(niceStep(100, 4)).toBe(25);
    expect(niceStep(10, 4)).toBe(2.5);
    expect(niceStep(37, 4)).toBe(10);
    expect(niceStep(0.9, 4)).toBe(0.25);
    expect(niceStep(0, 4)).toBe(1);
  });

  it('covers the data with round ticks', () => {
    const a = niceAxis(92.5, 117.5);
    expect(a.lo).toBeLessThanOrEqual(92.5);
    expect(a.hi).toBeGreaterThanOrEqual(117.5);
    expect(a.ticks[0]).toBe(a.lo);
    expect(a.ticks[a.ticks.length - 1]).toBe(a.hi);
    for (const t of a.ticks) expect(t % 5).toBe(0);
  });

  it('gives a flat series some height and never dips below zero for positive data', () => {
    const a = niceAxis(100, 100);
    expect(a.lo).toBeLessThan(100);
    expect(a.hi).toBeGreaterThan(100);
    expect(niceAxis(0.5, 0.5).lo).toBeGreaterThanOrEqual(0);
  });

  it('avoids floating point noise in ticks', () => {
    for (const t of niceAxis(0.1, 0.7).ticks) expect(String(t).length).toBeLessThan(6);
  });

  it('filters by time range', () => {
    const now = new Date('2026-12-13').getTime();
    const day = 86400000;
    const pts = [{ x: now - 400 * day, y: 1 }, { x: now - 200 * day, y: 2 }, { x: now - 10 * day, y: 3 }];
    expect(inRange(pts, '3m', now).map((p) => p.y)).toEqual([3]);
    expect(inRange(pts, '1y', now).map((p) => p.y)).toEqual([2, 3]);
    expect(inRange(pts, 'all', now)).toHaveLength(3);
  });

  it('builds an SVG path', () => {
    expect(linePath([{ x: 0, y: 10 }, { x: 5.55, y: 2 }])).toBe('M0,10 L5.6,2');
    expect(linePath([])).toBe('');
  });
});

const LOADED: PrExercise = { log_type: 'weight_reps', load_type: 'total' };
const PUSHUP: PrExercise = { log_type: 'bodyweight_reps', load_type: 'bodyweight_plus' };
const RUN: PrExercise = { log_type: 'distance_duration', load_type: 'total' };

let seq = 0;
function set(p: Partial<PrSet> & { w?: string }): PrSet {
  const { w = 'w1', ...rest } = p;
  seq += 1;
  return {
    id: `s${seq}`,
    workout_id: w,
    started_at: `2026-01-0${w.replace(/\D/g, '') || 1}T10:00:00Z`,
    type: 'working',
    completed: 1,
    weight_kg: null,
    right_weight_kg: null,
    reps: null,
    reps_left: null,
    reps_right: null,
    bodyweight_kg: null,
    input_unit: 'kg',
    duration_s: null,
    distance_m: null,
    ...rest,
  };
}

describe('exercise stats', () => {
  it('groups history into sessions in order', () => {
    const h = [set({ w: 'w1' }), set({ w: 'w1' }), set({ w: 'w2' })];
    const s = groupSessions(h);
    expect(s.map((x) => [x.workoutId, x.sets.length])).toEqual([['w1', 2], ['w2', 1]]);
  });

  it('offers metrics by log type', () => {
    expect(chartMetrics(LOADED)).toEqual(['e1rm', 'heaviest', 'volume']);
    expect(chartMetrics(PUSHUP)).toEqual(['reps', 'added']);
    expect(chartMetrics(RUN)).toEqual(['distance', 'pace']);
    expect(chartMetrics({ log_type: 'weight_reps', load_type: 'assisted' })).toEqual(['assist']);
  });

  it('computes session values, skipping warm-ups', () => {
    const sets = [set({ weight_kg: 60, reps: 10, type: 'warmup' }), set({ weight_kg: 100, reps: 5 }), set({ weight_kg: 90, reps: 8 })];
    expect(sessionValue(LOADED, sets, 'heaviest')).toBe(100);
    expect(sessionValue(LOADED, sets, 'e1rm')).toBeCloseTo(116.67, 1);
    expect(sessionValue(LOADED, sets, 'volume')).toBe(100 * 5 + 90 * 8);
    expect(sessionValue(LOADED, [set({ weight_kg: 50, reps: 15 })], 'e1rm')).toBeNull();
  });

  it('charts the weaker side for per-side sets', () => {
    const s = [set({ weight_kg: 30, reps_left: 10, reps_right: 8 })];
    expect(sessionValue(LOADED, s, 'e1rm')).toBeCloseTo(30 * (1 + 8 / 30), 5);
  });

  it('builds a series per session', () => {
    const h = [set({ w: 'w1', weight_kg: 100, reps: 5 }), set({ w: 'w2', weight_kg: 105, reps: 5 })];
    const series = seriesFor(LOADED, groupSessions(h), 'heaviest');
    expect(series.map((p) => p.y)).toEqual([100, 105]);
    expect(series[0].x).toBeLessThan(series[1].x);
  });

  it('picks the best set of a session', () => {
    const a = set({ weight_kg: 100, reps: 5 });
    const b = set({ weight_kg: 90, reps: 10 });
    expect(bestSetOf(LOADED, [a, b])?.id).toBe(b.id); // 120 vs 116.7 e1RM
    const run = set({ distance_m: 5000, duration_s: 1500 });
    expect(bestSetOf(RUN, [run])?.id).toBe(run.id);
  });

  it('formats values in the display unit', () => {
    expect(formatMetric('heaviest', displayMetric('heaviest', 100, 'kg'), 'kg')).toBe('100 kg');
    expect(formatMetric('distance', displayMetric('distance', 5000, 'kg'), 'kg')).toBe('5 km');
    expect(formatMetric('pace', displayMetric('pace', 300, 'kg'), 'kg')).toBe('5:00 /km');
    expect(formatMetric('duration', 90, 'lb')).toBe('1:30');
  });
});

describe('4w range', () => {
  it('has a 28-day window and a start date', () => {
    const now = Date.UTC(2026, 11, 14, 12);
    const day = 86_400_000;
    const pts = [{ x: now - 27 * day, y: 1 }, { x: now - 30 * day, y: 2 }];
    expect(inRange(pts, '4w', now)).toEqual([pts[0]]);
  });

  it('rangeStart counts the last day inclusively, and is null for all', () => {
    expect(rangeStart('4w', '2026-12-14')).toBe('2026-11-17');
    expect(rangeStart('3m', '2026-12-14')).toBe('2026-09-15');
    expect(rangeStart('1y', '2026-12-14')).toBe('2025-12-15');
    expect(rangeStart('all', '2026-12-14')).toBeNull();
  });
});
